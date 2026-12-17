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
  const data = await employeeService.listEmployees(req.workspaceId, req.query);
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
    req.body
  );
  res.json({ success: true, data });
});

exports.deleteEmployee = asyncHandler(async (req, res) => {
  await employeeService.deleteEmployee(req.workspaceId, req.params.employeeId);
  res.json({ success: true, message: 'Employee deleted' });
});
