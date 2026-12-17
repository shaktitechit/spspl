const asyncHandler = require('../../utils/asyncHandler');
const workspaceService = require('./workspace.service');

exports.listWorkspaces = asyncHandler(async (req, res) => {
  const includeArchived = req.query.includeArchived === 'true';
  const data = await workspaceService.listWorkspaces(req.user, { includeArchived });
  res.json({ success: true, data });
});

exports.createWorkspace = asyncHandler(async (req, res) => {
  const data = await workspaceService.createWorkspace(req.body, req.user);
  res.status(201).json({ success: true, data });
});

exports.getWorkspace = asyncHandler(async (req, res) => {
  res.json({ success: true, data: req.workspace });
});

exports.updateWorkspace = asyncHandler(async (req, res) => {
  const data = await workspaceService.updateWorkspace(req.workspace, req.body);
  res.json({ success: true, data });
});

exports.getWorkspaceSummary = asyncHandler(async (req, res) => {
  const data = await workspaceService.getWorkspaceSummary(req.workspaceId);
  res.json({ success: true, data });
});

exports.listMembers = asyncHandler(async (req, res) => {
  const data = await workspaceService.listMembers(req.workspaceId);
  res.json({ success: true, data });
});

exports.upsertMember = asyncHandler(async (req, res) => {
  const data = await workspaceService.upsertMember(req.workspaceId, req.body);
  res.status(201).json({ success: true, data });
});

exports.removeMember = asyncHandler(async (req, res) => {
  await workspaceService.removeMember(req.workspaceId, req.params.memberId);
  res.json({ success: true, message: 'Member removed from workspace' });
});
