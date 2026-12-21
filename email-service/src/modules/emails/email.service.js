/**
 * @fileoverview Core email sending, bulk orchestration, and status query service.
 * @module modules/emails/email.service
 */
const crypto = require('crypto');
const EmailLog = require('../../models/EmailLog');
const EmailBatch = require('../../models/EmailBatch');
const TenantGroup = require('../../models/TenantGroup');
const { validateTenantSender } = require('./senderValidator.service');
const { isInternalTenantEmail } = require('../directory/directory.service');
const { graphClient } = require('./graphClient.service');
const { checkDailyLimit, consumeSenderQuota } = require('./rateLimiter.service');
const { emailSingleQueue, emailBulkQueue } = require('../../queues/email.queue');
const { EMAIL_SERVICE_PUBLIC_URL } = require('../../config/env');
const { ApiError } = require('../../utils/ApiError');
const { logger } = require('../../config/logger');

function parseEmailList(value) {
  if (!value) return [];
  const parts = Array.isArray(value)
    ? value.flatMap((v) => String(v || '').split(/[,;]/))
    : String(value).split(/[,;]/);
  const seen = new Set();
  const out = [];
  for (const part of parts) {
    const email = String(part).trim().toLowerCase();
    if (!email || !email.includes('@')) continue;
    if (seen.has(email)) continue;
    seen.add(email);
    out.push(email);
  }
  return out;
}

function extractCleanBase64(content) {
  if (!content) return '';
  if (Buffer.isBuffer(content)) return content.toString('base64');
  if (typeof content === 'string') {
    const commaIdx = content.indexOf(',');
    if (content.startsWith('data:') && commaIdx !== -1) {
      return content.slice(commaIdx + 1).trim();
    }
    return content.trim();
  }
  return '';
}

function buildGraphAttachments(attachments = []) {
  const out = [];
  for (const att of attachments || []) {
    const contentBytes = extractCleanBase64(att.content);
    if (!contentBytes) continue;
    out.push({
      '@odata.type': '#microsoft.graph.fileAttachment',
      name: att.filename || att.name || 'attachment',
      contentType: att.contentType || 'application/octet-stream',
      contentBytes,
    });
  }
  return out;
}

function injectOpenTrackingPixel(html, trackingId) {
  if (!html || !EMAIL_SERVICE_PUBLIC_URL || !trackingId) return html;
  const pixelUrl = `${EMAIL_SERVICE_PUBLIC_URL}/api/emails/track/open/${trackingId}`;
  const imgTag = `<img src="${pixelUrl}" width="1" height="1" alt="" style="display:none;border:0;" />`;
  if (/<\/body>/i.test(html)) {
    return html.replace(/<\/body>/i, `${imgTag}</body>`);
  }
  return `${html}${imgTag}`;
}

const MAX_CALLER_HEADERS = 4; // Graph allows max 5 internetMessageHeaders; 1 is reserved for X-OPMS-Email-Id

/**
 * Normalizes caller-provided headers (object or [{ name, value }]) and merges X-OPMS-Email-Id.
 * @param {object|Array} headers
 * @param {string} [emailId]
 * @returns {Array<{ name: string, value: string }>}
 */
function normalizeInternetMessageHeaders(headers, emailId = '') {
  const normalized = [];
  const seen = new Set();

  const pushHeader = (name, value) => {
    const cleanName = String(name || '').trim();
    const cleanValue = value === undefined || value === null ? '' : String(value).trim();
    if (!cleanName || !cleanValue) return;
    const lower = cleanName.toLowerCase();
    if (lower === 'x-opms-email-id' || seen.has(lower)) return;
    seen.add(lower);
    normalized.push({ name: cleanName, value: cleanValue });
  };

  if (Array.isArray(headers)) {
    for (const item of headers) {
      if (item && typeof item === 'object') {
        pushHeader(item.name, item.value);
      }
    }
  } else if (headers && typeof headers === 'object') {
    for (const [k, v] of Object.entries(headers)) {
      pushHeader(k, v);
    }
  }

  if (normalized.length > MAX_CALLER_HEADERS) {
    throw new ApiError(
      400,
      `At most ${MAX_CALLER_HEADERS} custom headers are allowed (Microsoft Graph limits internetMessageHeaders to 5 including X-OPMS-Email-Id).`,
      { count: normalized.length, max: MAX_CALLER_HEADERS },
      'INVALID_HEADERS'
    );
  }

  if (emailId) {
    normalized.push({ name: 'X-OPMS-Email-Id', value: emailId });
  }
  return normalized;
}

