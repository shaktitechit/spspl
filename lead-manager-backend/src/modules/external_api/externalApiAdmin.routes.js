/**
 * @fileoverview Express Router for Admin-only External API Key Management & Logs (/api/external-api/*).
 * Strictly gated to lead_manager portal `admin` / `super_admin` roles.
 * @module modules/external_api/externalApiAdmin.routes
 */
const express = require('express');
const controller = require('./externalApiAdmin.controller');
const { requireAuth } = require('../../middlewares/auth.middleware');
const { requireLeadManagerRole } = require('../../middlewares/leadManagerAuth.middleware');

const router = express.Router();

// Enforce JWT authentication + Lead Manager Admin-only role on every route
router.use(requireAuth, requireLeadManagerRole('admin'));

/* --- API Key Lifecycle CRUD --- */
router.get('/keys', controller.listKeys);
router.post('/keys', controller.createKey);
router.get('/keys/:id', controller.getKey);
router.patch('/keys/:id', controller.updateKey);
router.post('/keys/:id/rotate', controller.rotateKey);
router.post('/keys/:id/revoke', controller.revokeKey);
router.delete('/keys/:id', controller.deleteKey);

/* --- Ingestion Audit Logs & Usage Metrics --- */
router.get('/logs', controller.listLogs);
router.get('/stats', controller.getStats);

module.exports = router;
