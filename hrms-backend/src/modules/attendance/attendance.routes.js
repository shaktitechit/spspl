const express = require('express');
const controller = require('./attendance.controller');

const router = express.Router({ mergeParams: true });

// Shifts
router.get('/shifts', controller.listShifts);
router.post('/shifts', controller.createShift);
router.patch('/shifts/:shiftId', controller.updateShift);
router.delete('/shifts/:shiftId', controller.deleteShift);

// Holidays
router.get('/holidays', controller.listHolidays);
router.post('/holidays', controller.createHoliday);
router.post('/holidays/bulk', controller.bulkCreateHolidays);
router.patch('/holidays/:holidayId', controller.updateHoliday);
router.delete('/holidays/:holidayId', controller.deleteHoliday);

// Roster Management
router.get('/roster', controller.getRosterGrid);
router.post('/roster/assign', controller.assignRosterCell);
router.post('/roster/bulk-assign', controller.bulkAssignRoster);
router.post('/roster/copy-week', controller.copyRosterWeek);

// Attendance Settings
router.get('/settings', controller.getAttendanceSettings);
router.patch('/settings', controller.updateAttendanceSettings);
router.post('/templates/:templateId/assign', controller.assignTemplateToEmployees);
router.post('/templates/:templateId/unassign', controller.unassignTemplateFromEmployees);
router.post('/templates/shift', controller.shiftAttendanceTemplate);
router.post('/automation-rules/test-email', controller.testEmailAutomation);
router.get('/automation-rules/email-logs', controller.getEmailAutomationLogs);

// Attendance logs, approvals & summaries
router.get('/daily', controller.getDailyAttendance);
router.get('/daily/export', controller.exportDailyCsv);
router.post('/mark', controller.markAttendance);
router.post('/bulk-mark', controller.bulkMarkAttendance);
router.post('/bulk-upload', controller.bulkUploadAttendance);
router.get('/monthly-summary', controller.getMonthlySummary);

// Approvals & Regularisation
router.get('/pending-approvals', controller.getPendingApprovals);
router.patch('/:attendanceId/approval', controller.updateAttendanceApproval);
router.get('/regularisation', controller.listRegularisationRequests);
router.post('/regularisation', controller.createRegularisationRequest);
router.patch('/regularisation/:requestId/status', controller.updateRegularisationStatus);

module.exports = router;
