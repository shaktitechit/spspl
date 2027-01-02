const Attendance = require('../../models/Attendance.model');
const Employee = require('../../models/Employee.model');
const Shift = require('../../models/Shift.model');
const Holiday = require('../../models/Holiday.model');
const Roster = require('../../models/Roster.model');
const RegularisationRequest = require('../../models/RegularisationRequest.model');
const LeaveRequest = require('../../models/LeaveRequest.model');
const { getOrCreateSettings } = require('./attendanceSettings.service');
const { isWeeklyOffDate } = require('../../utils/weeklyOff');
const { triggerRuleEmail } = require('./emailAutomation.service');
const { evaluateAttendanceRules } = require('./attendanceRuleEngine');
const { ApiError } = require('../../utils/ApiError');
const { getTodayInTimezone } = require('../../utils/dateTimezone');

function isValidIsoDate(d) {
  return typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d);
}

function parseTimeToMinutes(hhmm) {
  if (!hhmm) return null;
  const [h, m] = String(hhmm).split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}

function computeMinutes(checkIn, checkOut) {
  const start = parseTimeToMinutes(checkIn);
  const end = parseTimeToMinutes(checkOut);
  if (start === null || end === null) return 0;
  if (end >= start) return end - start;
  return 24 * 60 - start + end;
}