async function updateBatchCounters(batchId) {
  if (!batchId) return;
  const agg = await EmailLog.aggregate([
    { $match: { batchId } },
    { $group: { _id: '$status', count: { $sum: 1 } } },
  ]);

  const counts = { queued: 0, sending: 0, sent: 0, received: 0, read: 0, failed: 0 };
  for (const row of agg) {
    if (counts[row._id] !== undefined) counts[row._id] = row.count;
  }

  const batch = await EmailBatch.findOne({ batchId });
  if (!batch) return;

  const pending = counts.queued + counts.sending;
  let status = 'processing';
  if (pending === 0) {
    if (counts.failed === batch.totalCount) status = 'failed';
    else if (counts.failed > 0) status = 'partial_failure';
    else status = 'completed';
  }

  await EmailBatch.updateOne(
    { batchId },
    {
      $set: {
        queuedCount: counts.queued,
        sentCount: counts.sent,
        receivedCount: counts.received,
        readCount: counts.read,
        failedCount: counts.failed,
        status,
        ...(pending === 0 ? { completedAt: new Date() } : {}),
      },
    }
  );
}

/**
 * Executes the Microsoft Graph sendMail call for a single EmailLog.
 */
async function executeGraphSend({ emailId, payload }) {
  const logDoc = await EmailLog.findOne({ emailId });
  if (!logDoc) {
    logger.warn(`[EmailService] EmailLog ${emailId} not found; skipping.`);
    return;
  }

  await EmailLog.updateOne({ emailId }, { $set: { status: 'sending' } });

  const {
    from,
    fromName,
    senderGraphId,
    to,
    cc = [],
    bcc = [],
    replyTo = [],
    subject,
    html,
    text,
    attachments = [],
    headers = undefined,
    trackOpens = false,
  } = payload;

  let bodyContent = html || text || '';
  const contentType = html ? 'HTML' : 'Text';
  if (html && trackOpens) {
    bodyContent = injectOpenTrackingPixel(html, logDoc.trackingId);
  }

  const graphAttachments = buildGraphAttachments(attachments);
  const internetMessageHeaders = normalizeInternetMessageHeaders(headers, emailId);

  const mailBody = {
    message: {
      subject: subject || '(No Subject)',
      body: { contentType, content: bodyContent },
      toRecipients: [{ emailAddress: { address: to } }],
      ...(cc.length > 0 ? { ccRecipients: cc.map((address) => ({ emailAddress: { address } })) } : {}),
      ...(bcc.length > 0 ? { bccRecipients: bcc.map((address) => ({ emailAddress: { address } })) } : {}),
      from: { emailAddress: { address: from, ...(fromName ? { name: fromName } : {}) } },
      replyTo: (replyTo.length > 0 ? replyTo : [from]).map((address) => ({ emailAddress: { address } })),
      internetMessageHeaders,
      ...(graphAttachments.length > 0 ? { attachments: graphAttachments } : {}),
    },
    saveToSentItems: true,
  };

  try {
    await consumeSenderQuota(senderGraphId);
    await graphClient.post(`/users/${encodeURIComponent(senderGraphId)}/sendMail`, mailBody);

    await EmailLog.updateOne(
      { emailId, status: { $in: ['queued', 'sending'] } },
      { $set: { status: 'sent', sentAt: new Date() } }
    );
    await updateBatchCounters(logDoc.batchId);
    logger.info(`[EmailService] Sent email ${emailId} from ${from} to ${to}`);
    return { emailId, status: 'sent' };
  } catch (err) {
    if (err.code === 'DAILY_LIMIT_EXCEEDED') {
      await markEmailFailed(emailId, err);
      return { emailId, status: 'failed', error: err.message };
    }

    // Re-throw per-minute rate limit, 429, 5xx, or transient network/DNS errors (e.g. EAI_AGAIN) for BullMQ retry/delay
    if (
      err.code === 'RATE_LIMITED_MINUTE' ||
      err.isNetworkError ||
      err.graphStatusCode === 429 ||
      (err.graphStatusCode >= 500 && err.graphStatusCode < 600)
    ) {
      throw err;
    }

    await markEmailFailed(emailId, err);
    return { emailId, status: 'failed', error: err.message };
  }
}

async function markEmailFailed(emailId, err) {
  if (!emailId) return;
  const logDoc = await EmailLog.findOneAndUpdate(
    { emailId },
    {
      $set: {
        status: 'failed',
        failedAt: new Date(),
        error: {
          code: err?.networkCode || err?.code || 'GRAPH_SEND_FAILED',
          message: err?.message || 'Email send failed',
          graphStatusCode: err?.graphStatusCode || 500,
          isBounce: false,
        },
      },
    },
    { new: true }
  );
  if (logDoc) {
    await updateBatchCounters(logDoc.batchId);
  }
  logger.error(`[EmailService] Failed email ${emailId}: ${err?.message || 'unknown error'}`);
}

