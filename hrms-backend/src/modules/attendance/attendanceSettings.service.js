const AttendanceSettings = require('../../models/AttendanceSettings.model');
const Shift = require('../../models/Shift.model');
const Holiday = require('../../models/Holiday.model');
const LeaveType = require('../../models/LeaveType.model');
const Employee = require('../../models/Employee.model');
const EmployeeAuditLog = require('../../models/EmployeeAuditLog.model');
const { ApiError } = require('../../utils/ApiError');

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
      'morningSummaryDigest',
      'eveningSummaryDigest',
      'dailySummaryDigest',
    ];
    for (const [k, v] of Object.entries(payload.emailAutomationRules)) {
      if (ruleKeys.includes(k) && v && typeof v === 'object') {
        nextEmail[k] = { ...(currentEmail[k] || {}), ...v };
      } else if (k === 'ccEmails') {
        const rawList = Array.isArray(v)
          ? v
          : typeof v === 'string'
          ? v.split(/[\s,;]+/)
          : [];
        nextEmail.ccEmails = Array.from(
          new Set(
            rawList
              .map((item) => String(item || '').trim().toLowerCase())
              .filter((item) => item.includes('@'))
          )
        );
      } else {
        nextEmail[k] = v;
      }
    }
    doc.emailAutomationRules = nextEmail;
  }

  await doc.save();

  if (Array.isArray(payload.attendanceTemplates)) {
    const validTemplateIds = (doc.attendanceTemplates || []).map((t) => String(t._id));
    await Employee.updateMany(
      {
        workspaceId,
        attendanceTemplateId: { $ne: null, $nin: validTemplateIds },
      },
      { $set: { attendanceTemplateId: null } }
    );
  }

  return getAttendanceSettings(workspaceId);
}

async function assignTemplateToEmployees(workspaceId, templateId, employeeIds = []) {
  const doc = await getOrCreateSettings(workspaceId);
  const templates = doc.attendanceTemplates || [];
  const targetTemplate = templates.find((t) => String(t._id) === String(templateId));
  if (!targetTemplate) {
    throw new ApiError(404, 'Attendance template not found');
  }
  const ids = Array.isArray(employeeIds) ? employeeIds.filter(Boolean).map(String) : [];
  if (ids.length === 0) return { updatedCount: 0 };

  const templateMap = new Map(templates.map((t) => [String(t._id), t.name]));
  const targetEmployees = await Employee.find({ workspaceId, _id: { $in: ids } })
    .select('firstName lastName employeeCode attendanceTemplateId')
    .lean();

  const conflicts = targetEmployees.filter(
    (e) =>
      e.attendanceTemplateId &&
      String(e.attendanceTemplateId) !== String(templateId) &&
      templateMap.has(String(e.attendanceTemplateId))
  );

  if (conflicts.length > 0) {
    const preview = conflicts
      .slice(0, 3)
      .map(
        (c) =>
          `${c.firstName} ${c.lastName || ''}`.trim() +
          ` (${templateMap.get(String(c.attendanceTemplateId))})`
      )
      .join(', ');
    const more = conflicts.length > 3 ? ` and ${conflicts.length - 3} more` : '';
    throw new ApiError(
      409,
      `${preview}${more} already assigned to another template. Use Shift Template to move them.`
    );
  }

  const res = await Employee.updateMany(
    { workspaceId, _id: { $in: ids } },
    { $set: { attendanceTemplateId: String(templateId) } }
  );
  return { updatedCount: res.modifiedCount ?? res.nModified ?? 0 };
}

async function shiftAttendanceTemplate(workspaceId, payload = {}, user) {
  const targetTemplateId = String(payload?.targetTemplateId || '').trim();
  if (!targetTemplateId) {
    throw new ApiError(400, 'targetTemplateId is required');
  }

  const rawIds = Array.isArray(payload?.employeeIds)
    ? payload.employeeIds
    : payload?.employeeId
      ? [payload.employeeId]
      : [];
  const ids = [...new Set(rawIds.map((id) => String(id).trim()).filter(Boolean))];
  if (ids.length === 0) {
    throw new ApiError(400, 'Select at least one employee to shift');
  }

  const doc = await getOrCreateSettings(workspaceId);
  const templates = doc.attendanceTemplates || [];
  const targetTemplate = templates.find((t) => String(t._id) === targetTemplateId);
  if (!targetTemplate) {
    throw new ApiError(404, 'Target attendance template not found');
  }

  const templateMap = new Map(templates.map((t) => [String(t._id), t.name]));
  const employees = await Employee.find({ workspaceId, _id: { $in: ids } })
    .select('firstName lastName employeeCode attendanceTemplateId')
    .lean();
  if (employees.length === 0) {
    throw new ApiError(404, 'No matching employees found');
  }

  const toShift = employees.filter(
    (e) => String(e.attendanceTemplateId || '') !== targetTemplateId
  );
  if (toShift.length === 0) {
    throw new ApiError(400, `Selected employee(s) are already assigned to "${targetTemplate.name}"`);
  }

  await Employee.updateMany(
    { workspaceId, _id: { $in: toShift.map((e) => e._id) } },
    { $set: { attendanceTemplateId: targetTemplateId } }
  );

  const reason = String(payload?.reason || '').trim();
  const auditDocs = toShift.map((e) => {
    const prevName =
      (e.attendanceTemplateId && templateMap.get(String(e.attendanceTemplateId))) || 'Unassigned';
    return {
      workspaceId,
      employeeId: e._id,
      action: 'attendance_template_shifted',
      category: 'attendance',
      summary: `Shifted attendance template from "${prevName}" to "${targetTemplate.name}"${
        reason ? ` (${reason})` : ''
      }`,
      actorUserId: String(user?._id || user?.id || ''),
      actorName: user?.name || 'Admin',
      metadata: {
        fromTemplateId: e.attendanceTemplateId || null,
        fromTemplateName: prevName,
        toTemplateId: targetTemplateId,
        toTemplateName: targetTemplate.name,
        reason,
      },
    };
  });
  await EmployeeAuditLog.insertMany(auditDocs).catch(() => {});

  return {
    updatedCount: toShift.length,
    targetTemplate: { _id: String(targetTemplate._id), name: targetTemplate.name },
  };
}

async function unassignTemplateFromEmployees(workspaceId, templateId, employeeIds = []) {
  const ids = Array.isArray(employeeIds) ? employeeIds.filter(Boolean).map(String) : [];
  if (ids.length === 0) return { updatedCount: 0 };

  const res = await Employee.updateMany(
    { workspaceId, _id: { $in: ids }, attendanceTemplateId: String(templateId) },
    { $set: { attendanceTemplateId: null } }
  );
  return { updatedCount: res.modifiedCount ?? res.nModified ?? 0 };
}

const { getHrmsCache, withInvalidation } = require('../../utils/hrmsCache');

const invAttSettings = (fn) =>
  withInvalidation(fn, { prefixes: ['attsettings:', 'emp:', 'att:', 'empatt:'] });

module.exports = {
  getOrCreateSettings,
  getAttendanceSettings: (...args) => {
    const wsId = String(args[0] || 'default');
    return getHrmsCache().getOrSet(
      `attsettings:${wsId}`,
      () => getAttendanceSettings(...args),
      300
    );
  },
  updateAttendanceSettings: invAttSettings(updateAttendanceSettings),
  assignTemplateToEmployees: invAttSettings(assignTemplateToEmployees),
  shiftAttendanceTemplate: invAttSettings(shiftAttendanceTemplate),
  unassignTemplateFromEmployees: invAttSettings(unassignTemplateFromEmployees),
};
