const AttendanceSettings = require('../../models/AttendanceSettings.model');
const Shift = require('../../models/Shift.model');
const Holiday = require('../../models/Holiday.model');
const LeaveType = require('../../models/LeaveType.model');
const Employee = require('../../models/Employee.model');

async function getOrCreateSettings(workspaceId) {
  let doc = await AttendanceSettings.findOne({ workspaceId });
  if (!doc) {
    doc = await AttendanceSettings.create({ workspaceId });
  }
  return doc;
}

async function getAttendanceSettings(workspaceId) {
  const [settings, shiftsCount, holidaysCount, leaveTypesCount] = await Promise.all([
    getOrCreateSettings(workspaceId),
    Shift.countDocuments({ workspaceId, isActive: true }),
    Holiday.countDocuments({ workspaceId }),
    LeaveType.countDocuments({ workspaceId, isActive: true }),
  ]);

  return {
    settings: settings.toObject(),
    counts: {
      shiftsCount,
      holidaysCount,
      leaveTypesCount,
      attendanceTemplatesCount: settings.attendanceTemplates?.length || 0,
      holidayWeekOffRulesCount: settings.holidayWeekOffRules?.length || 0,
      weeklyOffTemplatesCount: settings.weeklyOffTemplates?.length || 0,
    },
  };
}

async function updateAttendanceSettings(workspaceId, payload) {
  const doc = await getOrCreateSettings(workspaceId);

  const arrayFields = [
    'attendanceTemplates',
    'holidayWeekOffRules',
    'weeklyOffTemplates',
    'geofences',
  ];
  for (const field of arrayFields) {
    if (Array.isArray(payload[field])) {
      doc[field] = payload[field];
    }
  }

  const objectFields = ['automationRules', 'geofence', 'fineRules', 'overtimeRules'];
  for (const field of objectFields) {
    if (payload[field] && typeof payload[field] === 'object') {
      const current = doc[field]?.toObject ? doc[field].toObject() : doc[field] || {};
      doc[field] = { ...current, ...payload[field] };
    }
  }

  if (payload.emailAutomationRules && typeof payload.emailAutomationRules === 'object') {
    const currentEmail = doc.emailAutomationRules?.toObject
      ? doc.emailAutomationRules.toObject()
      : doc.emailAutomationRules || {};
    const nextEmail = { ...currentEmail };
    const ruleKeys = [
      'lateArrivalAlert',
      'earlyOutAlert',
      'absentCutoffAlert',
      'breakExceededAlert',
      'overtimeLoggedAlert',
      'regularisationRequestAlert',
      'dailySummaryDigest',
    ];
    for (const [k, v] of Object.entries(payload.emailAutomationRules)) {
      if (ruleKeys.includes(k) && v && typeof v === 'object') {
        nextEmail[k] = { ...(currentEmail[k] || {}), ...v };
      } else {
        nextEmail[k] = v;
      }
    }
    doc.emailAutomationRules = nextEmail;
  }

  await doc.save();
  return getAttendanceSettings(workspaceId);
}

async function assignTemplateToEmployees(workspaceId, templateId, employeeIds = []) {
  const doc = await getOrCreateSettings(workspaceId);
  const exists = (doc.attendanceTemplates || []).some((t) => String(t._id) === String(templateId));
  if (!exists) {
    const err = new Error('Attendance template not found');
    err.statusCode = 404;
    throw err;
  }
  const ids = Array.isArray(employeeIds) ? employeeIds.filter(Boolean) : [];
  if (ids.length === 0) return { updatedCount: 0 };

  const res = await Employee.updateMany(
    { workspaceId, _id: { $in: ids } },
    { $set: { attendanceTemplateId: String(templateId) } }
  );
  return { updatedCount: res.modifiedCount ?? res.nModified ?? 0 };
}

module.exports = {
  getOrCreateSettings,
  getAttendanceSettings,
  updateAttendanceSettings,
  assignTemplateToEmployees,
};
