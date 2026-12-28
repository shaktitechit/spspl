/**
 * @fileoverview Microsoft Graph Change Notification webhook & subscription manager.
 * @module modules/tracking/webhook.service
 */
const EmailLog = require('../../models/EmailLog');
const GraphSubscription = require('../../models/GraphSubscription');
const TenantUser = require('../../models/TenantUser');
const { graphClient } = require('../emails/graphClient.service');
const { updateBatchCounters } = require('../emails/email.service');
const { isNdrMessage, parseNdrDetails } = require('./ndrParser.service');
const { EMAIL_SERVICE_PUBLIC_URL, GRAPH_WEBHOOK_CLIENT_SECRET } = require('../../config/env');
const { logger } = require('../../config/logger');

function extractOpmsEmailId(msg) {
  const headers = Array.isArray(msg?.internetMessageHeaders) ? msg.internetMessageHeaders : [];
  for (const h of headers) {
    if (String(h.name || '').toLowerCase() === 'x-opms-email-id') {
      return String(h.value || '').trim();
    }
  }
  return null;
}

const DEFAULT_NDR_BACKFILL_DAYS = 14;

function defaultNdrBackfillSince() {
  return new Date(Date.now() - DEFAULT_NDR_BACKFILL_DAYS * 24 * 60 * 60 * 1000);
}

/**
 * Marks the original EmailLog as failed (isBounce: true) for an NDR message.
 * Also enriches existing bounced logs if a fuller reason or statusCode is extracted.
 * @param {object} msg
 * @returns {Promise<{ matched: boolean, updated: boolean, emailId?: string }>}
 */
async function handleNdrMessage(msg) {
  if (!isNdrMessage(msg)) return { matched: false, updated: false };

  const ndr = parseNdrDetails(msg);
  let logDoc = null;
  if (ndr.emailId) {
    logDoc = await EmailLog.findOne({ emailId: ndr.emailId });
  } else if (ndr.failedRecipient) {
    logDoc = await EmailLog.findOne({
      to: ndr.failedRecipient,
      status: { $in: ['sent', 'queued', 'sending'] },
    }).sort({ sentAt: -1 });
    if (!logDoc) {
      logDoc = await EmailLog.findOne({
        to: ndr.failedRecipient,
        status: 'failed',
        'error.isBounce': true,
      }).sort({ failedAt: -1 });
    }
  }

  if (!logDoc) return { matched: true, updated: false };

  const wasAlreadyFailedBounce = logDoc.status === 'failed' && Boolean(logDoc.error?.isBounce);
  const existingMessage = logDoc.error?.message || '';
  const hasLongerReason = Boolean(ndr.reason && ndr.reason.length > existingMessage.length);
  const hasNewStatusCode = Boolean(ndr.statusCode && !logDoc.error?.statusCode);

  if (wasAlreadyFailedBounce && !hasLongerReason && !hasNewStatusCode) {
    return { matched: true, updated: false, emailId: logDoc.emailId };
  }

  const nextMessage =
    ndr.reason && ndr.reason.length >= existingMessage.length ? ndr.reason : existingMessage;
  const nextStatusCode = ndr.statusCode || logDoc.error?.statusCode;

  await EmailLog.updateOne(
    { emailId: logDoc.emailId },
    {
      $set: {
        status: 'failed',
        failedAt: logDoc.failedAt || new Date(),
        error: {
          code: 'NDR_BOUNCE',
          ...(nextStatusCode ? { statusCode: nextStatusCode } : {}),
          message: nextMessage,
          isBounce: true,
        },
      },
    }
  );
  if (!wasAlreadyFailedBounce) {
    await updateBatchCounters(logDoc.batchId);
  }
  return { matched: true, updated: true, emailId: logDoc.emailId };
}

/**
 * Processes an incoming array of Graph Change Notifications.
 * @param {Array<object>} notifications
 */
