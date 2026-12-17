const asyncHandler = require('../../utils/asyncHandler');
const leaveService = require('./leave.service');

exports.listLeaveTypes = asyncHandler(async (req, res) => {
  const data = await leaveService.listLeaveTypes(req.workspaceId);
  res.json({ success: true, data });
});

exports.createLeaveType = asyncHandler(async (req, res) => {
  const data = await leaveService.createLeaveType(req.workspaceId, req.body);
  res.status(201).json({ success: true, data });
});

exports.listLeaveRequests = asyncHandler(async (req, res) => {
  const data = await leaveService.listLeaveRequests(req.workspaceId, req.query);
  res.json({ success: true, data });
});

exports.createLeaveRequest = asyncHandler(async (req, res) => {
  const data = await leaveService.createLeaveRequest(req.workspaceId, req.body);
  res.status(201).json({ success: true, data });
});

exports.updateLeaveStatus = asyncHandler(async (req, res) => {
  const data = await leaveService.updateLeaveStatus(
    req.workspaceId,
    req.params.requestId,
    req.body,
    req.user
  );
  res.json({ success: true, data });
});
