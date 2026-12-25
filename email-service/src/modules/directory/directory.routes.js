/**
 * @fileoverview Routes for tenant directory (users, active check, aliases, groups).
 * @module modules/directory/directory.routes
 */
const express = require('express');
const { requireAuth } = require('../../middlewares/auth.middleware');
const ctrl = require('./directory.controller');

const router = express.Router();

router.get('/users/active', requireAuth, ctrl.checkUserActive);
router.get('/users/:email/status', requireAuth, ctrl.checkUserActive);
router.get('/users/:email/aliases', requireAuth, ctrl.getUserAliases);
router.get('/users', requireAuth, ctrl.listUsers);
router.get('/aliases', requireAuth, ctrl.listAllAliases);
router.get('/groups/:groupId/members', requireAuth, ctrl.getGroupMembers);
router.get('/groups', requireAuth, ctrl.listGroups);
router.post('/directory/sync', requireAuth, ctrl.triggerSync);

module.exports = router;
