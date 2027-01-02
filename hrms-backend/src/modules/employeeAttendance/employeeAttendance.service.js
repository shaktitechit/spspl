const { reverseGeocodeQuiet } = require('../../utils/reverseGeocode');
const Workspace = require('../../models/Workspace.model');
const Employee = require('../../models/Employee.model');
const Shift = require('../../models/Shift.model');
const Roster = require('../../models/Roster.model');
const Attendance = require('../../models/Attendance.model');
const AttendanceSettings = require('../../models/AttendanceSettings.model');
const Holiday = require('../../models/Holiday.model');
const LeaveType = require('../../models/LeaveType.model');
const LeaveRequest = require('../../models/LeaveRequest.model');
const RegularisationRequest = require('../../models/RegularisationRequest.model');
const EmployeeLocationLog = require('../../models/EmployeeLocationLog.model');
const { isWeeklyOffDate } = require('../../utils/weeklyOff');
const { ApiError } = require('../../utils/ApiError');
const { triggerRuleEmail } = require('../attendance/emailAutomation.service');
const { evaluateAttendanceRules } = require('../attendance/attendanceRuleEngine');

function formatInTimezone(dateObj, timeZone) {
  try {
    const tz = timeZone || 'Asia/Kolkata';
    const date = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(dateObj);
    const time = new Intl.DateTimeFormat('en-GB', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(dateObj);
    return { date, time: time.startsWith('24:') ? `00:${time.slice(3)}` : time };
  } catch {
    const d = dateObj;
    return {
      date: d.toISOString().slice(0, 10),
      time: `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`,
    };
  }
}

function resolveUserDateTime(payload = {}, workspaceTimezone = 'Asia/Kolkata') {
  const now = new Date();
  const tz = payload?.clientTimezone || workspaceTimezone || 'Asia/Kolkata';
  const fallback = formatInTimezone(now, tz);
  const date =
    typeof payload?.clientDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(payload.clientDate)
      ? payload.clientDate
      : fallback.date;
  const time =
    typeof payload?.clientTime === 'string' && /^\d{2}:\d{2}$/.test(payload.clientTime)
      ? payload.clientTime
      : fallback.time;
  return { date, time };
}

function toMinutes(hhmm) {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return null;
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function haversineMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function getEligibility(user) {
  const userId = String(user?._id || user?.id || '');
  if (!userId) return { hasWorkspace: false, workspaces: [], defaultWorkspaceId: null };

  const employees = await Employee.find({
    userId,
    status: 'active',
  })
    .select('_id workspaceId employeeCode firstName lastName designation department shiftId')
    .lean();

  if (employees.length === 0) {
    return { hasWorkspace: false, workspaces: [], defaultWorkspaceId: null };
  }

  const wsIds = employees.map((e) => e.workspaceId);
  const activeWorkspaces = await Workspace.find({
    _id: { $in: wsIds },
    status: 'active',
  })
    .select('_id name code location timezone currency')
    .lean();

  const wsMap = new Map(activeWorkspaces.map((w) => [String(w._id), w]));
  const memberships = employees
    .filter((e) => wsMap.has(String(e.workspaceId)))
    .map((e) => ({
      workspace: wsMap.get(String(e.workspaceId)),
      employee: e,
    }));

  return {
    hasWorkspace: memberships.length > 0,
    workspaces: memberships,
    defaultWorkspaceId: memberships[0]?.workspace?._id || null,
  };
}

async function resolveEmployeeContext(user, workspaceId) {
  const userId = String(user?._id || user?.id || '');
  const filter = { userId, status: 'active' };
  if (workspaceId) filter.workspaceId = workspaceId;

  const employee = await Employee.findOne(filter).populate('shiftId').lean();
  if (!employee) {
    throw new ApiError(403, 'You are not linked to an active workspace employee profile');
  }

  const workspace = await Workspace.findOne({ _id: employee.workspaceId, status: 'active' }).lean();
  if (!workspace) {
    throw new ApiError(403, 'Workspace is not active');
  }

  let shift = employee.shiftId || null;
  if (!shift) {
    shift = await Shift.findOne({ workspaceId: workspace._id, isDefault: true }).lean();
  }

  const settings = await AttendanceSettings.findOne({ workspaceId: workspace._id }).lean();
  return { employee, workspace, shift, settings };
}

async function resolveTodaySchedule(workspace, employee, date) {
  const [roster, holiday, defaultShift, settings] = await Promise.all([
    Roster.findOne({ workspaceId: workspace._id, employeeId: employee._id, date })
      .populate('shiftId')
      .lean(),
    Holiday.findOne({ workspaceId: workspace._id, date }).lean(),
    Shift.findOne({ workspaceId: workspace._id, isDefault: true }).lean(),
    AttendanceSettings.findOne({ workspaceId: workspace._id }).lean(),
  ]);

  const effectiveShift = roster?.shiftId || employee.shiftId || defaultShift || null;
  let dayType = 'working';
  if (holiday) {
    dayType = 'holiday';
  } else if (roster?.dayType) {
    dayType = roster.dayType;
  } else if (isWeeklyOffDate(date, { employee, settings, shift: effectiveShift })) {
    dayType = 'week_off';
  }

  return { shift: effectiveShift, dayType, holiday, rosterNotes: roster?.notes || '' };
}

function getActiveGeofenceZones(settings) {
  const list = Array.isArray(settings?.geofences)
    ? settings.geofences.filter((z) => z.isActive !== false)
    : [];
  if (list.length > 0) return list;
  if (settings?.geofence?.latitude || settings?.geofence?.longitude) {
    return [
      {
        name: settings.geofence.locationName || 'Office',
        address: '',
        latitude: settings.geofence.latitude,
        longitude: settings.geofence.longitude,
        radiusMeters: settings.geofence.radiusMeters || 200,
        isActive: true,
      },
    ];
  }
  return [];
}

function resolveEmployeePolicy(employee, settings) {
  const templates = Array.isArray(settings?.attendanceTemplates)
    ? settings.attendanceTemplates
    : [];
  const tpl =
    (employee?.attendanceTemplateId &&
      templates.find((t) => String(t._id) === String(employee.attendanceTemplateId))) ||
    templates.find((t) => t.isDefault) ||
    templates[0] ||
    null;

  const allZones = getActiveGeofenceZones(settings);
  const enforceGeofence = tpl
    ? Boolean(tpl.enforceGeofence || tpl.mode === 'geofence')
    : Boolean(settings?.geofence?.enabled);

  const selectedIds = Array.isArray(tpl?.geofenceIds) ? tpl.geofenceIds.map(String) : [];
  const allowedZones =
    selectedIds.length > 0
      ? allZones.filter((z) => z._id && selectedIds.includes(String(z._id)))
      : allZones;

  return {
    templateId: tpl?._id ? String(tpl._id) : null,
    templateName: tpl?.name || 'Default Policy',
    mode: tpl?.mode || 'web',
    enforceGeofence,
    allowedZones,
    requireSelfieOnCheckIn: Boolean(tpl?.requireSelfieOnCheckIn || tpl?.requireSelfie),
    requireSelfieOnCheckOut: Boolean(tpl?.requireSelfieOnCheckOut),
    allowHolidayPunch: Boolean(tpl?.allowHolidayPunch),
    allowWeekOffPunch: Boolean(tpl?.allowWeekOffPunch),
    defaultShiftId: tpl?.defaultShiftId ? String(tpl.defaultShiftId) : null,
  };
}

function evaluatePunchEligibility(shift, punches = []) {
  const hasOpenPunch = punches.some((p) => p.checkIn && !p.checkOut);
  if (hasOpenPunch) {
    return { canPunchIn: false, reason: 'Already punched in', maxPunchesToday: null };
  }
  const shiftType = shift?.shiftType || 'fixed';
  if (shiftType === 'open') {
    return { canPunchIn: true, reason: null, maxPunchesToday: null };
  }
  if (shiftType === 'rotational') {
    const slotsCount = Math.max(1, shift?.rotationConfig?.slots?.length || 1);
    if (punches.length >= slotsCount) {
      return {
        canPunchIn: false,
        reason: `All ${slotsCount} rotational shift slot(s) completed for today`,
        maxPunchesToday: slotsCount,
      };
    }
    return { canPunchIn: true, reason: null, maxPunchesToday: slotsCount };
  }
  // fixed shift: 1 check-in and 1 check-out allowed per day
  if (punches.length >= 1) {
    return {
      canPunchIn: false,
      reason: 'Fixed shift allows only 1 check-in and 1 check-out per day',
      maxPunchesToday: 1,
    };
  }
  return { canPunchIn: true, reason: null, maxPunchesToday: 1 };
}

async function findApprovedLeaveForDate(workspaceId, employeeId, date) {
  return LeaveRequest.findOne({
    workspaceId,
    employeeId,
    status: 'approved',
    startDate: { $lte: date },
    endDate: { $gte: date },
  })
    .populate('leaveTypeId', 'name code')
    .lean();
}

async function getTodayStatus(user, query = {}) {
  const workspaceId = typeof query === 'string' ? query : query?.workspaceId;
  const { employee, workspace, settings } = await resolveEmployeeContext(user, workspaceId);
  const { date } = resolveUserDateTime(
    typeof query === 'object' ? query : {},
    workspace.timezone
  );

  const [attendance, schedule, approvedLeave] = await Promise.all([
    Attendance.findOne({ workspaceId: workspace._id, employeeId: employee._id, date }).lean(),
    resolveTodaySchedule(workspace, employee, date),
    findApprovedLeaveForDate(workspace._id, employee._id, date),
  ]);

  const punches = attendance?.punches || [];
  const breaks = attendance?.breaks || [];
  const isPunchedIn = punches.some((p) => p.checkIn && !p.checkOut);
  const isOnBreak = breaks.some((b) => b.startTime && !b.endTime);
  const isOnApprovedLeave = Boolean(approvedLeave || attendance?.status === 'on_leave');

  const policy = resolveEmployeePolicy(employee, settings);
  const activeZones = policy.allowedZones;
  const punchEligibility = evaluatePunchEligibility(schedule.shift, punches);

  return {
    date,
    workspace,
    employee,
    shift: schedule.shift,
    dayType: schedule.dayType,
    rosterNotes: schedule.rosterNotes,
    holiday: schedule.holiday,
    policy,
    isOnApprovedLeave,
    approvedLeave: approvedLeave || null,
    canPunchIn: isOnApprovedLeave ? false : punchEligibility.canPunchIn,
    punchLimitReason: isOnApprovedLeave
      ? 'Approved leave for today — punch-in/out is not required'
      : punchEligibility.reason,
    maxPunchesToday: punchEligibility.maxPunchesToday,
    geofence: {
      enabled: policy.enforceGeofence,
      locationName: activeZones[0]?.name || settings?.geofence?.locationName || '',
      latitude: activeZones[0]?.latitude ?? settings?.geofence?.latitude ?? 0,
      longitude: activeZones[0]?.longitude ?? settings?.geofence?.longitude ?? 0,
      radiusMeters: activeZones[0]?.radiusMeters ?? settings?.geofence?.radiusMeters ?? 200,
      zones: activeZones,
    },
    attendance: attendance || null,
    isPunchedIn,
    isOnBreak,
    liveTrackingEnabled: Boolean(employee.liveTrackingEnabled),
  };
}

async function punchIn(user, payload) {
  const { employee, workspace, shift, settings } = await resolveEmployeeContext(
    user,
    payload?.workspaceId
  );

  const { date, time } = resolveUserDateTime(payload, workspace.timezone);
  const [schedule, approvedLeave, existingAtt] = await Promise.all([
    resolveTodaySchedule(workspace, employee, date),
    findApprovedLeaveForDate(workspace._id, employee._id, date),
    Attendance.findOne({ workspaceId: workspace._id, employeeId: employee._id, date }).lean(),
  ]);
  if (approvedLeave || existingAtt?.status === 'on_leave') {
    throw new ApiError(403, 'You have an approved leave on this date; punch-in is not required');
  }
  const policy = resolveEmployeePolicy(employee, settings);

  if (schedule.dayType === 'holiday' && !policy.allowHolidayPunch) {
    throw new ApiError(403, 'Your attendance template does not allow punching on holidays');
  }
  if (schedule.dayType === 'week_off' && !policy.allowWeekOffPunch) {
    throw new ApiError(403, 'Your attendance template does not allow punching on weekly offs');
  }

  const selfieUrl = String(payload?.selfieDataUrl || payload?.selfieUrl || '').trim();
  if (policy.requireSelfieOnCheckIn && !selfieUrl) {
    throw new ApiError(400, 'A selfie is required for check-in under your attendance template');
  }

  const lat = payload?.latitude !== undefined ? Number(payload.latitude) : null;
  const lon = payload?.longitude !== undefined ? Number(payload.longitude) : null;

  let matchedZoneName = '';
  if (policy.enforceGeofence) {
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      throw new ApiError(400, 'GPS coordinates are required for geofenced punch-in');
    }
    const zones = policy.allowedZones;
    if (zones.length > 0) {
      let minDist = Infinity;
      let matchedZone = null;
      for (const z of zones) {
        const dist = haversineMeters(lat, lon, z.latitude, z.longitude);
        if (dist < minDist) minDist = dist;
        if (dist <= (z.radiusMeters || 200)) {
          matchedZone = z;
          break;
        }
      }
      if (!matchedZone) {
        throw new ApiError(
          403,
          `Outside allowed geofence (${Math.round(minDist)}m from nearest zone)`
        );
      }
      matchedZoneName = matchedZone.name || '';
    }
  }

  const effectiveShift = schedule.shift || shift;
  let record = await Attendance.findOne({
    workspaceId: workspace._id,
    employeeId: employee._id,
    date,
  });

  const punchCheck = evaluatePunchEligibility(effectiveShift, record?.punches || []);
  if (!punchCheck.canPunchIn) {
    throw new ApiError(400, punchCheck.reason || 'Punch-in limit reached for today');
  }

  const locationAddress =
    String(payload?.locationAddress || '').trim() ||
    (Number.isFinite(lat) && Number.isFinite(lon) ? await reverseGeocodeQuiet(lat, lon) : '');

  const punchEntry = {
    checkIn: time,
    note: payload?.note || '',
    checkInSelfieUrl: selfieUrl,
    latitude: Number.isFinite(lat) ? lat : null,
    longitude: Number.isFinite(lon) ? lon : null,
    locationAddress,
    geofenceName: matchedZoneName,
  };

  const nextPunches = [...(record?.punches || []), punchEntry];
  const evaluated = evaluateAttendanceRules({
    punches: nextPunches,
    breaks: record?.breaks || [],
    shift: effectiveShift,
    settings,
    autoEvaluate: true,
  });

  const status = evaluated.status;
  const lateMinutes = evaluated.lateMinutes;

  if (!record) {
    record = await Attendance.create({
      workspaceId: workspace._id,
      employeeId: employee._id,
      date,
      status,
      checkIn: time,
      punches: [punchEntry],
      lateMinutes: evaluated.lateMinutes,
      fineMinutes: evaluated.fineMinutes,
      fineAmount: evaluated.fineAmount,
      fineReason: evaluated.fineReason,
      source: payload?.source === 'mobile' ? 'mobile' : 'web',
    });
  } else {
    record.punches.push(punchEntry);
    if (!record.checkIn) record.checkIn = time;
    await record.save();
  }

  if (status === 'late' && lateMinutes > 0) {
    triggerRuleEmail({
      workspaceId: workspace._id,
      employeeId: employee._id,
      date,
      ruleKey: 'lateArrivalAlert',
      context: {
        shiftName: effectiveShift?.name || 'Shift',
        punchTime: time,
        lateMinutes,
      },
    });
  }

  return record;
}

async function punchOut(user, payload) {
  const { employee, workspace, shift, settings } = await resolveEmployeeContext(
    user,
    payload?.workspaceId
  );
  const { date, time } = resolveUserDateTime(payload, workspace.timezone);
  const policy = resolveEmployeePolicy(employee, settings);

  const selfieUrl = String(payload?.selfieDataUrl || payload?.selfieUrl || '').trim();
  if (policy.requireSelfieOnCheckOut && !selfieUrl) {
    throw new ApiError(400, 'A selfie is required for check-out under your attendance template');
  }

  const record = await Attendance.findOne({
    workspaceId: workspace._id,
    employeeId: employee._id,
    date,
  });
  if (!record) throw new ApiError(400, 'No active punch-in found for today');

  const openPunch = [...record.punches].reverse().find((p) => p.checkIn && !p.checkOut);
  if (!openPunch) throw new ApiError(400, 'Already punched out');

  openPunch.checkOut = time;
  if (selfieUrl) openPunch.checkOutSelfieUrl = selfieUrl;
  const outLat = payload?.latitude !== undefined ? Number(payload.latitude) : null;
  const outLon = payload?.longitude !== undefined ? Number(payload.longitude) : null;
  if (Number.isFinite(outLat) && Number.isFinite(outLon)) {
    openPunch.outLatitude = outLat;
    openPunch.outLongitude = outLon;
    openPunch.outLocationAddress =
      String(payload?.locationAddress || '').trim() || (await reverseGeocodeQuiet(outLat, outLon));
  }
  record.checkOut = time;
  if (payload?.dailyWorkEntry !== undefined) {
    record.dailyWorkEntry = String(payload.dailyWorkEntry || '').trim();
  }

  // Close any open break
  const openBreak = [...record.breaks].reverse().find((b) => b.startTime && !b.endTime);
  if (openBreak) openBreak.endTime = time;

  const schedule = await resolveTodaySchedule(workspace, employee, date);
  const effectiveShift = schedule.shift || shift;

  const evaluated = evaluateAttendanceRules({
    punches: record.punches,
    breaks: record.breaks,
    checkIn: record.checkIn,
    checkOut: time,
    shift: effectiveShift,
    settings,
    autoEvaluate: true,
  });

  record.breakMinutes = evaluated.breakMinutes;
  record.excessBreakMinutes = evaluated.excessBreakMinutes;
  record.workMinutes = evaluated.workMinutes;
  record.lateMinutes = evaluated.lateMinutes;
  record.earlyOutMinutes = evaluated.earlyOutMinutes;
  record.overtimeMinutes = evaluated.overtimeMinutes;
  record.overtimeAmount = evaluated.overtimeAmount;
  record.fineMinutes = evaluated.fineMinutes;
  record.fineAmount = evaluated.fineAmount;
  record.fineReason = evaluated.fineReason;
  record.status = evaluated.status;

  await record.save();

  if (evaluated.earlyOutMinutes > 0) {
    triggerRuleEmail({
      workspaceId: workspace._id,
      employeeId: employee._id,
      date,
      ruleKey: 'earlyOutAlert',
      context: {
        shiftName: effectiveShift?.name || 'Shift',
        punchTime: time,
        earlyOutMinutes: evaluated.earlyOutMinutes,
      },
    });
  }

  if (record.overtimeMinutes > 0) {
    triggerRuleEmail({
      workspaceId: workspace._id,
      employeeId: employee._id,
      date,
      ruleKey: 'overtimeLoggedAlert',
      context: {
        overtimeMinutes: record.overtimeMinutes,
      },
    });
  }

  return record;
}

async function startBreak(user, payload) {
  const { employee, workspace, settings } = await resolveEmployeeContext(
    user,
    payload?.workspaceId
  );
  const { date, time } = resolveUserDateTime(payload, workspace.timezone);
  const policy = resolveEmployeePolicy(employee, settings);

  const selfieUrl = String(payload?.selfieDataUrl || payload?.selfieUrl || '').trim();
  if (policy.requireSelfieOnCheckIn && !selfieUrl) {
    throw new ApiError(400, 'A selfie is required to start break under your template');
  }

  const lat = payload?.latitude !== undefined ? Number(payload.latitude) : null;
  const lon = payload?.longitude !== undefined ? Number(payload.longitude) : null;
  if (policy.enforceGeofence && (!Number.isFinite(lat) || !Number.isFinite(lon))) {
    throw new ApiError(400, 'GPS coordinates are required to start break');
  }

  const record = await Attendance.findOne({
    workspaceId: workspace._id,
    employeeId: employee._id,
    date,
  });
  if (!record || !record.punches.some((p) => p.checkIn && !p.checkOut)) {
    throw new ApiError(400, 'Punch in before starting a break');
  }
  if (record.breaks.some((b) => b.startTime && !b.endTime)) {
    throw new ApiError(400, 'Break already in progress');
  }

  const breakAddress =
    String(payload?.locationAddress || '').trim() ||
    (Number.isFinite(lat) && Number.isFinite(lon) ? await reverseGeocodeQuiet(lat, lon) : '');

  record.breaks.push({
    startTime: time,
    type: payload?.type || 'lunch',
    note: payload?.note || '',
    startSelfieUrl: selfieUrl,
    latitude: Number.isFinite(lat) ? lat : null,
    longitude: Number.isFinite(lon) ? lon : null,
    locationAddress: breakAddress,
  });
  await record.save();
  return record;
}

async function endBreak(user, payload) {
  const { employee, workspace, settings } = await resolveEmployeeContext(
    user,
    payload?.workspaceId
  );
  const { date, time } = resolveUserDateTime(payload, workspace.timezone);
  const policy = resolveEmployeePolicy(employee, settings);

  const selfieUrl = String(payload?.selfieDataUrl || payload?.selfieUrl || '').trim();
  if (policy.requireSelfieOnCheckOut && !selfieUrl) {
    throw new ApiError(400, 'A selfie is required to end break under your template');
  }

  const record = await Attendance.findOne({
    workspaceId: workspace._id,
    employeeId: employee._id,
    date,
  });
  if (!record) throw new ApiError(400, 'No attendance record for today');

  const openBreak = [...record.breaks].reverse().find((b) => b.startTime && !b.endTime);
  if (!openBreak) throw new ApiError(400, 'No active break found');

  openBreak.endTime = time;
  if (selfieUrl) openBreak.endSelfieUrl = selfieUrl;
  const endLat = payload?.latitude !== undefined ? Number(payload.latitude) : null;
  const endLon = payload?.longitude !== undefined ? Number(payload.longitude) : null;
  if (Number.isFinite(endLat) && Number.isFinite(endLon)) {
    openBreak.endLatitude = endLat;
    openBreak.endLongitude = endLon;
    openBreak.endLocationAddress =
      String(payload?.locationAddress || '').trim() || (await reverseGeocodeQuiet(endLat, endLon));
  }
  let breakMinutes = 0;
  for (const b of record.breaks) {
    const s = toMinutes(b.startTime);
    const e = toMinutes(b.endTime);
    if (s !== null && e !== null && e >= s) breakMinutes += e - s;
  }
  const maxBreak = settings?.automationRules?.maxBreakMinutes ?? 60;
  const trackBreaks = settings?.automationRules?.trackBreaks === true;
  record.breakMinutes = breakMinutes;
  record.excessBreakMinutes = trackBreaks ? Math.max(0, breakMinutes - maxBreak) : 0;
  await record.save();

  if (trackBreaks && breakMinutes > maxBreak) {
    triggerRuleEmail({
      workspaceId: workspace._id,
      employeeId: employee._id,
      date,
      ruleKey: 'breakExceededAlert',
      context: { breakMinutes },
    });
  }

  return record;
}

async function getHistory(user, { workspaceId, month, year } = {}) {
  const { employee, workspace } = await resolveEmployeeContext(user, workspaceId);
  const now = new Date();
  const m = Number(month) || now.getMonth() + 1;
  const y = Number(year) || now.getFullYear();
  const prefix = `${y}-${String(m).padStart(2, '0')}`;

  const records = await Attendance.find({
    workspaceId: workspace._id,
    employeeId: employee._id,
    date: { $regex: `^${prefix}` },
  })
    .sort({ date: -1 })
    .lean();

  return {
    month: m,
    year: y,
    summary: {
      present: records.filter((r) => r.status === 'present').length,
      late: records.filter((r) => r.status === 'late').length,
      halfDay: records.filter((r) => r.status === 'half_day').length,
      absent: records.filter((r) => r.status === 'absent').length,
      onLeave: records.filter((r) => r.status === 'on_leave').length,
      workMinutes: records.reduce((s, r) => s + (r.workMinutes || 0), 0),
    },
    records,
  };
}

async function getLeaves(user, workspaceId) {
  const { employee, workspace } = await resolveEmployeeContext(user, workspaceId);
  const [leaveTypes, requests] = await Promise.all([
    LeaveType.find({ workspaceId: workspace._id, isActive: true }).lean(),
    LeaveRequest.find({ workspaceId: workspace._id, employeeId: employee._id })
      .populate('leaveTypeId', 'name code isPaid')
      .sort({ createdAt: -1 })
      .lean(),
  ]);

  const usedMap = new Map();
  for (const r of requests) {
    if (r.status === 'approved') {
      const tid = String(r.leaveTypeId?._id || r.leaveTypeId);
      usedMap.set(tid, (usedMap.get(tid) || 0) + (r.days || 0));
    }
  }

  return {
    balances: leaveTypes.map((lt) => {
      const used = usedMap.get(String(lt._id)) || 0;
      return {
        leaveTypeId: lt._id,
        name: lt.name,
        code: lt.code,
        isPaid: lt.isPaid,
        annualQuota: lt.annualQuota,
        used,
        remaining: Math.max(0, (lt.annualQuota || 0) - used),
      };
    }),
    requests,
  };
}

async function applyLeave(user, payload) {
  const { employee, workspace } = await resolveEmployeeContext(user, payload?.workspaceId);
  if (!payload?.leaveTypeId || !payload?.startDate || !payload?.endDate) {
    throw new ApiError(400, 'leaveTypeId, startDate, and endDate are required');
  }
  const start = new Date(payload.startDate);
  const end = new Date(payload.endDate);
  const days = Math.max(1, Math.round((end - start) / (1000 * 60 * 60 * 24)) + 1);

  return LeaveRequest.create({
    workspaceId: workspace._id,
    employeeId: employee._id,
    leaveTypeId: payload.leaveTypeId,
    startDate: payload.startDate,
    endDate: payload.endDate,
    days,
    reason: String(payload?.reason || '').trim(),
    status: 'pending',
  });
}

async function cancelMyLeave(user, requestId, payload = {}) {
  const { employee, workspace } = await resolveEmployeeContext(user, payload?.workspaceId);
  const reqDoc = await LeaveRequest.findOne({
    _id: requestId,
    workspaceId: workspace._id,
    employeeId: employee._id,
  });
  if (!reqDoc) throw new ApiError(404, 'Leave request not found');
  if (!['pending', 'approved'].includes(reqDoc.status)) {
    throw new ApiError(400, `Cannot cancel a ${reqDoc.status} leave request`);
  }

  reqDoc.status = 'cancelled';
  reqDoc.reviewedBy = {
    userId: String(user?._id || user?.id || ''),
    name: user?.name || employee.firstName || 'Employee',
    reviewedAt: new Date(),
    comment: String(payload?.comment || 'Cancelled by employee').trim(),
  };
  await reqDoc.save();

  // Revert any auto-created on_leave attendance records with no punches
  const dates = [];
  const cur = new Date(`${reqDoc.startDate}T00:00:00Z`);
  const end = new Date(`${reqDoc.endDate}T00:00:00Z`);
  while (cur <= end) {
    dates.push(cur.toISOString().slice(0, 10));
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  if (dates.length > 0) {
    await Attendance.deleteMany({
      workspaceId: workspace._id,
      employeeId: employee._id,
      date: { $in: dates },
      status: 'on_leave',
      punches: { $size: 0 },
    });
  }

  return reqDoc;
}

async function listRegularisations(user, workspaceId) {
  const { employee, workspace } = await resolveEmployeeContext(user, workspaceId);
  return RegularisationRequest.find({
    workspaceId: workspace._id,
    employeeId: employee._id,
  })
    .sort({ createdAt: -1 })
    .lean();
}

async function createRegularisation(user, payload) {
  const { employee, workspace } = await resolveEmployeeContext(user, payload?.workspaceId);
  if (!payload?.date) throw new ApiError(400, 'Date is required');
  return RegularisationRequest.create({
    workspaceId: workspace._id,
    employeeId: employee._id,
    date: payload.date,
    requestedCheckIn: payload.requestedCheckIn || null,
    requestedCheckOut: payload.requestedCheckOut || null,
    requestedStatus: payload.requestedStatus || 'present',
    reason: String(payload?.reason || '').trim(),
    status: 'pending',
  });
}

async function getMyRoster(user, { workspaceId, startDate, endDate, clientTimezone } = {}) {
  const { employee, workspace, shift: empShift } = await resolveEmployeeContext(user, workspaceId);
  const { date: todayStr } = resolveUserDateTime({ clientTimezone }, workspace.timezone);

  let start = startDate;
  if (!start || !/^\d{4}-\d{2}-\d{2}$/.test(start)) {
    const d = new Date(`${todayStr}T00:00:00Z`);
    const day = d.getUTCDay();
    const diff = d.getUTCDate() - day + (day === 0 ? -6 : 1);
    d.setUTCDate(diff);
    start = d.toISOString().slice(0, 10);
  }
  const startDt = new Date(`${start}T00:00:00Z`);
  let end = endDate;
  if (!end || !/^\d{4}-\d{2}-\d{2}$/.test(end)) {
    const endDt = new Date(startDt);
    endDt.setUTCDate(endDt.getUTCDate() + 6);
    end = endDt.toISOString().slice(0, 10);
  }

  const dates = [];
  const cur = new Date(startDt);
  const endDt = new Date(`${end}T00:00:00Z`);
  while (cur <= endDt && dates.length < 31) {
    dates.push(cur.toISOString().slice(0, 10));
    cur.setUTCDate(cur.getUTCDate() + 1);
  }

  const [rosters, holidays, defaultShift, settings, approvedLeaves] = await Promise.all([
    Roster.find({
      workspaceId: workspace._id,
      employeeId: employee._id,
      date: { $gte: start, $lte: end },
    })
      .populate('shiftId')
      .lean(),
    Holiday.find({
      workspaceId: workspace._id,
      date: { $gte: start, $lte: end },
    }).lean(),
    Shift.findOne({ workspaceId: workspace._id, isDefault: true }).lean(),
    AttendanceSettings.findOne({ workspaceId: workspace._id }).lean(),
    LeaveRequest.find({
      workspaceId: workspace._id,
      employeeId: employee._id,
      status: 'approved',
      startDate: { $lte: end },
      endDate: { $gte: start },
    })
      .populate('leaveTypeId', 'name code')
      .lean(),
  ]);

  const rosterMap = new Map(rosters.map((r) => [r.date, r]));
  const holidayMap = new Map(holidays.map((h) => [h.date, h]));
  const leaveMap = new Map();
  for (const lr of approvedLeaves) {
    const c = new Date(`${lr.startDate}T00:00:00Z`);
    const e = new Date(`${lr.endDate}T00:00:00Z`);
    while (c <= e) {
      const iso = c.toISOString().slice(0, 10);
      if (iso >= start && iso <= end) leaveMap.set(iso, lr);
      c.setUTCDate(c.getUTCDate() + 1);
    }
  }
  const fallbackShift = empShift || defaultShift || null;

  const days = dates.map((d) => {
    const r = rosterMap.get(d);
    const h = holidayMap.get(d) || null;
    const lv = leaveMap.get(d) || null;
    const shift = r?.shiftId || fallbackShift;
    let dayType = 'working';
    if (lv) dayType = 'on_leave';
    else if (h) dayType = 'holiday';
    else if (r?.dayType) dayType = r.dayType;
    else if (isWeeklyOffDate(d, { employee, settings, shift })) {
      dayType = 'week_off';
    }
    return {
      date: d,
      dayType,
      shift,
      holiday: h,
      leave: lv
        ? {
            name: lv.leaveTypeId?.name || 'Approved Leave',
            code: lv.leaveTypeId?.code || '',
          }
        : null,
      notes: r?.notes || '',
    };
  });

  return { startDate: start, endDate: end, days };
}

async function recordLiveLocationPing(user, payload) {
  const { employee, workspace } = await resolveEmployeeContext(user, payload?.workspaceId);
  if (!employee.liveTrackingEnabled) {
    return { tracked: false, reason: 'Live tracking is disabled for this employee' };
  }

  const lat = Number(payload?.latitude);
  const lon = Number(payload?.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    throw new ApiError(400, 'Valid latitude and longitude are required');
  }

  const { date } = resolveUserDateTime(payload, workspace.timezone);
  const attendance = await Attendance.findOne({
    workspaceId: workspace._id,
    employeeId: employee._id,
    date,
  }).lean();

  const punches = attendance?.punches || [];
  const breaks = attendance?.breaks || [];
  const isPunchedIn = punches.some((p) => p.checkIn && !p.checkOut);
  const isOnBreak = breaks.some((b) => b.startTime && !b.endTime);

  if (!isPunchedIn || isOnBreak) {
    return {
      tracked: false,
      reason: isOnBreak
        ? 'Tracking paused while employee is on break'
        : 'Tracking stopped while employee is punched out',
    };
  }

  const lastLog = await EmployeeLocationLog.findOne({
    workspaceId: workspace._id,
    employeeId: employee._id,
    date,
  })
    .sort({ recordedAt: -1 })
    .lean();

  let address = String(payload?.address || '').trim();
  const movedEnough =
    !lastLog ||
    haversineMeters(lastLog.latitude, lastLog.longitude, lat, lon) >= 50 ||
    !lastLog.address;

  if (!address) {
    address = movedEnough ? await reverseGeocodeQuiet(lat, lon) : lastLog?.address || '';
  }

  const log = await EmployeeLocationLog.create({
    workspaceId: workspace._id,
    employeeId: employee._id,
    date,
    latitude: lat,
    longitude: lon,
    accuracy: payload?.accuracy !== undefined ? Number(payload.accuracy) : null,
    speed: payload?.speed !== undefined ? Number(payload.speed) : null,
    address,
    source: payload?.source === 'mobile' ? 'mobile' : 'web',
    recordedAt: new Date(),
  });

  return { tracked: true, log };
}

const { getHrmsCache, withInvalidation } = require('../../utils/hrmsCache');

const invEmpAtt = (fn) => withInvalidation(fn, { prefixes: ['empatt:', 'att:', 'leave:'] });

module.exports = {
  getEligibility,
  getTodayStatus: (...args) => {
    const uid = String(args[0]?._id || args[0]?.id || args[0] || 'anon');
    return getHrmsCache().getOrSet(`empatt:today:${uid}`, () => getTodayStatus(...args), 30);
  },
  getMyRoster,
  punchIn: invEmpAtt(punchIn),
  punchOut: invEmpAtt(punchOut),
  startBreak: invEmpAtt(startBreak),
  endBreak: invEmpAtt(endBreak),
  getHistory: (...args) => {
    const cache = getHrmsCache();
    const uid = String(args[0]?._id || args[0]?.id || args[0] || 'anon');
    return cache.getOrSet(
      `empatt:hist:${uid}:${cache.hashQuery(args[1])}`,
      () => getHistory(...args),
      45
    );
  },
  getLeaves,
  applyLeave: invEmpAtt(applyLeave),
  cancelMyLeave: invEmpAtt(cancelMyLeave),
  listRegularisations,
  createRegularisation: invEmpAtt(createRegularisation),
  recordLiveLocationPing,
};
