const asyncHandler = require('../../utils/asyncHandler');
const attendanceService = require('./attendance.service');
const attendanceSettingsService = require('./attendanceSettings.service');

exports.getAttendanceSettings = asyncHandler(async (req, res) => {
  const data = await attendanceSettingsService.getAttendanceSettings(req.workspaceId);
  res.json({ success: true, data });
});

exports.updateAttendanceSettings = asyncHandler(async (req, res) => {
  const data = await attendanceSettingsService.updateAttendanceSettings(req.workspaceId, req.body);
  res.json({ success: true, data });
});

exports.listShifts = asyncHandler(async (req, res) => {
  const data = await attendanceService.listShifts(req.workspaceId);
  res.json({ success: true, data });
});

exports.createShift = asyncHandler(async (req, res) => {
  const data = await attendanceService.createShift(req.workspaceId, req.body);
  res.status(201).json({ success: true, data });
});

exports.updateShift = asyncHandler(async (req, res) => {
  const data = await attendanceService.updateShift(req.workspaceId, req.params.shiftId, req.body);
  res.json({ success: true, data });
});

exports.deleteShift = asyncHandler(async (req, res) => {
  await attendanceService.deleteShift(req.workspaceId, req.params.shiftId);
  res.json({ success: true, message: 'Shift deleted' });
});

exports.listHolidays = asyncHandler(async (req, res) => {
  const data = await attendanceService.listHolidays(req.workspaceId, req.query.year);
  res.json({ success: true, data });
});

exports.createHoliday = asyncHandler(async (req, res) => {
  const data = await attendanceService.createHoliday(req.workspaceId, req.body);
  res.status(201).json({ success: true, data });
});

exports.updateHoliday = asyncHandler(async (req, res) => {
  const data = await attendanceService.updateHoliday(req.workspaceId, req.params.holidayId, req.body);
  res.json({ success: true, data });
});

exports.bulkCreateHolidays = asyncHandler(async (req, res) => {
  const data = await attendanceService.bulkCreateHolidays(req.workspaceId, req.body);
  res.status(201).json({ success: true, data });
});

exports.deleteHoliday = asyncHandler(async (req, res) => {
  await attendanceService.deleteHoliday(req.workspaceId, req.params.holidayId);
  res.json({ success: true, message: 'Holiday deleted' });
});

// Roster Management
exports.getRosterGrid = asyncHandler(async (req, res) => {
  const data = await attendanceService.getRosterGrid(req.workspaceId, {
    startDate: req.query.startDate,
    endDate: req.query.endDate,
    department: req.query.department,
  });
  res.json({ success: true, data });
});

exports.assignRosterCell = asyncHandler(async (req, res) => {
  const data = await attendanceService.assignRosterCell(req.workspaceId, req.body, req.user);
  res.json({ success: true, data });
});

exports.bulkAssignRoster = asyncHandler(async (req, res) => {
  const data = await attendanceService.bulkAssignRoster(req.workspaceId, req.body, req.user);
  res.json({ success: true, data });
});

exports.copyRosterWeek = asyncHandler(async (req, res) => {
  const data = await attendanceService.copyRosterWeek(req.workspaceId, req.body, req.user);
  res.json({ success: true, data });
});

exports.assignTemplateToEmployees = asyncHandler(async (req, res) => {
  const attendanceSettingsService = require('./attendanceSettings.service');
  const data = await attendanceSettingsService.assignTemplateToEmployees(
    req.workspaceId,
    req.params.templateId,
    req.body?.employeeIds
  );
  res.json({ success: true, data });
});

exports.shiftAttendanceTemplate = asyncHandler(async (req, res) => {
  const attendanceSettingsService = require('./attendanceSettings.service');
  const data = await attendanceSettingsService.shiftAttendanceTemplate(
    req.workspaceId,
    req.body,
    req.user
  );
  res.json({ success: true, data });
});

exports.unassignTemplateFromEmployees = asyncHandler(async (req, res) => {
  const attendanceSettingsService = require('./attendanceSettings.service');
  const data = await attendanceSettingsService.unassignTemplateFromEmployees(
    req.workspaceId,
    req.params.templateId,
    req.body?.employeeIds
  );
  res.json({ success: true, data });
});

exports.getDailyAttendance = asyncHandler(async (req, res) => {
  const data = await attendanceService.getDailyAttendance(req.workspaceId, req.query.date, {
    department: req.query.department,
  });
  res.json({ success: true, data });
});

exports.markAttendance = asyncHandler(async (req, res) => {
  const data = await attendanceService.markAttendance(req.workspaceId, req.body, req.user);
  res.json({ success: true, data });
});

exports.bulkMarkAttendance = asyncHandler(async (req, res) => {
  const data = await attendanceService.bulkMarkAttendance(req.workspaceId, req.body, req.user);
  res.json({ success: true, data });
});

exports.bulkUploadAttendance = asyncHandler(async (req, res) => {
  const data = await attendanceService.bulkUploadAttendance(req.workspaceId, req.body, req.user);
  res.json({ success: true, data });
});

exports.getMonthlySummary = asyncHandler(async (req, res) => {
  const data = await attendanceService.getMonthlySummary(
    req.workspaceId,
    req.query.month,
    req.query.year
  );
  res.json({ success: true, data });
});

exports.getPendingApprovals = asyncHandler(async (req, res) => {
  const data = await attendanceService.getPendingApprovals(req.workspaceId);
  res.json({ success: true, data });
});

exports.updateAttendanceApproval = asyncHandler(async (req, res) => {
  const data = await attendanceService.updateAttendanceApproval(
    req.workspaceId,
    req.params.attendanceId,
    req.body?.approvalStatus,
    req.user
  );
  res.json({ success: true, data });
});

exports.listRegularisationRequests = asyncHandler(async (req, res) => {
  const data = await attendanceService.listRegularisationRequests(req.workspaceId, req.query);
  res.json({ success: true, data });
});

exports.createRegularisationRequest = asyncHandler(async (req, res) => {
  const data = await attendanceService.createRegularisationRequest(req.workspaceId, req.body);
  res.status(201).json({ success: true, data });
});

exports.updateRegularisationStatus = asyncHandler(async (req, res) => {
  const data = await attendanceService.updateRegularisationStatus(
    req.workspaceId,
    req.params.requestId,
    req.body,
    req.user
  );
  res.json({ success: true, data });
});

exports.exportDailyCsv = asyncHandler(async (req, res) => {
  const { filename, csv } = await attendanceService.exportDailyCsv(
    req.workspaceId,
    req.query.date,
    { department: req.query.department }
  );
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(csv);
});

exports.testEmailAutomation = asyncHandler(async (req, res) => {
  const emailAutomationService = require('./emailAutomation.service');
  const data = await emailAutomationService.sendTestEmail(req.workspaceId, req.body);
  res.json({ success: true, data });
});

exports.getEmailAutomationLogs = asyncHandler(async (req, res) => {
  const emailAutomationService = require('./emailAutomation.service');
  const data = await emailAutomationService.getEmailLogs(req.workspaceId, {
    page: req.query.page,
    limit: req.query.limit,
    ruleKey: req.query.ruleKey,
    status: req.query.status,
  });
  res.json({ success: true, data });
});