async function sendSingleEmail(body, user = null) {
  const sender = await validateTenantSender(body.from);
  await checkDailyLimit(sender.graphId);
  const toList = parseEmailList(body.to);
  if (!toList.length) {
    throw new ApiError(400, 'At least one valid "to" recipient is required.', undefined, 'INVALID_RECIPIENT');
  }
  if (!body.subject || (!body.html && !body.text)) {
    throw new ApiError(400, '"subject" and either "html" or "text" body are required.', undefined, 'INVALID_PAYLOAD');
  }
  normalizeInternetMessageHeaders(body.headers);

  const cc = parseEmailList(body.cc);
  const bcc = parseEmailList(body.bcc);
  const replyTo = parseEmailList(body.replyTo);
  const primaryTo = toList[0];
  const extraToAsCc = toList.slice(1);
  const mergedCc = Array.from(new Set([...extraToAsCc, ...cc]));

  const emailId = crypto.randomUUID();
  const trackingId = crypto.randomUUID();
  const isInternal = await isInternalTenantEmail(primaryTo);

  await EmailLog.create({
    emailId,
    batchId: null,
    trackingId,
    from: sender.address,
    senderGraphId: sender.graphId,
    to: primaryTo,
    cc: mergedCc,
    bcc,
    replyTo,
    subject: body.subject,
    isInternalRecipient: isInternal,
    status: 'queued',
    queuedAt: new Date(),
  });

  const jobPayload = {
    emailId,
    payload: {
      from: sender.address,
      fromName: sender.name,
      senderGraphId: sender.graphId,
      to: primaryTo,
      cc: mergedCc,
      bcc,
      replyTo,
      subject: body.subject,
      html: body.html,
      text: body.text,
      attachments: body.attachments || [],
      headers: body.headers,
      trackOpens: Boolean(body.trackOpens),
    },
  };

  if (body.sync === true) {
    const result = await executeGraphSend(jobPayload);
    return {
      emailId,
      from: sender.address,
      to: primaryTo,
      status: result.status,
      ...(result.error ? { error: result.error } : {}),
    };
  }

  await emailSingleQueue.add('send-single', jobPayload, { jobId: emailId });

  return {
    emailId,
    from: sender.address,
    to: primaryTo,
    status: 'queued',
    requestedBy: user?._id || undefined,
  };
}

async function sendBulkEmails(body, user = null) {
  const sender = await validateTenantSender(body.from);
  await checkDailyLimit(sender.graphId);
  const rawRecipients = Array.isArray(body.recipients) ? body.recipients : [];
  const groupIds = Array.isArray(body.groupIds) ? body.groupIds : [];

  const recipientItems = [];
  const seenTo = new Set();

  for (const item of rawRecipients) {
    if (typeof item === 'string') {
      for (const addr of parseEmailList(item)) {
        if (!seenTo.has(addr)) {
          seenTo.add(addr);
          recipientItems.push({ to: addr });
        }
      }
    } else if (item && typeof item === 'object' && item.to) {
      for (const addr of parseEmailList(item.to)) {
        if (!seenTo.has(addr)) {
          seenTo.add(addr);
          recipientItems.push({
            to: addr,
            cc: parseEmailList(item.cc),
            bcc: parseEmailList(item.bcc),
            subject: item.subject,
            html: item.html,
            text: item.text,
            attachments: item.attachments,
            headers: item.headers,
          });
        }
      }
    }
  }

  if (groupIds.length > 0) {
    const groups = await TenantGroup.find({ graphId: { $in: groupIds } }).lean();
    for (const g of groups) {
      for (const addr of g.memberEmails || []) {
        const clean = String(addr).trim().toLowerCase();
        if (clean && !seenTo.has(clean)) {
          seenTo.add(clean);
          recipientItems.push({ to: clean });
        }
      }
    }
  }

  if (!recipientItems.length) {
    throw new ApiError(400, 'At least one valid recipient or group with members is required.', undefined, 'NO_RECIPIENTS');
  }

  const defaultSubject = body.defaultSubject || body.subject || '';
  const defaultHtml = body.defaultHtml || body.html || '';
  const defaultText = body.defaultText || body.text || '';
  const defaultReplyTo = parseEmailList(body.replyTo);
  const defaultHeaders = body.headers;
  normalizeInternetMessageHeaders(defaultHeaders);

  for (const r of recipientItems) {
    const subj = r.subject || defaultSubject;
    const content = r.html || r.text || defaultHtml || defaultText;
    if (!subj || !content) {
      throw new ApiError(
        400,
        `Recipient "${r.to}" is missing subject or body content (and no defaultSubject/defaultHtml/defaultText was provided).`,
        undefined,
        'INVALID_BULK_ITEM'
      );
    }
  }

  const batchId = crypto.randomUUID();
  await EmailBatch.create({
    batchId,
    from: sender.address,
    senderGraphId: sender.graphId,
    totalCount: recipientItems.length,
    queuedCount: recipientItems.length,
    status: 'queued',
    createdBy: user?._id ? String(user._id) : '',
  });

  const logsToInsert = [];
  const jobsToEnqueue = [];

  for (const r of recipientItems) {
    const emailId = crypto.randomUUID();
    const trackingId = crypto.randomUUID();
    const isInternal = await isInternalTenantEmail(r.to);
    const subject = r.subject || defaultSubject;

    logsToInsert.push({
      emailId,
      batchId,
      trackingId,
      from: sender.address,
      senderGraphId: sender.graphId,
      to: r.to,
      cc: r.cc || [],
      bcc: r.bcc || [],
      replyTo: defaultReplyTo,
      subject,
      isInternalRecipient: isInternal,
      status: 'queued',
      queuedAt: new Date(),
    });

    jobsToEnqueue.push({
      name: 'send-bulk-item',
      data: {
        emailId,
        payload: {
          from: sender.address,
          fromName: sender.name,
          senderGraphId: sender.graphId,
          to: r.to,
          cc: r.cc || [],
          bcc: r.bcc || [],
          replyTo: defaultReplyTo,
          subject,
          html: r.html || defaultHtml,
          text: r.text || defaultText,
          attachments: r.attachments || body.attachments || [],
          headers: r.headers || defaultHeaders,
          trackOpens: Boolean(body.trackOpens),
        },
      },
      opts: { jobId: emailId },
    });
  }

  await EmailLog.insertMany(logsToInsert, { ordered: false });
  await emailBulkQueue.addBulk(jobsToEnqueue);

  return {
    batchId,
    from: sender.address,
    totalCount: recipientItems.length,
    status: 'queued',
  };
}

