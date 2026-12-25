/**
 * @fileoverview Tracking & Microsoft Graph webhook controller.
 * @module modules/tracking/tracking.controller
 */
const EmailLog = require('../../models/EmailLog');
const { updateBatchCounters } = require('../emails/email.service');
const webhookService = require('./webhook.service');
const asyncHandler = require('../../utils/asyncHandler');

// 1x1 transparent GIF
const TRANSPARENT_GIF = Buffer.from(
  'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
  'base64'
);

exports.handleGraphWebhook = async (req, res) => {
  // Microsoft Graph subscription validation handshake
  if (req.query && req.query.validationToken) {
    res.set('Content-Type', 'text/plain');
    return res.status(200).send(String(req.query.validationToken));
  }

  const notifications = Array.isArray(req.body?.value) ? req.body.value : [];
  // Acknowledge immediately with 202 so Graph does not time out
  res.status(202).json({ received: true });

  if (notifications.length > 0) {
    setImmediate(() => {
      webhookService.processGraphNotifications(notifications).catch(() => {});
    });
  }
};

exports.trackOpen = async (req, res) => {
  const { trackingId } = req.params;
  if (trackingId) {
    const logDoc = await EmailLog.findOne({ trackingId });
    if (logDoc && logDoc.status !== 'read' && logDoc.status !== 'failed') {
      await EmailLog.updateOne(
        { trackingId },
        {
          $set: {
            status: 'read',
            readAt: new Date(),
            ...(!logDoc.receivedAt ? { receivedAt: new Date() } : {}),
          },
        }
      );
      await updateBatchCounters(logDoc.batchId);
    }
  }

  res.set({
    'Content-Type': 'image/gif',
    'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
    Pragma: 'no-cache',
    Expires: '0',
  });
  return res.status(200).send(TRANSPARENT_GIF);
};

exports.syncSubscriptions = asyncHandler(async (_req, res) => {
  const result = await webhookService.renewSubscriptions();
  return res.json({ success: true, data: result });
});

exports.backfillNdrs = asyncHandler(async (req, res) => {
  const since = req.body?.since || req.query?.since || '2026-12-23T00:00:00Z';
  const result = await webhookService.backfillInboxNdrs({ since });
  return res.json({ success: true, data: result });
});
