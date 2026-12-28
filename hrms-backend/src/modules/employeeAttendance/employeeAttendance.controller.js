const asyncHandler = require('../../utils/asyncHandler');
const service = require('./employeeAttendance.service');

exports.getEligibility = asyncHandler(async (req, res) => {
  const data = await service.getEligibility(req.user);
  res.json({ success: true, data });
});

exports.getTodayStatus = asyncHandler(async (req, res) => {
  const data = await service.getTodayStatus(req.user, req.query);
  res.json({ success: true, data });
});

exports.getMyRoster = asyncHandler(async (req, res) => {
  const data = await service.getMyRoster(req.user, req.query);
  res.json({ success: true, data });
});

exports.punchIn = asyncHandler(async (req, res) => {
  const data = await service.punchIn(req.user, req.body);
  res.status(201).json({ success: true, data });
});

exports.punchOut = asyncHandler(async (req, res) => {
  const data = await service.punchOut(req.user, req.body);
  res.json({ success: true, data });
});

exports.startBreak = asyncHandler(async (req, res) => {
  const data = await service.startBreak(req.user, req.body);
  res.json({ success: true, data });
});

exports.endBreak = asyncHandler(async (req, res) => {
  const data = await service.endBreak(req.user, req.body);
  res.json({ success: true, data });
});

exports.recordLiveLocationPing = asyncHandler(async (req, res) => {
  const data = await service.recordLiveLocationPing(req.user, req.body);
  res.json({ success: true, data });
});

exports.getHistory = asyncHandler(async (req, res) => {
  const data = await service.getHistory(req.user, req.query);
  res.json({ success: true, data });
});

exports.getLeaves = asyncHandler(async (req, res) => {
  const data = await service.getLeaves(req.user, req.query.workspaceId);
  res.json({ success: true, data });
});

exports.applyLeave = asyncHandler(async (req, res) => {
  const data = await service.applyLeave(req.user, req.body);
  res.status(201).json({ success: true, data });
});

exports.cancelLeave = asyncHandler(async (req, res) => {
  const data = await service.cancelMyLeave(req.user, req.params.requestId, req.body);
  res.json({ success: true, data });
});

exports.listRegularisations = asyncHandler(async (req, res) => {
  const data = await service.listRegularisations(req.user, req.query.workspaceId);
  res.json({ success: true, data });
});

exports.createRegularisation = asyncHandler(async (req, res) => {
  const data = await service.createRegularisation(req.user, req.body);
  res.status(201).json({ success: true, data });
});
