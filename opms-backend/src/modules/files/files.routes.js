/**
 * @fileoverview Files: Express router mounts + RBAC wrappers.
 * @module modules/files/files.routes
 */
const { Router } = require('express');
const router = Router();
const { requireAuth } = require('../../middlewares/auth.middleware');
const { requireOpmsAccess } = require('../../middlewares/opmsAuth.middleware');
const controller = require('./files.controller');

router.get('/files/:fileId/view', requireAuth, requireOpmsAccess, controller.redirectToViewUrl);
router.get('/files/:fileId/view-url', requireAuth, requireOpmsAccess, controller.redirectToViewUrl);
router.get('/files/:fileId/download', requireAuth, requireOpmsAccess, controller.redirectToDownloadUrl);
router.get('/files/:fileId/download-url', requireAuth, requireOpmsAccess, controller.redirectToDownloadUrl);

module.exports = router;
