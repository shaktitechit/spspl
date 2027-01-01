const Workspace = require('../models/Workspace.model');
const AttendanceSettings = require('../models/AttendanceSettings.model');
const Employee = require('../models/Employee.model');
const Attendance = require('../models/Attendance.model');
const Holiday = require('../models/Holiday.model');
const Roster = require('../models/Roster.model');
const Shift = require('../models/Shift.model');
const LeaveRequest = require('../models/LeaveRequest.model');
const EmailAutomationLog = require('../models/EmailAutomationLog.model');
const {
  buildAttendanceDigestTableHtml,
  triggerRuleEmail,
} = require('../modules/attendance/emailAutomation.service');
const { isWeeklyOffDate } = require('../utils/weeklyOff');
const { logger } = require('../utils/logger');

function getLocalDateTime(timeZone = 'Asia/Kolkata') {
  const tz = timeZone || 'Asia/Kolkata';
  try {
    const now = new Date();
    const dateParts = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(now);
    const timeParts = new Intl.DateTimeFormat('en-GB', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(now);

    const get = (parts, type) => parts.find((p) => p.type === type)?.value || '00';
    const date = `${get(dateParts, 'year')}-${get(dateParts, 'month')}-${get(dateParts, 'day')}`;
    const time = `${get(timeParts, 'hour')}:${get(timeParts, 'minute')}`;
    return { date, time };
  } catch {
    return getLocalDateTime('Asia/Kolkata');
  }
}

function toMinutes(hhmm) {
  const [h, m] = String(hhmm || '').split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}

function isAtSendTime(currentHHmm, targetHHmm) {
  const cur = toMinutes(currentHHmm);
  const tgt = toMinutes(targetHHmm);
  if (cur === null || tgt === null) return false;
  const diff = cur - tgt;
  return diff >= 0 && diff <= 2;
}

function getPreviousIsoDate(isoDate) {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

async function processCutoffForDate({ ws, settings, targetDate, currentTime, isPastDate }) {
  const holiday = await Holiday.findOne({ workspaceId: ws._id, date: targetDate }).lean();
  if (holiday) return;

  const globalCutoffTime = settings.automationRules?.cutoffTime || '23:59';

  const [activeEmployees, existingRecords, rosters, approvedLeaves, defaultShift] =
    await Promise.all([
      Employee.find({ workspaceId: ws._id, status: 'active' })
        .populate('shiftId', 'weeklyOffDays ruleOverrides')
        .lean(),
      Attendance.find({ workspaceId: ws._id, date: targetDate }).select('employeeId').lean(),
      Roster.find({ workspaceId: ws._id, date: targetDate })
        .populate('shiftId', 'weeklyOffDays ruleOverrides')
        .lean(),
      LeaveRequest.find({
        workspaceId: ws._id,
        status: 'approved',
        startDate: { $lte: targetDate },
        endDate: { $gte: targetDate },
      })
        .select('employeeId')
        .lean(),
      Shift.findOne({ workspaceId: ws._id, isDefault: true }).lean(),
    ]);

  const punchedIds = new Set(existingRecords.map((r) => String(r.employeeId)));
  const rosterMap = new Map(rosters.map((r) => [String(r.employeeId), r]));
  const leaveIds = new Set(approvedLeaves.map((l) => String(l.employeeId)));

  for (const emp of activeEmployees) {
    const empId = String(emp._id);
    if (punchedIds.has(empId) || leaveIds.has(empId)) continue;

    const roster = rosterMap.get(empId);
    if (roster?.dayType === 'holiday' || roster?.dayType === 'week_off') continue;

    const effectiveShift = roster?.shiftId || emp.shiftId || defaultShift || null;
    const effectiveCutoff = effectiveShift?.ruleOverrides?.cutoffTime || globalCutoffTime;
    if (!isPastDate && currentTime < effectiveCutoff) continue;

    if (!roster && isWeeklyOffDate(targetDate, { employee: emp, settings, shift: effectiveShift })) {
      continue;
    }

    try {
      await Attendance.create({
        workspaceId: ws._id,
        employeeId: emp._id,
        date: targetDate,
        status: 'absent',
        source: 'auto_cutoff',
        remarks: 'Auto-marked absent after cutoff time',
      });
      triggerRuleEmail({
        workspaceId: ws._id,
        employeeId: emp._id,
        date: targetDate,
        ruleKey: 'absentCutoffAlert',
        context: {},
      });
    } catch (err) {
      if (err?.code !== 11000) throw err;
    }
  }
}

async function buildDigestSnapshot(ws, settings, date) {
  const [employees, attendances, rosters, leaves, holiday, defaultShift] = await Promise.all([
    Employee.find({ workspaceId: ws._id, status: 'active' })
      .populate('shiftId', 'weeklyOffDays')
      .sort({ employeeCode: 1, firstName: 1 })
      .lean(),
    Attendance.find({ workspaceId: ws._id, date }).lean(),
    Roster.find({ workspaceId: ws._id, date }).populate('shiftId', 'weeklyOffDays').lean(),
    LeaveRequest.find({
      workspaceId: ws._id,
      status: 'approved',
      startDate: { $lte: date },
      endDate: { $gte: date },
    })
      .select('employeeId reason')
      .lean(),
    Holiday.findOne({ workspaceId: ws._id, date }).select('name').lean(),
    Shift.findOne({ workspaceId: ws._id, isDefault: true }).lean(),
  ]);

  const attMap = new Map(attendances.map((a) => [String(a.employeeId), a]));
  const rosterMap = new Map(rosters.map((r) => [String(r.employeeId), r]));
  const leaveMap = new Map(leaves.map((l) => [String(l.employeeId), l]));

  let presentCount = 0;
  let lateCount = 0;
  let absentCount = 0;
  let overtimeCount = 0;

  const rows = employees.map((emp) => {
    const empId = String(emp._id);
    const name = [emp.firstName, emp.lastName].filter(Boolean).join(' ').trim() || 'Employee';
    const att = attMap.get(empId);
    const roster = rosterMap.get(empId);
    const leave = leaveMap.get(empId);
    const effectiveShift = roster?.shiftId || emp.shiftId || defaultShift || null;

    if (att) {
      if (att.status === 'present') presentCount += 1;
      else if (att.status === 'late') lateCount += 1;
      else if (att.status === 'absent') absentCount += 1;
      if (Number(att.overtimeMinutes || 0) > 0) overtimeCount += 1;

      const statusLabel = att.status
        .replace(/_/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase());
      const remark = att.remarks || att.fineReason || (att.lateMinutes > 0 ? `${att.lateMinutes}m late` : '');
      return {
        name,
        code: emp.employeeCode,
        checkIn: att.checkIn || '—',
        checkOut: att.checkOut || '—',
        status: statusLabel,
        remark: remark || '—',
      };
    }

    if (holiday || roster?.dayType === 'holiday') {
      return {
        name,
        code: emp.employeeCode,
        checkIn: '—',
        checkOut: '—',
        status: 'Holiday',
        remark: holiday?.name || 'Holiday',
      };
    }

    if (leave) {
      return {
        name,
        code: emp.employeeCode,
        checkIn: '—',
        checkOut: '—',
        status: 'On Leave',
        remark: leave.reason || 'Approved leave',
      };
    }

    if (
      roster?.dayType === 'week_off' ||
      (!roster && isWeeklyOffDate(date, { employee: emp, settings, shift: effectiveShift }))
    ) {
      return {
        name,
        code: emp.employeeCode,
        checkIn: '—',
        checkOut: '—',
        status: 'Week Off',
        remark: 'Weekly off',
      };
    }

    return {
      name,
      code: emp.employeeCode,
      checkIn: '—',
      checkOut: '—',
      status: 'Not Punched',
      remark: 'No punch recorded',
    };
  });

  return {
    presentCount,
    lateCount,
    absentCount,
    overtimeCount,
    tableHtml: buildAttendanceDigestTableHtml(rows),
  };
}

async function runAttendanceAutomationCycle() {
  try {
    const workspaces = await Workspace.find({ status: 'active' }).lean();
    for (const ws of workspaces) {
      try {
        const settings = await AttendanceSettings.findOne({ workspaceId: ws._id }).lean();
        if (!settings) continue;

        const { date, time } = getLocalDateTime(ws.timezone || 'Asia/Kolkata');

      // 1. Auto-mark absent after cutoff (check yesterday for missed cutoffs like 23:59, and today)
      if (settings.automationRules?.autoMarkAbsentAfterCutoff) {
        const yesterday = getPreviousIsoDate(date);
        await processCutoffForDate({
          ws,
          settings,
          targetDate: yesterday,
          currentTime: time,
          isPastDate: true,
        });
        await processCutoffForDate({
          ws,
          settings,
          targetDate: date,
          currentTime: time,
          isPastDate: false,
        });
      }

      // 2. Morning (10:30), Evening (19:30), and legacy Daily Summary Digests
      if (settings.emailAutomationRules?.enabled) {
        const digestJobs = [
          {
            ruleKey: 'morningSummaryDigest',
            rule: settings.emailAutomationRules.morningSummaryDigest,
            defaultTime: '10:30',
          },
          {
            ruleKey: 'eveningSummaryDigest',
            rule: settings.emailAutomationRules.eveningSummaryDigest,
            defaultTime: '19:30',
          },
          {
            ruleKey: 'dailySummaryDigest',
            rule: settings.emailAutomationRules.dailySummaryDigest,
            defaultTime: '19:00',
          },
        ];

        let snapshot = null;
        for (const job of digestJobs) {
          if (!job.rule?.enabled) continue;
          const targetTime = job.rule.sendTime || job.defaultTime;
          if (!isAtSendTime(time, targetTime)) continue;

          const alreadySent = await EmailAutomationLog.exists({
            workspaceId: ws._id,
            date,
            ruleKey: job.ruleKey,
          });
          if (alreadySent) continue;

          if (!snapshot) {
            snapshot = await buildDigestSnapshot(ws, settings, date);
          }

          await triggerRuleEmail({
            workspaceId: ws._id,
            employeeId: null,
            date,
            ruleKey: job.ruleKey,
            context: snapshot,
          });
        }
      }
      } catch (wsErr) {
        logger.error(`[AttendanceAutomationJob] Workspace ${ws._id} (${ws.name}) error:`, wsErr);
      }
    }
  } catch (err) {
    logger.error('[AttendanceAutomationJob] Cycle error:', err);
  }
}

let intervalHandle = null;
let isCycleRunning = false;

async function safeRunCycle() {
  if (isCycleRunning) return;
  isCycleRunning = true;
  try {
    await runAttendanceAutomationCycle();
  } finally {
    isCycleRunning = false;
  }
}

function startAttendanceAutomationJob() {
  if (intervalHandle) return;
  void safeRunCycle();
  intervalHandle = setInterval(safeRunCycle, 60 * 1000);
  logger.info('Attendance automation background job scheduled (1m interval)');
}

module.exports = { startAttendanceAutomationJob, runAttendanceAutomationCycle };