async function processGraphNotifications(notifications = []) {
  for (const n of notifications) {
    if (n.clientState !== GRAPH_WEBHOOK_CLIENT_SECRET) {
      logger.warn('[Webhook] Ignoring notification with invalid clientState');
      continue;
    }

    const resource = n.resource; // e.g., Users/{uid}/Messages/{mid}
    if (!resource) continue;

    try {
      const msg = await graphClient.get(
        `/${resource.replace(/^\//, '')}?$select=id,subject,from,sender,toRecipients,isRead,internetMessageId,internetMessageHeaders,bodyPreview,body`
      );

      // 1. Check if this is an NDR bounce in a sender's Inbox
      if (n.changeType === 'created' && isNdrMessage(msg)) {
        await handleNdrMessage(msg);
        continue;
      }

      // 2. Match internal recipient delivery (created) or read (updated + isRead)
      const opmsEmailId = extractOpmsEmailId(msg);
      if (!opmsEmailId) continue;

      const logDoc = await EmailLog.findOne({ emailId: opmsEmailId });
      if (!logDoc) continue;

      if (n.changeType === 'created' && ['queued', 'sending', 'sent'].includes(logDoc.status)) {
        await EmailLog.updateOne(
          { emailId: opmsEmailId },
          {
            $set: {
              status: 'received',
              receivedAt: new Date(),
              ...(msg.internetMessageId ? { internetMessageId: msg.internetMessageId } : {}),
            },
          }
        );
        await updateBatchCounters(logDoc.batchId);
      } else if (n.changeType === 'updated' && msg.isRead === true && logDoc.status !== 'read') {
        await EmailLog.updateOne(
          { emailId: opmsEmailId },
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
    } catch (err) {
      logger.warn(`[Webhook] Error processing notification for ${resource}: ${err.message}`);
    }
  }
}

/**
 * Ensures Inbox Change Notification subscriptions exist for active tenant users.
 */
async function ensureSubscriptions() {
  if (!graphClient.isConfigured() || !EMAIL_SERVICE_PUBLIC_URL) {
    logger.info('[Subscriptions] Skipping Graph subscriptions (Graph or EMAIL_SERVICE_PUBLIC_URL not set).');
    return { created: 0, skipped: true };
  }

  const notificationUrl = `${EMAIL_SERVICE_PUBLIC_URL}/api/emails/webhooks/graph`;
  const activeUsers = await TenantUser.find({ isActive: true }).select('graphId').lean();
  let created = 0;

  for (const u of activeUsers) {
    const existing = await GraphSubscription.findOne({ userGraphId: u.graphId }).lean();
    if (existing) continue;

    const expirationDateTime = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString(); // 48 hours
    try {
      const sub = await graphClient.post('/subscriptions', {
        changeType: 'created,updated',
        notificationUrl,
        resource: `/users/${u.graphId}/mailFolders('Inbox')/messages`,
        expirationDateTime,
        clientState: GRAPH_WEBHOOK_CLIENT_SECRET,
      });

      await GraphSubscription.create({
        subscriptionId: sub.id,
        userGraphId: u.graphId,
        resource: sub.resource,
        changeType: sub.changeType,
        expirationDateTime: new Date(sub.expirationDateTime),
        clientState: GRAPH_WEBHOOK_CLIENT_SECRET,
      });
      created += 1;
    } catch (err) {
      logger.warn(`[Subscriptions] Could not subscribe user ${u.graphId}: ${err.message}`);
    }
  }

  return { created };
}

/**
 * Renews subscriptions expiring within the next 24 hours.
 */
async function renewSubscriptions() {
  if (!graphClient.isConfigured() || !EMAIL_SERVICE_PUBLIC_URL) return { renewed: 0 };

  const threshold = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const expiring = await GraphSubscription.find({ expirationDateTime: { $lte: threshold } }).lean();
  let renewed = 0;

  for (const sub of expiring) {
    const newExp = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString();
    try {
      await graphClient.patch(`/subscriptions/${sub.subscriptionId}`, { expirationDateTime: newExp });
      await GraphSubscription.updateOne(
        { subscriptionId: sub.subscriptionId },
        { $set: { expirationDateTime: new Date(newExp) } }
      );
      renewed += 1;
    } catch (err) {
      logger.warn(`[Subscriptions] Failed to renew ${sub.subscriptionId}, removing stale record: ${err.message}`);
      await GraphSubscription.deleteOne({ subscriptionId: sub.subscriptionId });
    }
  }

  const ensured = await ensureSubscriptions();
  return { renewed, created: ensured.created };
}

/**
 * Scans active users' Inboxes for NDR bounce messages received since `since`
 * and marks matching EmailLog records as failed (isBounce: true).
 * @param {{ since?: string | Date }} [options]
 */
async function backfillInboxNdrs({ since } = {}) {
  if (!graphClient.isConfigured()) {
    return { scannedUsers: 0, matchedNdrs: 0, updatedLogs: 0, skipped: true };
  }

  const sinceDate = since ? new Date(since) : defaultNdrBackfillSince();
  const sinceIso = Number.isNaN(sinceDate.getTime())
    ? defaultNdrBackfillSince().toISOString()
    : sinceDate.toISOString();
  const activeUsers = await TenantUser.find({ isActive: true }).select('graphId').lean();

  let scannedUsers = 0;
  let matchedNdrs = 0;
  let updatedLogs = 0;

  for (const u of activeUsers) {
    scannedUsers += 1;
    let nextUrl =
      `/users/${u.graphId}/mailFolders('Inbox')/messages` +
      `?$filter=receivedDateTime ge ${sinceIso}` +
      `&$select=id,subject,from,sender,toRecipients,isRead,internetMessageId,internetMessageHeaders,bodyPreview,body` +
      `&$top=50`;

    try {
      while (nextUrl) {
        const data = await graphClient.get(nextUrl);
        const messages = Array.isArray(data?.value) ? data.value : [];
        for (const msg of messages) {
          const res = await handleNdrMessage(msg);
          if (res.matched) matchedNdrs += 1;
          if (res.updated) updatedLogs += 1;
        }
        nextUrl = data?.['@odata.nextLink'] || '';
      }
    } catch (err) {
      logger.warn(`[BackfillNDR] Error scanning Inbox for user ${u.graphId}: ${err.message}`);
    }
  }

  logger.info(
    `[BackfillNDR] Scanned ${scannedUsers} mailboxes since ${sinceIso}: matched=${matchedNdrs}, updated=${updatedLogs}`
  );
  return { scannedUsers, matchedNdrs, updatedLogs };
}

module.exports = {
  handleNdrMessage,
  processGraphNotifications,
  ensureSubscriptions,
  renewSubscriptions,
  backfillInboxNdrs,
};
