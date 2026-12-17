const express = require('express');
const controller = require('./workspace.controller');
const { resolveWorkspaceContext } = require('../../middlewares/workspaceContext.middleware');

const router = express.Router();

router.get('/', controller.listWorkspaces);
router.post('/', controller.createWorkspace);

router.get('/:workspaceId', resolveWorkspaceContext, controller.getWorkspace);
router.patch('/:workspaceId', resolveWorkspaceContext, controller.updateWorkspace);
router.get('/:workspaceId/summary', resolveWorkspaceContext, controller.getWorkspaceSummary);

router.get('/:workspaceId/members', resolveWorkspaceContext, controller.listMembers);
router.post('/:workspaceId/members', resolveWorkspaceContext, controller.upsertMember);
router.delete('/:workspaceId/members/:memberId', resolveWorkspaceContext, controller.removeMember);

module.exports = router;
