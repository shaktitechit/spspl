/**
 * @fileoverview Routes for tenant directory (users, active check, aliases, groups).
 * @module modules/directory/directory.routes
 */
const express = require('express');
const { requireAuth } = require('../../middlewares/auth.middleware');
const ctrl = require('./directory.controller');

const router = express.Router();

router.use(requireAuth);

router.get('/users/active', ctrl.checkUserActive);
router.get('/users/:email/status', ctrl.checkUserActive);
router.get('/users/:email/aliases', ctrl.getUserAliases);
router.get('/users', ctrl.listUsers);
router.get('/aliases', ctrl.listAllAliases);
router.get('/groups/:groupId/members', ctrl.getGroupMembers);
router.get('/groups', ctrl.listGroups);
router.post('/directory/sync', ctrl.triggerSync);

module.exports = router;
