const asyncHandler = require('../../utils/asyncHandler');
const employeeService = require('./employee.service');

exports.listDepartments = asyncHandler(async (req, res) => {
  const data = await employeeService.listDepartments(req.workspaceId, req);
  res.json({ success: true, data });
});

exports.createDepartment = asyncHandler(async (req, res) => {
  const data = await employeeService.createDepartment(req.workspaceId, req.body);
  res.status(201).json({ success: true, data });
});

exports.updateDepartment = asyncHandler(async (req, res) => {
  const data = await employeeService.updateDepartment(
    req.workspaceId,
    req.params.departmentId,
    req.body
  );
  res.json({ success: true, data });
});

exports.deleteDepartment = asyncHandler(async (req, res) => {
  await employeeService.deleteDepartment(req.workspaceId, req.params.departmentId);
  res.json({ success: true, message: 'Department deleted' });
});

exports.listEmployees = asyncHandler(async (req, res) => {
  const data = await employeeService.listEmployees(req.workspaceId, req.query, req);
  res.json({ success: true, data });
});

exports.getEmployee = asyncHandler(async (req, res) => {
  const data = await employeeService.getEmployeeById(req.workspaceId, req.params.employeeId);
  res.json({ success: true, data });
});

exports.createEmployee = asyncHandler(async (req, res) => {
  const data = await employeeService.createEmployee(req.workspaceId, req.body);
  res.status(201).json({ success: true, data });
});

exports.importFromAuthUsers = asyncHandler(async (req, res) => {
  const data = await employeeService.importFromAuthUsers(req.workspaceId, req.body, req);
  res.status(201).json({ success: true, data });
});

exports.updateEmployee = asyncHandler(async (req, res) => {
  const data = await employeeService.updateEmployee(
    req.workspaceId,
    req.params.employeeId,
    req.body,
    req
  );
  res.json({ success: true, data });
});

exports.deleteEmployee = asyncHandler(async (req, res) => {
  await employeeService.deleteEmployee(req.workspaceId, req.params.employeeId);
  res.json({ success: true, message: 'Employee deleted' });
});

exports.shiftEmployeeWorkspace = asyncHandler(async (req, res) => {
  const data = await employeeService.shiftEmployeeWorkspace(
    req.workspaceId,
    req.params.employeeId,
    req.body,
    req.user
  );
  res.json({ success: true, data });
});

exports.listOtherWorkspaceUsers = asyncHandler(async (req, res) => {
  const data = await employeeService.listOtherWorkspaceUsers(req.workspaceId);
  res.json({ success: true, data });
});

exports.getEmployeeAttendance = asyncHandler(async (req, res) => {
  const data = await employeeService.getEmployeeAttendance(
    req.workspaceId,
    req.params.employeeId,
    req.query
  );
  res.json({ success: true, data });
});

exports.getEmployeeSalaryOverview = asyncHandler(async (req, res) => {
  const data = await employeeService.getEmployeeSalaryOverview(
    req.workspaceId,
    req.params.employeeId
  );
  res.json({ success: true, data });
});

exports.getEmployeeYtdStatement = asyncHandler(async (req, res) => {
  const data = await employeeService.getEmployeeYtdStatement(
    req.workspaceId,
    req.params.employeeId,
    req.query
  );
  res.json({ success: true, data });
});

exports.getEmployeeLeaves = asyncHandler(async (req, res) => {
  const data = await employeeService.getEmployeeLeaves(req.workspaceId, req.params.employeeId);
  res.json({ success: true, data });
});

exports.uploadEmployeeFile = asyncHandler(async (req, res) => {
  const data = await employeeService.uploadEmployeeFile(
    req.workspaceId,
    req.params.employeeId,
    req.file,
    req.body?.folder
  );
  res.status(201).json({ success: true, data });
});

exports.listEmployeeDocuments = asyncHandler(async (req, res) => {
  const data = await employeeService.listEmployeeDocuments(req.workspaceId, req.params.employeeId);
  res.json({ success: true, data });
});

exports.addEmployeeDocument = asyncHandler(async (req, res) => {
  const data = await employeeService.addEmployeeDocument(
    req.workspaceId,
    req.params.employeeId,
    req.body,
    req.user,
    req.file
  );
  res.status(201).json({ success: true, data });
});

exports.updateEmployeeDocument = asyncHandler(async (req, res) => {
  const data = await employeeService.updateEmployeeDocument(
    req.workspaceId,
    req.params.employeeId,
    req.params.docId,
    req.body,
    req.user
  );
  res.json({ success: true, data });
});

exports.deleteEmployeeDocument = asyncHandler(async (req, res) => {
  await employeeService.deleteEmployeeDocument(
    req.workspaceId,
    req.params.employeeId,
    req.params.docId,
    req.user
  );
  res.json({ success: true, message: 'Document deleted' });
});

exports.listEmployeeAssets = asyncHandler(async (req, res) => {
  const data = await employeeService.listEmployeeAssets(req.workspaceId, req.params.employeeId);
  res.json({ success: true, data });
});

exports.addEmployeeAsset = asyncHandler(async (req, res) => {
  const data = await employeeService.addEmployeeAsset(
    req.workspaceId,
    req.params.employeeId,
    req.body,
    req.user,
    req.files
  );
  res.status(201).json({ success: true, data });
});

exports.updateEmployeeAsset = asyncHandler(async (req, res) => {
  const data = await employeeService.updateEmployeeAsset(
    req.workspaceId,
    req.params.employeeId,
    req.params.assetId,
    req.body,
    req.user,
    req.files
  );
  res.json({ success: true, data });
});

exports.deleteEmployeeAsset = asyncHandler(async (req, res) => {
  await employeeService.deleteEmployeeAsset(
    req.workspaceId,
    req.params.employeeId,
    req.params.assetId,
    req.user
  );
  res.json({ success: true, message: 'Asset removed' });
});

exports.getEmployeeLiveLocation = asyncHandler(async (req, res) => {
  const data = await employeeService.getEmployeeLiveLocation(
    req.workspaceId,
    req.params.employeeId,
    { date: req.query.date }
  );
  res.json({ success: true, data });
});

exports.getEmployeeAuditLogs = asyncHandler(async (req, res) => {
  const data = await employeeService.getEmployeeAuditLogs(
    req.workspaceId,
    req.params.employeeId,
    req.query
  );
  res.json({ success: true, data });
});
