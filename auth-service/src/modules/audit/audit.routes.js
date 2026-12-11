const express = require('express');
const router = express.Router();
const auditController = require('./audit.controller');
const { requireAuth } = require('../../middlewares/auth.middleware');
const { requireUserManagerAdmin } = require('../../middlewares/userManagerAuth.middleware');

router.use(requireAuth, requireUserManagerAdmin);
router.get('/', auditController.listAuditLogs);

module.exports = router;