async function getStatusList(status, { from, to, batchId, isBounce, since, includeRead, page = 1, limit = 50 } = {}) {
  const filter = {};
  if (status === 'received' && includeRead) {
    filter.status = { $in: ['received', 'read'] };
  } else {
    filter.status = status;
  }

  if (from) filter.from = String(from).trim().toLowerCase();
  if (to) filter.to = String(to).trim().toLowerCase();
  if (batchId) filter.batchId = String(batchId).trim();
  if (status === 'failed' && isBounce !== undefined) {
    filter['error.isBounce'] = isBounce === 'true' || isBounce === true;
  }
  if (since) {
    const d = new Date(since);
    if (!Number.isNaN(d.getTime())) filter.createdAt = { $gte: d };
  }

  const safeLimit = Math.min(Math.max(1, Number(limit) || 50), 200);
  const safePage = Math.max(1, Number(page) || 1);
  const skip = (safePage - 1) * safeLimit;

  const [data, total] = await Promise.all([
    EmailLog.find(filter)
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(safeLimit)
      .lean(),
    EmailLog.countDocuments(filter),
  ]);

  return {
    data,
    pagination: { page: safePage, limit: safeLimit, total, totalPages: Math.ceil(total / safeLimit) },
  };
}

async function getEmailStatus(emailId) {
  const log = await EmailLog.findOne({ emailId }).lean();
  if (!log) {
    throw new ApiError(404, `Email "${emailId}" not found.`, undefined, 'EMAIL_NOT_FOUND');
  }
  return log;
}

async function getBatchStatus(batchId, { includeItems = false, page = 1, limit = 50 } = {}) {
  const batch = await EmailBatch.findOne({ batchId }).lean();
  if (!batch) {
    throw new ApiError(404, `Batch "${batchId}" not found.`, undefined, 'BATCH_NOT_FOUND');
  }
  if (!includeItems) return batch;

  const safeLimit = Math.min(Math.max(1, Number(limit) || 50), 200);
  const safePage = Math.max(1, Number(page) || 1);
  const skip = (safePage - 1) * safeLimit;

  const items = await EmailLog.find({ batchId })
    .select('emailId to status sentAt receivedAt readAt failedAt error')
    .sort({ createdAt: 1 })
    .skip(skip)
    .limit(safeLimit)
    .lean();

  return { ...batch, items };
}

module.exports = {
  parseEmailList,
  injectOpenTrackingPixel,
  normalizeInternetMessageHeaders,
  executeGraphSend,
  markEmailFailed,
  updateBatchCounters,
  sendSingleEmail,
  sendBulkEmails,
  getStatusList,
  getEmailStatus,
  getBatchStatus,
};
