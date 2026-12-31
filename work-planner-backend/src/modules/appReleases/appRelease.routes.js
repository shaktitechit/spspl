/**
 * @fileoverview Express router for Mobile App Releases module.
 * @module modules/appReleases/appRelease.routes
 */

const { Router } = require('express');
const multer = require('multer');
const { requireAuth } = require('../../middlewares/auth.middleware');
const { requireWorkPlannerRole } = require('../../middlewares/workPlannerAuth.middleware');
const controller = require('./appRelease.controller');

const router = Router();
const adminRole = requireWorkPlannerRole('admin');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 200 * 1024 * 1024 }, // 200MB for APK/AAB/IPA builds
});

// Public / mobile-client endpoints (active releases only)
router.get('/latest', controller.getLatestRelease);
router.get('/public', controller.listPublicReleases);
router.get('/public/:id', controller.getPublicReleaseById);
router.get('/public/:id/download', controller.downloadPublicRelease);

// Authenticated endpoints for all portal & mobile users
router.use(requireAuth);

router.get('/', controller.listReleases);
router.get('/:id', controller.getReleaseById);
router.get('/:id/download', controller.downloadRelease);

// Admin-only CRUD endpoints
router.post('/', adminRole, upload.single('file'), controller.createRelease);
router.put('/:id', adminRole, upload.single('file'), controller.updateRelease);
router.patch('/:id', adminRole, upload.single('file'), controller.updateRelease);
router.delete('/:id', adminRole, controller.deleteRelease);

module.exports = router;
