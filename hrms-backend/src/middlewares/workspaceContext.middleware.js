/**
 * @fileoverview Middleware to resolve and authorize workspace-scoped requests.
 * @module middlewares/workspaceContext.middleware
 */
const mongoose = require('mongoose');
const Workspace = require('../models/Workspace.model');
const WorkspaceMember = require('../models/WorkspaceMember.model');
const { ApiError } = require('../utils/ApiError');
const { isHrmsAdmin } = require('../modules/auth/auth.constants');

async function resolveWorkspaceContext(req, res, next) {
  try {
    const rawId = req.params.workspaceId || req.headers['x-workspace-id'];
    if (!rawId || !mongoose.Types.ObjectId.isValid(String(rawId))) {
      return next(new ApiError(400, 'Valid workspaceId is required'));
    }

    const workspace = await Workspace.findById(rawId);
    if (!workspace) {
      return next(new ApiError(404, 'Workspace not found'));
    }

    if (workspace.status === 'archived' && req.method !== 'GET' && !req.baseUrl?.includes('/workspaces')) {
      return next(new ApiError(400, 'Workspace is archived and read-only'));
    }

    const userId = String(req.user?._id || req.user?.id || '');
    const member = userId
      ? await WorkspaceMember.findOne({ workspaceId: workspace._id, userId, isActive: true })
      : null;

    if (!member && !isHrmsAdmin(req.user)) {
      return next(new ApiError(403, 'You do not have access to this workspace'));
    }

    req.workspace = workspace;
    req.workspaceId = workspace._id;
    req.workspaceRole = member?.role || (isHrmsAdmin(req.user) ? 'admin' : null);
    return next();
  } catch (err) {
    return next(err);
  }
}

module.exports = { resolveWorkspaceContext };