function enumerateDates(startDate, endDate, maxDays = 62) {
  const dates = [];
  const cur = new Date(`${startDate}T00:00:00Z`);
  const end = new Date(`${endDate}T00:00:00Z`);
  if (Number.isNaN(cur.getTime()) || Number.isNaN(end.getTime()) || cur > end) return dates;
  while (cur <= end && dates.length < maxDays) {
    dates.push(cur.toISOString().slice(0, 10));
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return dates;
}

async function resolveEffectiveShift(workspaceId, employee, date) {
  const roster = await Roster.findOne({ workspaceId, employeeId: employee._id, date })
    .populate('shiftId')
    .lean();
  if (roster) {
    return {
      roster,
      shift: roster.shiftId || null,
      dayType: roster.dayType,
    };
  }
  if (employee.shiftId) {
    const empShift =
      typeof employee.shiftId === 'object' && employee.shiftId.startTime
        ? employee.shiftId
        : await Shift.findById(employee.shiftId).lean();
    if (empShift) {
      return { roster: null, shift: empShift, dayType: 'working' };
    }
  }
  const defaultShift = await Shift.findOne({ workspaceId, isDefault: true }).lean();
  return { roster: null, shift: defaultShift || null, dayType: 'working' };
}

function evaluateStatusAndMinutes({
  checkIn,
  checkOut,
  punches,
  breaks,
  shift,
  settings,
  explicitStatus,
  autoEvaluate,
}) {
  const validPunches = Array.isArray(punches)
    ? punches.filter((p) => p && p.checkIn)
    : checkIn
    ? [{ checkIn, checkOut: checkOut || null }]
    : [];

  const validBreaks = Array.isArray(breaks)
    ? breaks.filter((b) => b && b.startTime)
    : [];

  let grossMinutes = 0;
  for (const p of validPunches) {
    if (p.checkIn && p.checkOut) {
      grossMinutes += computeMinutes(p.checkIn, p.checkOut);
    }
  }

  let breakMinutes = 0;
  for (const b of validBreaks) {
    if (b.startTime && b.endTime) {
      breakMinutes += computeMinutes(b.startTime, b.endTime);
    }
  }

  const firstCheckIn = validPunches.length > 0 ? validPunches[0].checkIn : checkIn || null;
  const lastPunchWithOut = [...validPunches].reverse().find((p) => p.checkOut);
  const lastCheckOut = lastPunchWithOut ? lastPunchWithOut.checkOut : checkOut || null;

  const deductBreaks = settings?.automationRules?.trackBreaks !== false;
  const workMinutes = Math.max(0, grossMinutes - (deductBreaks ? breakMinutes : 0));

  const fullDay = shift?.fullDayMinutes ?? 480;
  const halfDay = shift?.halfDayMinutes ?? 240;
  const otThreshold = settings?.automationRules?.overtimeThresholdMinutes ?? 0;
  const rawOvertime = workMinutes > fullDay ? workMinutes - fullDay : 0;
  const overtimeMinutes =
    settings?.automationRules?.trackOvertime !== false && rawOvertime >= otThreshold
      ? rawOvertime
      : 0;

  let status = explicitStatus || 'present';
  if (autoEvaluate && firstCheckIn && shift) {
    const inMins = parseTimeToMinutes(firstCheckIn);
    const startMins = parseTimeToMinutes(shift.startTime);
    const grace =
      shift.graceMinutes ?? settings?.automationRules?.lateGraceMinutes ?? 0;

    if (workMinutes > 0 && workMinutes < halfDay) {
      status = 'absent';
    } else if (workMinutes > 0 && workMinutes < fullDay) {
      status = 'half_day';
    } else if (
      settings?.automationRules?.trackLateEntry !== false &&
      inMins !== null &&
      startMins !== null &&
      inMins > startMins + grace
    ) {
      status = 'late';
    } else {
      status = 'present';
    }
  }

  return {
    status,
    firstCheckIn,
    lastCheckOut,
    punches: validPunches,
    breaks: validBreaks,
    breakMinutes,
    workMinutes,
    overtimeMinutes,
  };
}

// --- Shifts ---
async function listShifts(workspaceId) {
  return Shift.find({ workspaceId }).sort({ isDefault: -1, name: 1 }).lean();
}

function sanitizeRuleOverrides(raw) {
  if (!raw || typeof raw !== 'object') return {};
  const numOrNull = (val) => {
    if (val === '' || val === null || val === undefined) return null;
    const n = Number(val);
    return Number.isFinite(n) && n >= 0 ? n : null;
  };
  const strOrNull = (val) => {
    const s = String(val || '').trim();
    return s || null;
  };
  return {
    lateGraceMinutes: numOrNull(raw.lateGraceMinutes),
    earlyOutGraceMinutes: numOrNull(raw.earlyOutGraceMinutes),
    halfDayThresholdMinutes: numOrNull(raw.halfDayThresholdMinutes),
    cutoffTime: strOrNull(raw.cutoffTime),
    maxBreakMinutes: numOrNull(raw.maxBreakMinutes),
    overtimeThresholdMinutes: numOrNull(raw.overtimeThresholdMinutes),
  };
}

async function createShift(workspaceId, payload) {
  const name = String(payload?.name || '').trim();
  if (!name) throw new ApiError(400, 'Shift name is required');
  if (payload?.isDefault) {
    await Shift.updateMany({ workspaceId }, { $set: { isDefault: false } });
  }
  return Shift.create({
    workspaceId,
    shiftType: payload?.shiftType || 'fixed',
    name,
    code: String(payload?.code || 'S').trim().toUpperCase(),
    startTime: payload?.startTime || '09:30',
    endTime: payload?.endTime || '18:30',
    bufferMinutes: Number(payload?.bufferMinutes ?? 0),
    bufferBeforeMinutes: Number(payload?.bufferBeforeMinutes ?? 0),
    bufferAfterMinutes: Number(payload?.bufferAfterMinutes ?? 0),
    targetWorkMinutes: Number(payload?.targetWorkMinutes ?? 480),
    rotationConfig: payload?.rotationConfig || { cycleDays: 7, slots: [] },
    breaks: Array.isArray(payload?.breaks) ? payload.breaks : [],
    graceMinutes: Number(payload?.graceMinutes ?? 15),
    halfDayMinutes: Number(payload?.halfDayMinutes ?? 240),
    fullDayMinutes: Number(payload?.fullDayMinutes ?? 480),
    weeklyOffDays: Array.isArray(payload?.weeklyOffDays) ? payload.weeklyOffDays : [0],
    ruleOverrides: sanitizeRuleOverrides(payload?.ruleOverrides),
    isDefault: Boolean(payload?.isDefault),
  });
}

async function updateShift(workspaceId, shiftId, payload) {
  const shift = await Shift.findOne({ _id: shiftId, workspaceId });
  if (!shift) throw new ApiError(404, 'Shift not found');
  if (payload?.isDefault) {
    await Shift.updateMany({ workspaceId, _id: { $ne: shiftId } }, { $set: { isDefault: false } });
  }
  const fields = [
    'shiftType',
    'name',
    'code',
    'startTime',
    'endTime',
    'bufferMinutes',
    'bufferBeforeMinutes',
    'bufferAfterMinutes',
    'targetWorkMinutes',
    'rotationConfig',
    'breaks',
    'graceMinutes',
    'halfDayMinutes',
    'fullDayMinutes',
    'weeklyOffDays',
    'isDefault',
    'isActive',
  ];
  for (const f of fields) {
    if (payload[f] !== undefined) {
      shift[f] = payload[f];
    }
  }
  if (payload.ruleOverrides !== undefined) {
    shift.ruleOverrides = sanitizeRuleOverrides(payload.ruleOverrides);
  }
  await shift.save();
  return shift;
}

async function deleteShift(workspaceId, shiftId) {
  const deleted = await Shift.findOneAndDelete({ _id: shiftId, workspaceId });
  if (!deleted) throw new ApiError(404, 'Shift not found');
  return deleted;
}

// --- Holidays ---
async function listHolidays(workspaceId, year) {
  const filter = { workspaceId };
  if (year) {
    filter.date = { $regex: `^${String(year)}-` };
  }
  return Holiday.find(filter).sort({ date: 1 }).lean();
}

async function createHoliday(workspaceId, payload) {
  if (!isValidIsoDate(payload?.date)) {
    throw new ApiError(400, 'Valid date (YYYY-MM-DD) is required');
  }
  const name = String(payload?.name || '').trim();
  if (!name) throw new ApiError(400, 'Holiday name is required');

  return Holiday.findOneAndUpdate(
    { workspaceId, date: payload.date },
    { $set: { name, type: payload?.type || 'public' } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
}

async function updateHoliday(workspaceId, holidayId, payload) {
  const holiday = await Holiday.findOne({ _id: holidayId, workspaceId });
  if (!holiday) throw new ApiError(404, 'Holiday not found');
  if (payload?.date !== undefined) {
    if (!isValidIsoDate(payload.date)) {
      throw new ApiError(400, 'Valid date (YYYY-MM-DD) is required');
    }
    holiday.date = payload.date;
  }
  if (payload?.name !== undefined) {
    const name = String(payload.name).trim();
    if (!name) throw new ApiError(400, 'Holiday name is required');
    holiday.name = name;
  }
  if (payload?.type !== undefined) {
    holiday.type = payload.type === 'optional' ? 'optional' : 'public';
  }
  await holiday.save();
  return holiday;
}

async function bulkCreateHolidays(workspaceId, payload) {
  const items = Array.isArray(payload?.holidays) ? payload.holidays : [];
  if (items.length === 0) throw new ApiError(400, 'At least one holiday is required');

  let upsertedCount = 0;
  let skippedCount = 0;
  for (const item of items) {
    const date = String(item?.date || '').trim();
    const name = String(item?.name || '').trim();
    const type = String(item?.type || 'public').trim().toLowerCase() === 'optional' ? 'optional' : 'public';
    if (!isValidIsoDate(date) || !name) {
      skippedCount += 1;
      continue;
    }
    await Holiday.findOneAndUpdate(
      { workspaceId, date },
      { $set: { name, type } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    upsertedCount += 1;
  }
  return { upsertedCount, skippedCount };
}

async function deleteHoliday(workspaceId, holidayId) {
  const deleted = await Holiday.findOneAndDelete({ _id: holidayId, workspaceId });
  if (!deleted) throw new ApiError(404, 'Holiday not found');
  return deleted;
}

// --- Roster Management ---
async function getRosterGrid(workspaceId, { startDate, endDate, department } = {}) {
  if (!isValidIsoDate(startDate) || !isValidIsoDate(endDate)) {
    throw new ApiError(400, 'Valid startDate and endDate (YYYY-MM-DD) are required');
  }
  const dates = enumerateDates(startDate, endDate, 31);
  if (dates.length === 0) throw new ApiError(400, 'Invalid date range');

  const empFilter = { workspaceId, status: 'active' };
  if (department && department !== 'all') {
    empFilter.department = new RegExp(`^${String(department).trim()}$`, 'i');
  }

  const [employees, rosterEntries, holidays, settings, approvedLeaves, defaultShift] =
    await Promise.all([
      Employee.find(empFilter)
        .populate('shiftId', 'name startTime endTime weeklyOffDays')
        .sort({ employeeCode: 1 })
        .lean(),
      Roster.find({ workspaceId, date: { $gte: startDate, $lte: endDate } })
        .populate('shiftId', 'name startTime endTime weeklyOffDays')
        .lean(),
      Holiday.find({ workspaceId, date: { $gte: startDate, $lte: endDate } }).lean(),
      getOrCreateSettings(workspaceId),
      LeaveRequest.find({
        workspaceId,
        status: 'approved',
        startDate: { $lte: endDate },
        endDate: { $gte: startDate },
      })
        .populate('leaveTypeId', 'name code')
        .lean(),
      Shift.findOne({ workspaceId, isDefault: true }).lean(),
    ]);

  const holidayMap = new Map(holidays.map((h) => [h.date, h]));

  const leaveMapByEmp = new Map();
  for (const lr of approvedLeaves) {
    const empKey = String(lr.employeeId);
    if (!leaveMapByEmp.has(empKey)) leaveMapByEmp.set(empKey, new Map());
    const empLeaves = leaveMapByEmp.get(empKey);
    const lDates = enumerateDates(lr.startDate, lr.endDate, 62);
    for (const ld of lDates) {
      if (ld >= startDate && ld <= endDate) {
        empLeaves.set(ld, lr);
      }
    }
  }

  const rosterByEmp = new Map();
  for (const entry of rosterEntries) {
    const key = String(entry.employeeId);
    if (!rosterByEmp.has(key)) rosterByEmp.set(key, {});
    rosterByEmp.get(key)[entry.date] = entry;
  }

  const rows = employees.map((emp) => {
    const empKey = String(emp._id);
    const explicitDays = rosterByEmp.get(empKey) || {};
    const empLeaves = leaveMapByEmp.get(empKey);
    const fallbackShift = emp.shiftId || defaultShift || null;

    const days = {};
    for (const d of dates) {
      const explicit = explicitDays[d];
      const hol = holidayMap.get(d);
      const leave = empLeaves?.get(d);
      const effectiveShift = explicit?.shiftId || fallbackShift;

      if (leave) {
        days[d] = {
          ...(explicit || {}),
          date: d,
          dayType: 'on_leave',
          leaveName: leave.leaveTypeId?.name || 'Approved Leave',
          leaveCode: leave.leaveTypeId?.code || '',
          autoSource: 'leave',
        };
      } else if (hol) {
        days[d] = {
          ...(explicit || {}),
          date: d,
          dayType: 'holiday',
          holidayName: hol.name,
          autoSource: 'holiday',
        };
      } else if (explicit) {
        days[d] = { ...explicit, autoSource: 'roster' };
      } else if (isWeeklyOffDate(d, { employee: emp, settings, shift: effectiveShift })) {
        days[d] = {
          date: d,
          dayType: 'week_off',
          shiftId: null,
          autoSource: 'weekly_policy',
        };
      } else {
        days[d] = {
          date: d,
          dayType: 'working',
          shiftId: fallbackShift,
          autoSource: 'default',
        };
      }
    }

    return {
      employee: emp,
      days,
    };
  });

  return { startDate, endDate, dates, holidays, rows };
}

async function assignRosterCell(workspaceId, payload, user) {
  const { employeeId, date, shiftId, dayType, notes } = payload || {};
  if (!employeeId) throw new ApiError(400, 'employeeId is required');
  if (!isValidIsoDate(date)) throw new ApiError(400, 'Valid date (YYYY-MM-DD) is required');

  const resolvedDayType = dayType || (shiftId ? 'working' : 'week_off');
  return Roster.findOneAndUpdate(
    { workspaceId, employeeId, date },
    {
      $set: {
        shiftId: resolvedDayType === 'working' ? shiftId || null : null,
        dayType: resolvedDayType,
        notes: String(notes || '').trim(),
        assignedBy: {
          userId: String(user?._id || user?.id || ''),
          name: user?.name || '',
        },
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  )
    .populate('shiftId', 'name startTime endTime')
    .lean();
}

async function bulkAssignRoster(workspaceId, payload, user) {
  const {
    employeeIds,
    department,
    startDate,
    endDate,
    shiftId,
    weeklyOffDays = [0],
  } = payload || {};

  if (!isValidIsoDate(startDate) || !isValidIsoDate(endDate)) {
    throw new ApiError(400, 'Valid startDate and endDate (YYYY-MM-DD) are required');
  }
  const dates = enumerateDates(startDate, endDate, 62);
  if (dates.length === 0) throw new ApiError(400, 'Invalid date range');

  let targetEmpIds = Array.isArray(employeeIds) ? employeeIds.filter(Boolean) : [];
  if (targetEmpIds.length > 0) {
    const validEmps = await Employee.find({
      _id: { $in: targetEmpIds },
      workspaceId,
    })
      .select('_id')
      .lean();
    targetEmpIds = validEmps.map((e) => e._id);
  } else {
    const empFilter = { workspaceId, status: 'active' };
    if (department && department !== 'all') {
      empFilter.department = new RegExp(`^${String(department).trim()}$`, 'i');
    }
    const emps = await Employee.find(empFilter).select('_id').lean();
    targetEmpIds = emps.map((e) => e._id);
  }

  if (targetEmpIds.length === 0) {
    throw new ApiError(400, 'No matching employees found for roster assignment');
  }

  const offSet = new Set(
    (Array.isArray(weeklyOffDays) ? weeklyOffDays : [0]).map((d) => Number(d))
  );
  const holidays = await Holiday.find({
    workspaceId,
    date: { $gte: startDate, $lte: endDate },
  })
    .select('date')
    .lean();
  const holidaySet = new Set(holidays.map((h) => h.date));

  const assignedBy = {
    userId: String(user?._id || user?.id || ''),
    name: user?.name || '',
  };

  const ops = [];
  for (const empId of targetEmpIds) {
    for (const d of dates) {
      const dow = new Date(`${d}T00:00:00Z`).getUTCDay();
      let dayType = 'working';
      if (holidaySet.has(d)) dayType = 'holiday';
      else if (offSet.has(dow)) dayType = 'week_off';

      ops.push({
        updateOne: {
          filter: { workspaceId, employeeId: empId, date: d },
          update: {
            $set: {
              shiftId: dayType === 'working' ? shiftId || null : null,
              dayType,
              assignedBy,
            },
          },
          upsert: true,
        },
      });
    }
  }

  const result = ops.length > 0 ? await Roster.bulkWrite(ops) : { upsertedCount: 0, modifiedCount: 0 };
  return {
    employeesCount: targetEmpIds.length,
    daysCount: dates.length,
    upsertedCount: result.upsertedCount || 0,
    modifiedCount: result.modifiedCount || 0,
  };
}

async function copyRosterWeek(workspaceId, payload, user) {
  const { sourceStartDate, targetStartDate } = payload || {};
  if (!isValidIsoDate(sourceStartDate) || !isValidIsoDate(targetStartDate)) {
    throw new ApiError(400, 'Valid sourceStartDate and targetStartDate (YYYY-MM-DD) are required');
  }

  const srcStart = new Date(`${sourceStartDate}T00:00:00Z`);
  const srcEndObj = new Date(srcStart);
  srcEndObj.setUTCDate(srcEndObj.getUTCDate() + 6);
  const srcEnd = srcEndObj.toISOString().slice(0, 10);

  const sourceEntries = await Roster.find({
    workspaceId,
    date: { $gte: sourceStartDate, $lte: srcEnd },
  }).lean();

  if (sourceEntries.length === 0) {
    throw new ApiError(404, 'No roster entries found in the source week');
  }

  const tgtStart = new Date(`${targetStartDate}T00:00:00Z`);
  const assignedBy = {
    userId: String(user?._id || user?.id || ''),
    name: user?.name || '',
  };

  const ops = sourceEntries.map((entry) => {
    const entryDate = new Date(`${entry.date}T00:00:00Z`);
    const offsetDays = Math.round((entryDate - srcStart) / 86400000);
    const targetDateObj = new Date(tgtStart);
    targetDateObj.setUTCDate(targetDateObj.getUTCDate() + offsetDays);
    const targetDate = targetDateObj.toISOString().slice(0, 10);

    return {
      updateOne: {
        filter: { workspaceId, employeeId: entry.employeeId, date: targetDate },
        update: {
          $set: {
            shiftId: entry.shiftId || null,
            dayType: entry.dayType,
            notes: entry.notes || '',
            assignedBy,
          },
        },
        upsert: true,
      },
    };
  });

  await Roster.bulkWrite(ops);
  return { copiedEntries: ops.length, targetStartDate };
}

// --- Daily Register & 9-Metric Summary ---
async function getDailyAttendance(workspaceId, date, { department } = {}) {
  const targetDate = isValidIsoDate(date) ? date : getTodayInTimezone('Asia/Kolkata');

  const empFilter = { workspaceId, status: 'active' };
  if (department && department !== 'all') {
    empFilter.department = new RegExp(`^${String(department).trim()}$`, 'i');
  }

  const [
    employees,
    records,
    holiday,
    rosters,
    defaultShift,
    settings,
    approvedLeaves,
    otherPendingAtt,
    otherPendingReg,
  ] = await Promise.all([
    Employee.find(empFilter)
      .populate('departmentId', 'name code')
      .populate('shiftId', 'name startTime endTime graceMinutes halfDayMinutes fullDayMinutes weeklyOffDays')
      .sort({ employeeCode: 1 })
      .lean(),
    Attendance.find({ workspaceId, date: targetDate }).lean(),
    Holiday.findOne({ workspaceId, date: targetDate }).lean(),
    Roster.find({ workspaceId, date: targetDate })
      .populate('shiftId', 'name startTime endTime graceMinutes halfDayMinutes fullDayMinutes weeklyOffDays')
      .lean(),
    Shift.findOne({ workspaceId, isDefault: true }).lean(),
    getOrCreateSettings(workspaceId),
    LeaveRequest.find({
      workspaceId,
      status: 'approved',
      startDate: { $lte: targetDate },
      endDate: { $gte: targetDate },
    })
      .populate('leaveTypeId', 'name code')
      .lean(),
    Attendance.countDocuments({ workspaceId, date: { $ne: targetDate }, approvalStatus: 'pending' }),
    RegularisationRequest.countDocuments({ workspaceId, status: 'pending' }),
  ]);

  const recordMap = new Map(records.map((r) => [String(r.employeeId), r]));
  const rosterMap = new Map(rosters.map((r) => [String(r.employeeId), r]));
  const leaveMap = new Map(approvedLeaves.map((l) => [String(l.employeeId), l]));

  const summary = {
    totalStaff: employees.length,
    present: 0,
    absent: 0,
    halfDay: 0,
    overtimeMinutes: 0,
    fineMinutes: 0,
    leave: 0,
    punchedIn: 0,
    punchedOut: 0,
    pendingApprovals: 0,
    otherDatesPendingCount: otherPendingAtt + otherPendingReg,
  };

  const rows = employees.map((emp) => {
    const empKey = String(emp._id);
    let rec = recordMap.get(empKey) || null;
    const roster = rosterMap.get(empKey) || null;
    const approvedLeave = leaveMap.get(empKey) || null;
    const baseShift = roster?.shiftId || emp.shiftId || defaultShift || null;

    let dayType = 'working';
    if (approvedLeave) dayType = 'on_leave';
    else if (holiday) dayType = 'holiday';
    else if (roster?.dayType) dayType = roster.dayType;
    else if (isWeeklyOffDate(targetDate, { employee: emp, settings, shift: baseShift })) {
      dayType = 'week_off';
    }

    const effectiveShift =
      dayType === 'week_off' || dayType === 'holiday' || dayType === 'on_leave'
        ? null
        : baseShift;

    if (!rec && (dayType === 'on_leave' || dayType === 'holiday' || dayType === 'week_off')) {
      rec = {
        _id: `virtual-${empKey}-${targetDate}`,
        workspaceId,
        employeeId: emp._id,
        date: targetDate,
        status:
          dayType === 'on_leave'
            ? 'on_leave'
            : dayType === 'holiday'
            ? 'holiday'
            : 'weekend',
        workMinutes: 0,
        overtimeMinutes: 0,
        source: 'manual',
        remarks:
          dayType === 'on_leave'
            ? `Approved Leave (${approvedLeave?.leaveTypeId?.name || 'Leave'})`
            : dayType === 'holiday'
            ? `Holiday: ${holiday?.name || 'Public Holiday'}`
            : 'Weekly Off',
      };
    }

    if (rec) {
      if (rec.status === 'present' || rec.status === 'late') summary.present += 1;
      else if (rec.status === 'absent') summary.absent += 1;
      else if (rec.status === 'half_day') summary.halfDay += 1;
      else if (rec.status === 'on_leave') summary.leave += 1;

      summary.overtimeMinutes += rec.overtimeMinutes || 0;
      summary.fineMinutes += rec.fineMinutes || 0;
      if (rec.checkIn) summary.punchedIn += 1;
      if (rec.checkOut) summary.punchedOut += 1;
      if (rec.approvalStatus === 'pending') summary.pendingApprovals += 1;
    }

    return {
      employee: emp,
      attendance: rec,
      roster: { dayType, shift: effectiveShift },
      effectiveShift,
    };
  });

  return {
    date: targetDate,
    holiday,
    summary,
    rows,
  };
}

async function markAttendance(workspaceId, payload, user) {
  const {
    employeeId,
    date,
    status,
    checkIn,
    checkOut,
    punches,
    breaks,
    punchAction,
    time,
    breakType,
    remarks,
    source,
    autoEvaluate,
    fineMinutes,
    fineAmount,
    fineReason,
    overtimeMinutes,
    overtimeAmount,
    onDuty,
    dailyWorkEntry,
    approvalStatus,
    actionLabel,
  } = payload || {};

  if (!employeeId) throw new ApiError(400, 'employeeId is required');
  if (!isValidIsoDate(date)) throw new ApiError(400, 'Valid date (YYYY-MM-DD) is required');

  const [emp, settings, existing] = await Promise.all([
    Employee.findOne({ _id: employeeId, workspaceId }).populate('shiftId').lean(),
    getOrCreateSettings(workspaceId),
    Attendance.findOne({ workspaceId, employeeId, date }).lean(),
  ]);
  if (!emp) throw new ApiError(404, 'Employee not found in this workspace');

  const { shift } = await resolveEffectiveShift(workspaceId, emp, date);
  let resolvedCheckIn = checkIn !== undefined ? checkIn : existing?.checkIn || null;
  let resolvedCheckOut = checkOut !== undefined ? checkOut : existing?.checkOut || null;
  let resolvedPunches =
    punches !== undefined
      ? punches
      : checkIn !== undefined || checkOut !== undefined
      ? resolvedCheckIn
        ? [{ checkIn: resolvedCheckIn, checkOut: resolvedCheckOut }]
        : []
      : existing?.punches || [];
  let resolvedBreaks = breaks !== undefined ? breaks : existing?.breaks || [];
  let resolvedActionLabel = actionLabel;

  if (punchAction) {
    const actionTime = String(time || '').trim();
    if (!/^\d{2}:\d{2}$/.test(actionTime)) {
      throw new ApiError(400, 'Valid time (HH:mm) is required');
    }

    const basePunches =
      Array.isArray(existing?.punches) && existing.punches.length > 0
        ? existing.punches.map((p) => ({ ...p }))
        : existing?.checkIn
        ? [{ checkIn: existing.checkIn, checkOut: existing.checkOut || null }]
        : [];
    const baseBreaks = Array.isArray(existing?.breaks)
      ? existing.breaks.map((b) => ({ ...b }))
      : [];

    if (punchAction === 'punch_in') {
      if (basePunches.some((p) => !p.checkOut)) {
        throw new ApiError(400, 'Employee already has an open punch-in. Mark Punch Out first.');
      }
      basePunches.push({ checkIn: actionTime, checkOut: null });
      resolvedPunches = basePunches;
      resolvedActionLabel = resolvedActionLabel || `Marked Punch In at ${actionTime}`;
    } else if (punchAction === 'punch_out') {
      let openIdx = -1;
      for (let i = basePunches.length - 1; i >= 0; i -= 1) {
        if (!basePunches[i].checkOut) {
          openIdx = i;
          break;
        }
      }
      if (openIdx === -1) {
        throw new ApiError(400, 'No open punch-in found. Mark Punch In first.');
      }
      basePunches[openIdx] = { ...basePunches[openIdx], checkOut: actionTime };
      resolvedPunches = basePunches;
      resolvedActionLabel = resolvedActionLabel || `Marked Punch Out at ${actionTime}`;
    } else if (punchAction === 'break_in') {
      if (baseBreaks.some((b) => !b.endTime)) {
        throw new ApiError(400, 'Employee already has an active break. Mark Break Out first.');
      }
      baseBreaks.push({
        startTime: actionTime,
        endTime: null,
        type: breakType || 'lunch',
      });
      resolvedBreaks = baseBreaks;
      resolvedActionLabel = resolvedActionLabel || `Marked Break In at ${actionTime}`;
    } else if (punchAction === 'break_out') {
      let openIdx = -1;
      for (let i = baseBreaks.length - 1; i >= 0; i -= 1) {
        if (!baseBreaks[i].endTime) {
          openIdx = i;
          break;
        }
      }
      if (openIdx === -1) {
        throw new ApiError(400, 'No active break found. Mark Break In first.');
      }
      baseBreaks[openIdx] = { ...baseBreaks[openIdx], endTime: actionTime };
      resolvedBreaks = baseBreaks;
      resolvedActionLabel = resolvedActionLabel || `Marked Break Out at ${actionTime}`;
    } else {
      throw new ApiError(400, `Invalid punchAction: ${punchAction}`);
    }
  }

  const usePunchesAsSource = punches !== undefined || punchAction === 'punch_in' || punchAction === 'punch_out';
  const evaluated = evaluateAttendanceRules({
    checkIn: usePunchesAsSource ? null : resolvedCheckIn,
    checkOut: usePunchesAsSource ? null : resolvedCheckOut,
    punches: resolvedPunches,
    breaks: resolvedBreaks,
    shift,
    settings,
    explicitStatus: status || existing?.status,
    autoEvaluate: Boolean(autoEvaluate || punchAction),
  });

  const updateFields = {
    status: evaluated.status,
    checkIn: evaluated.firstCheckIn,
    checkOut: evaluated.lastCheckOut,
    punches: evaluated.punches,
    breaks: evaluated.breaks,
    breakMinutes: evaluated.breakMinutes,
    excessBreakMinutes: evaluated.excessBreakMinutes,
    lateMinutes: evaluated.lateMinutes,
    earlyOutMinutes: evaluated.earlyOutMinutes,
    workMinutes:
      payload.workMinutes !== undefined ? Number(payload.workMinutes) : evaluated.workMinutes,
    overtimeMinutes:
      overtimeMinutes !== undefined
        ? Number(overtimeMinutes)
        : evaluated.overtimeMinutes,
    overtimeAmount:
      overtimeAmount !== undefined
        ? Number(overtimeAmount)
        : evaluated.overtimeAmount,
    fineMinutes:
      fineMinutes !== undefined ? Number(fineMinutes) : evaluated.fineMinutes,
    fineAmount:
      fineAmount !== undefined ? Number(fineAmount) : evaluated.fineAmount,
    fineReason:
      fineReason !== undefined ? String(fineReason).trim() : evaluated.fineReason,
    source: source || existing?.source || 'manual',
    markedBy: {
      userId: String(user?._id || user?.id || ''),
      name: user?.name || '',
    },
  };

  if (remarks !== undefined) updateFields.remarks = String(remarks).trim();
  if (onDuty !== undefined) updateFields.onDuty = Boolean(onDuty);
  if (dailyWorkEntry !== undefined) updateFields.dailyWorkEntry = String(dailyWorkEntry).trim();
  if (approvalStatus !== undefined) updateFields.approvalStatus = approvalStatus;

  const logEntry = {
    action: resolvedActionLabel || `Marked ${updateFields.status}`,
    byUserId: String(user?._id || user?.id || ''),
    byName: user?.name || '',
    at: new Date(),
    note: remarks || updateFields.fineReason || dailyWorkEntry || '',
  };

  const saved = await Attendance.findOneAndUpdate(
    { workspaceId, employeeId, date },
    {
      $set: updateFields,
      $push: { logs: logEntry },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  if (evaluated.lateMinutes > 0) {
    triggerRuleEmail({
      workspaceId,
      employeeId,
      date,
      ruleKey: 'lateArrivalAlert',
      context: {
        shiftName: shift?.name || 'Shift',
        punchTime: evaluated.firstCheckIn || '',
        lateMinutes: evaluated.lateMinutes,
      },
    });
  }
  if (evaluated.earlyOutMinutes > 0) {
    triggerRuleEmail({
      workspaceId,
      employeeId,
      date,
      ruleKey: 'earlyOutAlert',
      context: {
        shiftName: shift?.name || 'Shift',
        punchTime: evaluated.lastCheckOut || '',
        earlyOutMinutes: evaluated.earlyOutMinutes,
      },
    });
  }
  if (updateFields.overtimeMinutes > 0) {
    triggerRuleEmail({
      workspaceId,
      employeeId,
      date,
      ruleKey: 'overtimeLoggedAlert',
      context: { overtimeMinutes: updateFields.overtimeMinutes },
    });
  }

  return saved;
}

async function bulkMarkAttendance(workspaceId, payload, user) {
  const { date, entries } = payload || {};
  if (!isValidIsoDate(date)) throw new ApiError(400, 'Valid date (YYYY-MM-DD) is required');
  if (!Array.isArray(entries) || entries.length === 0) {
    throw new ApiError(400, 'entries array is required');
  }

  const markedBy = {
    userId: String(user?._id || user?.id || ''),
    name: user?.name || '',
  };

  const ops = entries.map((entry) => {
    const workMinutes =
      entry.workMinutes !== undefined
        ? Number(entry.workMinutes)
        : computeMinutes(entry.checkIn, entry.checkOut);
    return {
      updateOne: {
        filter: { workspaceId, employeeId: entry.employeeId, date },
        update: {
          $set: {
            status: entry.status || 'present',
            checkIn: entry.checkIn || null,
            checkOut: entry.checkOut || null,
            workMinutes,
            remarks: String(entry.remarks || '').trim(),
            source: entry.source || 'manual',
            markedBy,
          },
          $push: {
            logs: {
              action: `Bulk marked ${entry.status || 'present'}`,
              byUserId: markedBy.userId,
              byName: markedBy.name,
              at: new Date(),
              note: entry.remarks || '',
            },
          },
        },
        upsert: true,
      },
    };
  });

  const result = await Attendance.bulkWrite(ops);
  return {
    date,
    matchedCount: result.matchedCount,
    modifiedCount: result.modifiedCount,
    upsertedCount: result.upsertedCount,
  };
}

const VALID_STATUSES = new Set([
  'present',
  'absent',
  'half_day',
  'late',
  'on_leave',
  'holiday',
  'weekend',
]);

async function bulkUploadAttendance(workspaceId, payload, user) {
  const { rows, autoEvaluate = true } = payload || {};
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new ApiError(400, 'rows array is required');
  }

  const [employees, settings] = await Promise.all([
    Employee.find({ workspaceId }).populate('shiftId').lean(),
    getOrCreateSettings(workspaceId),
  ]);

  const byCode = new Map();
  const byId = new Map();
  for (const emp of employees) {
    if (emp.employeeCode) byCode.set(String(emp.employeeCode).trim().toUpperCase(), emp);
    byId.set(String(emp._id), emp);
  }

  const markedBy = {
    userId: String(user?._id || user?.id || ''),
    name: user?.name || '',
  };

  const errors = [];
  const ops = [];

  for (let i = 0; i < rows.length; i += 1) {
    const r = rows[i] || {};
    const rowNum = i + 1;
    const date = String(r.date || '').trim();
    if (!isValidIsoDate(date)) {
      errors.push({ row: rowNum, reason: `Invalid date "${r.date || ''}" (expected YYYY-MM-DD)` });
      continue;
    }

    const emp =
      (r.employeeId && byId.get(String(r.employeeId))) ||
      (r.employeeCode && byCode.get(String(r.employeeCode).trim().toUpperCase()));

    if (!emp) {
      errors.push({
        row: rowNum,
        reason: `Employee "${r.employeeCode || r.employeeId || ''}" not found in workspace`,
      });
      continue;
    }

    const rawStatus = String(r.status || 'present').trim().toLowerCase();
    const explicitStatus = VALID_STATUSES.has(rawStatus) ? rawStatus : 'present';
    const checkIn = r.checkIn ? String(r.checkIn).trim() : null;
    const checkOut = r.checkOut ? String(r.checkOut).trim() : null;
    const punches = checkIn ? [{ checkIn, checkOut }] : [];

    const { shift } = await resolveEffectiveShift(workspaceId, emp, date);
    const shouldAutoEval = Boolean(autoEvaluate) && Boolean(checkIn) && explicitStatus !== 'absent' && explicitStatus !== 'on_leave';
    const evaluated = evaluateAttendanceRules({
      checkIn,
      checkOut,
      punches,
      breaks: [],
      shift,
      settings,
      explicitStatus,
      autoEvaluate: shouldAutoEval,
    });

    const remarks = String(r.remarks || '').trim();

    ops.push({
      updateOne: {
        filter: { workspaceId, employeeId: emp._id, date },
        update: {
          $set: {
            status: evaluated.status,
            checkIn: evaluated.firstCheckIn,
            checkOut: evaluated.lastCheckOut,
            punches: evaluated.punches,
            breakMinutes: evaluated.breakMinutes,
            excessBreakMinutes: evaluated.excessBreakMinutes,
            lateMinutes: evaluated.lateMinutes,
            earlyOutMinutes: evaluated.earlyOutMinutes,
            workMinutes: evaluated.workMinutes,
            overtimeMinutes: evaluated.overtimeMinutes,
            overtimeAmount: evaluated.overtimeAmount,
            fineMinutes: evaluated.fineMinutes,
            fineAmount: evaluated.fineAmount,
            fineReason: evaluated.fineReason,
            approvalStatus: 'approved',
            source: 'import',
            remarks,
            markedBy,
          },
          $push: {
            logs: {
              action: `Bulk imported (${evaluated.status})`,
              byUserId: markedBy.userId,
              byName: markedBy.name,
              at: new Date(),
              note: remarks || 'Back-dated attendance CSV import',
            },
          },
        },
        upsert: true,
      },
    });
  }

  if (ops.length > 0) {
    await Attendance.bulkWrite(ops);
  }

  return {
    importedCount: ops.length,
    skippedCount: errors.length,
    errors,
  };
}

// --- Approvals & Regularisation ---
async function getPendingApprovals(workspaceId) {
  const [attendancePending, regularisationPending] = await Promise.all([
    Attendance.find({ workspaceId, approvalStatus: 'pending' })
      .populate('employeeId', 'employeeCode firstName lastName department')
      .sort({ date: -1 })
      .lean(),
    RegularisationRequest.find({ workspaceId, status: 'pending' })
      .populate('employeeId', 'employeeCode firstName lastName department')
      .sort({ date: -1 })
      .lean(),
  ]);

  return { attendancePending, regularisationPending };
}

async function updateAttendanceApproval(workspaceId, attendanceId, approvalStatus, user) {
  if (!['approved', 'rejected'].includes(approvalStatus)) {
    throw new ApiError(400, 'approvalStatus must be approved or rejected');
  }
  const rec = await Attendance.findOneAndUpdate(
    { _id: attendanceId, workspaceId },
    {
      $set: { approvalStatus },
      $push: {
        logs: {
          action: `Approval ${approvalStatus}`,
          byUserId: String(user?._id || user?.id || ''),
          byName: user?.name || '',
          at: new Date(),
          note: '',
        },
      },
    },
    { new: true }
  );
  if (!rec) throw new ApiError(404, 'Attendance record not found');
  return rec;
}

async function listRegularisationRequests(workspaceId, query = {}) {
  const filter = { workspaceId };
  if (query.status && query.status !== 'all') filter.status = query.status;
  return RegularisationRequest.find(filter)
    .populate('employeeId', 'employeeCode firstName lastName department')
    .sort({ createdAt: -1 })
    .lean();
}

async function createRegularisationRequest(workspaceId, payload) {
  const { employeeId, date, requestedCheckIn, requestedCheckOut, requestedStatus, reason } =
    payload || {};
  if (!employeeId || !isValidIsoDate(date)) {
    throw new ApiError(400, 'employeeId and valid date (YYYY-MM-DD) are required');
  }
  const created = await RegularisationRequest.create({
    workspaceId,
    employeeId,
    date,
    requestedCheckIn: requestedCheckIn || null,
    requestedCheckOut: requestedCheckOut || null,
    requestedStatus: requestedStatus || 'present',
    reason: String(reason || '').trim(),
  });
  return RegularisationRequest.findById(created._id)
    .populate('employeeId', 'employeeCode firstName lastName department')
    .lean();
}

async function updateRegularisationStatus(workspaceId, requestId, payload, user) {
  const { status, comment } = payload || {};
  if (!['approved', 'rejected'].includes(status)) {
    throw new ApiError(400, 'Status must be approved or rejected');
  }
  const doc = await RegularisationRequest.findOne({ _id: requestId, workspaceId });
  if (!doc) throw new ApiError(404, 'Regularisation request not found');

  doc.status = status;
  doc.reviewedBy = {
    userId: String(user?._id || user?.id || ''),
    name: user?.name || '',
    reviewedAt: new Date(),
    comment: String(comment || '').trim(),
  };
  await doc.save();

  if (status === 'approved') {
    await markAttendance(
      workspaceId,
      {
        employeeId: doc.employeeId,
        date: doc.date,
        status: doc.requestedStatus,
        checkIn: doc.requestedCheckIn,
        checkOut: doc.requestedCheckOut,
        remarks: doc.reason || 'Regularised',
        approvalStatus: 'approved',
        actionLabel: 'Regularisation Approved',
      },
      user
    );
  }

  triggerRuleEmail({
    workspaceId,
    employeeId: doc.employeeId,
    date: doc.date,
    ruleKey: 'regularisationRequestAlert',
    context: { status },
  });

  return RegularisationRequest.findById(doc._id)
    .populate('employeeId', 'employeeCode firstName lastName department')
    .lean();
}

// --- CSV Daily Report ---
async function exportDailyCsv(workspaceId, date, { department } = {}) {
  const data = await getDailyAttendance(workspaceId, date, { department });
  const header = [
    'Employee Code',
    'Name',
    'Department',
    'Date',
    'Status',
    'Check In',
    'Check Out',
    'Punches',
    'Break Minutes',
    'Work Minutes',
    'Overtime Minutes',
    'Fine Minutes',
    'Fine Amount',
    'Remarks',
  ].join(',');

  const lines = data.rows.map(({ employee, attendance }) => {
    const name = `${employee.firstName || ''} ${employee.lastName || ''}`.trim().replace(/"/g, '""');
    const dept = (employee.department || '').replace(/"/g, '""');
    const remarks = (attendance?.remarks || '').replace(/"/g, '""');
    return [
      employee.employeeCode,
      `"${name}"`,
      `"${dept}"`,
      data.date,
      attendance?.status || 'not_marked',
      attendance?.checkIn || '',
      attendance?.checkOut || '',
      attendance?.punches?.length || (attendance?.checkIn ? 1 : 0),
      attendance?.breakMinutes || 0,
      attendance?.workMinutes || 0,
      attendance?.overtimeMinutes || 0,
      attendance?.fineMinutes || 0,
      attendance?.fineAmount || 0,
      `"${remarks}"`,
    ].join(',');
  });

  return {
    filename: `attendance-${data.date}.csv`,
    csv: [header, ...lines].join('\n'),
  };
}

async function getMonthlySummary(workspaceId, month, year) {
  const m = Number(month);
  const y = Number(year);
  if (!m || m < 1 || m > 12 || !y) {
    throw new ApiError(400, 'Valid month (1-12) and year are required');
  }
  const prefix = `${y}-${String(m).padStart(2, '0')}-`;

  const [employees, records, holidays] = await Promise.all([
    Employee.find({ workspaceId, status: 'active' })
      .populate('departmentId', 'name code')
      .sort({ employeeCode: 1 })
      .lean(),
    Attendance.find({ workspaceId, date: { $regex: `^${prefix}` } }).lean(),
    Holiday.find({ workspaceId, date: { $regex: `^${prefix}` } }).lean(),
  ]);

  const byEmp = new Map();
  for (const r of records) {
    const key = String(r.employeeId);
    if (!byEmp.has(key)) byEmp.set(key, []);
    byEmp.get(key).push(r);
  }

  const summary = employees.map((emp) => {
    const empRecords = byEmp.get(String(emp._id)) || [];
    const counts = {
      present: 0,
      late: 0,
      half_day: 0,
      absent: 0,
      on_leave: 0,
      holiday: 0,
      weekend: 0,
    };
    const days = {};
    for (const rec of empRecords) {
      if (counts[rec.status] !== undefined) counts[rec.status] += 1;
      days[rec.date] = rec.status;
    }
    return { employee: emp, counts, days };
  });

  return { month: m, year: y, holidays, summary };
}

const { getHrmsCache, withInvalidation } = require('../../utils/hrmsCache');

const invAtt = (fn) => withInvalidation(fn, { prefixes: ['att:', 'empatt:'] });

module.exports = {
  listShifts: (...args) => {
    const wsId = String(args[0] || 'default');
    return getHrmsCache().getOrSet(`att:shifts:${wsId}`, () => listShifts(...args), 180);
  },
  createShift: invAtt(createShift),
  updateShift: invAtt(updateShift),
  deleteShift: invAtt(deleteShift),
  listHolidays: (...args) => {
    const cache = getHrmsCache();
    const wsId = String(args[0] || 'default');
    return cache.getOrSet(
      `att:holidays:${wsId}:${cache.hashQuery(args[1])}`,
      () => listHolidays(...args),
      180
    );
  },
  createHoliday: invAtt(createHoliday),
  updateHoliday: invAtt(updateHoliday),
  bulkCreateHolidays: invAtt(bulkCreateHolidays),
  deleteHoliday: invAtt(deleteHoliday),
  getRosterGrid: (...args) => {
    const cache = getHrmsCache();
    const wsId = String(args[0] || 'default');
    return cache.getOrSet(
      `att:roster:${wsId}:${cache.hashQuery(args[1])}`,
      () => getRosterGrid(...args),
      45
    );
  },
  assignRosterCell: invAtt(assignRosterCell),
  bulkAssignRoster: invAtt(bulkAssignRoster),
  copyRosterWeek: invAtt(copyRosterWeek),
  getDailyAttendance: (...args) => {
    const cache = getHrmsCache();
    const wsId = String(args[0] || 'default');
    return cache.getOrSet(
      `att:daily:${wsId}:${cache.hashQuery(args[1])}`,
      () => getDailyAttendance(...args),
      45
    );
  },
  markAttendance: invAtt(markAttendance),
  bulkMarkAttendance: invAtt(bulkMarkAttendance),
  bulkUploadAttendance: invAtt(bulkUploadAttendance),
  getPendingApprovals,
  updateAttendanceApproval: invAtt(updateAttendanceApproval),
  listRegularisationRequests,
  createRegularisationRequest: invAtt(createRegularisationRequest),
  updateRegularisationStatus: invAtt(updateRegularisationStatus),
  exportDailyCsv,
  getMonthlySummary: (...args) => {
    const cache = getHrmsCache();
    const wsId = String(args[0] || 'default');
    return cache.getOrSet(
      `att:monthly:${wsId}:${cache.hashQuery(args[1])}`,
      () => getMonthlySummary(...args),
      60
    );
  },
};
