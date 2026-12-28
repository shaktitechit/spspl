const express = require('express');
const controller = require('./employee.controller');
const { upload } = require('../../middlewares/upload.middleware');

const router = express.Router({ mergeParams: true });

// Departments within workspace
router.get('/departments', controller.listDepartments);
router.post('/departments', controller.createDepartment);
router.patch('/departments/:departmentId', controller.updateDepartment);
router.delete('/departments/:departmentId', controller.deleteDepartment);

// Employees within workspace
router.get('/', controller.listEmployees);
router.get('/other-workspace-users', controller.listOtherWorkspaceUsers);
router.post('/', controller.createEmployee);
router.post('/from-users', controller.importFromAuthUsers);
router.get('/:employeeId', controller.getEmployee);
router.patch('/:employeeId', controller.updateEmployee);
router.delete('/:employeeId', controller.deleteEmployee);
router.post('/:employeeId/shift-workspace', controller.shiftEmployeeWorkspace);

router.get('/:employeeId/attendance', controller.getEmployeeAttendance);
router.get('/:employeeId/salary-overview', controller.getEmployeeSalaryOverview);
router.get('/:employeeId/ytd-statement', controller.getEmployeeYtdStatement);
router.get('/:employeeId/leaves', controller.getEmployeeLeaves);

router.post('/:employeeId/upload', upload.single('file'), controller.uploadEmployeeFile);

router.get('/:employeeId/documents', controller.listEmployeeDocuments);
router.post('/:employeeId/documents', upload.single('file'), controller.addEmployeeDocument);
router.patch('/:employeeId/documents/:docId', controller.updateEmployeeDocument);
router.delete('/:employeeId/documents/:docId', controller.deleteEmployeeDocument);

router.get('/:employeeId/assets', controller.listEmployeeAssets);
router.post('/:employeeId/assets', upload.array('files', 5), controller.addEmployeeAsset);
router.patch('/:employeeId/assets/:assetId', upload.array('files', 5), controller.updateEmployeeAsset);
router.delete('/:employeeId/assets/:assetId', controller.deleteEmployeeAsset);

router.get('/:employeeId/live-location', controller.getEmployeeLiveLocation);
router.get('/:employeeId/audit-logs', controller.getEmployeeAuditLogs);

module.exports = router;
