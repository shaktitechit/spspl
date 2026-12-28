const Workspace = require('../models/Workspace.model');
const AttendanceSettings = require('../models/AttendanceSettings.model');
const Employee = require('../models/Employee.model');
const Attendance = require('../models/Attendance.model');
const Holiday = require('../models/Holiday.model');
const Roster = require('../models/Roster.model');
const Shift = require('../models/Shift.model');
const LeaveRequest = require('../models/LeaveRequest.model');
const EmailAutomationLog = require('../models/EmailAutomationLog.model');
const { triggerRuleEmail } = require('../modules/attendance/emailAutomation.service');
const { isWeeklyOffDate } = require('../utils/weeklyOff');
const { logger } = require('../utils/logger');

function getLocalDateTime(timeZone = 'Asia/Kolkata') {
  try {
    const now = new Date();
    const dateParts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(now);
    const timeParts = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(now);

    const get = (parts, type) => parts.find((p) => p.type === type)?.value || '00';
    const date = `${get(dateParts, 'year')}-${get(dateParts, 'month')}-${get(dateParts, 'day')}`;
    const time = `${get(timeParts, 'hour')}:${get(timeParts, 'minute')}`;
    return { date, time };
  } catch {
    const now = new Date();
    return {
      date: now.toISOString().slice(0, 10),
      time: now.toISOString().slice(11, 16),
    };
  }
}

async function runAttendanceAutomationCycle() {
  try {
    const workspaces = await Workspace.find({ status: 'active' }).lean();
    for (const ws of workspaces) {
      const settings = await AttendanceSettings.findOne({ workspaceId: ws._id }).lean();
      if (!settings) continue;

      const { date, time } = getLocalDateTime(ws.timezone || 'Asia/Kolkata');

      // 1. Auto-mark absent after cutoff
      const cutoffTime = settings.automationRules?.cutoffTime || '23:59';
      if (settings.automationRules?.autoMarkAbsentAfterCutoff && time >= cutoffTime) {
        const holiday = await Holiday.findOne({ workspaceId: ws._id, date }).lean();
        if (!holiday) {
          const [activeEmployees, existingRecords, rosters, approvedLeaves, defaultShift] =
            await Promise.all([
              Employee.find({ workspaceId: ws._id, status: 'active' })
                .populate('shiftId', 'weeklyOffDays')
                .lean(),
              Attendance.find({ workspaceId: ws._id, date }).select('employeeId').lean(),
              Roster.find({ workspaceId: ws._id, date }).populate('shiftId', 'weeklyOffDays').lean(),
              LeaveRequest.find({
                workspaceId: ws._id,
                status: 'approved',
                startDate: { $lte: date },
                endDate: { $gte: date },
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
            if (!roster && isWeeklyOffDate(date, { employee: emp, settings, shift: effectiveShift })) {
              continue;
            }

            await Attendance.create({
              workspaceId: ws._id,
              employeeId: emp._id,
              date,
              status: 'absent',
              source: 'auto_cutoff',
              remarks: 'Auto-marked absent after cutoff time',
            });
            triggerRuleEmail({
              workspaceId: ws._id,
              employeeId: emp._id,
              date,
              ruleKey: 'absentCutoffAlert',
              context: {},
            });
          }
        }
      }

      // 2. Daily summary digest
      const digestRule = settings.emailAutomationRules?.dailySummaryDigest;
      if (
        settings.emailAutomationRules?.enabled &&
        digestRule?.enabled &&
        time >= (digestRule.sendTime || '19:00')
      ) {
        const alreadySent = await EmailAutomationLog.exists({
          workspaceId: ws._id,
          date,
          ruleKey: 'dailySummaryDigest',
        });
        if (!alreadySent) {
          const [presentCount, lateCount, absentCount, overtimeCount] = await Promise.all([
            Attendance.countDocuments({ workspaceId: ws._id, date, status: 'present' }),
            Attendance.countDocuments({ workspaceId: ws._id, date, status: 'late' }),
            Attendance.countDocuments({ workspaceId: ws._id, date, status: 'absent' }),
            Attendance.countDocuments({
              workspaceId: ws._id,
              date,
              overtimeMinutes: { $gt: 0 },
            }),
          ]);
          triggerRuleEmail({
            workspaceId: ws._id,
            employeeId: null,
            date,
            ruleKey: 'dailySummaryDigest',
            context: { presentCount, lateCount, absentCount, overtimeCount },
          });
        }
      }
    }
  } catch (err) {
    logger.error('[AttendanceAutomationJob] Cycle error:', err);
  }
}

let intervalHandle = null;

function startAttendanceAutomationJob() {
  if (intervalHandle) return;
  // Run every 15 minutes
  intervalHandle = setInterval(runAttendanceAutomationCycle, 15 * 60 * 1000);
  logger.info('Attendance automation background job scheduled (15m interval)');
}

module.exports = { startAttendanceAutomationJob, runAttendanceAutomationCycle };
