/**
 * @fileoverview Routes for sending emails, status queries, Graph webhooks, and open tracking.
 * @module modules/emails/email.routes
 */
const express = require('express');
const { requireAuth } = require('../../middlewares/auth.middleware');
const emailCtrl = require('./email.controller');
const trackingCtrl = require('../tracking/tracking.controller');

const router = express.Router();

// Public callback endpoints (secured by Graph clientState / opaque trackingId)
router.post('/webhooks/graph', trackingCtrl.handleGraphWebhook);
router.get('/track/open/:trackingId', trackingCtrl.trackOpen);

// Authenticated endpoints
router.post('/subscriptions/sync', requireAuth, trackingCtrl.syncSubscriptions);
router.post('/webhooks/backfill-ndrs', requireAuth, trackingCtrl.backfillNdrs);
router.post('/send', requireAuth, emailCtrl.sendSingle);
router.post('/send-bulk', requireAuth, emailCtrl.sendBulk);

router.get('/status/received', requireAuth, emailCtrl.getReceivedStatus);
router.get('/status/read', requireAuth, emailCtrl.getReadStatus);
router.get('/status/failed', requireAuth, emailCtrl.getFailedStatus);
router.get('/batches/:batchId', requireAuth, emailCtrl.getBatchStatus);
router.get('/:emailId/status', requireAuth, emailCtrl.getEmailStatus);

module.exports = router;
