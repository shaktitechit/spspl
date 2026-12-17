const AttendanceSettings = require('../../models/AttendanceSettings.model');
const Shift = require('../../models/Shift.model');
const Holiday = require('../../models/Holiday.model');
const LeaveType = require('../../models/LeaveType.model');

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

  await doc.save();
  return getAttendanceSettings(workspaceId);
}

module.exports = {
  getOrCreateSettings,
  getAttendanceSettings,
  updateAttendanceSettings,
};
