/**
 * @fileoverview Security & admin audit trail service.
 * Emits structured logs and persists sanitized audit records to MongoDB.
 * @module modules/audit/audit.service
 */
const mongoose = require('mongoose');
const AuthAuditLog = require('../../models/AuthAuditLog');
const { getAuditContext } = require('../../middlewares/auditContext.middleware');
const { logger, redact } = require('../../utils/logger');

/**
 * Record a security or admin audit event. Never throws so auth flows stay resilient.
 */
async function recordAuditEvent({
  event,
  outcome = 'success',
  actorId = null,
  actorEmail = null,
  targetId = null,
  targetType = null,
  reason = null,
  metadata = null,
}) {
  const ctx = getAuditContext();
  const safeMeta = metadata ? redact(metadata) : null;

  const entry = {
    event,
    outcome,
    actor_id: actorId ? String(actorId) : ctx.actor_id || null,
    actor_email: actorEmail ? String(actorEmail).toLowerCase() : ctx.actor_email || null,
    target_id: targetId ? String(targetId) : null,
    target_type: targetType || null,
    ip_address: ctx.ip_address || null,
    user_agent: ctx.user_agent || null,
    origin: ctx.origin || null,
    client_app: ctx.client_app || null,
    request_id: ctx.request_id || null,
    reason: reason ? String(reason) : null,
    metadata: safeMeta,
  };

  const logLevel = outcome === 'success' ? 'info' : 'warn';
  logger[logLevel](
    {
      event: `audit.${event}`,
      outcome,
      actor_id: entry.actor_id,
      target_id: entry.target_id,
      target_type: entry.target_type,
      reason: entry.reason,
      ...(safeMeta ? { metadata: safeMeta } : {}),
    },
    `Audit: ${event} (${outcome})`
  );

  // Skip DB write when Mongoose is not connected (e.g., unit tests)
  if (mongoose.connection.readyState !== 1) return;

  try {
    await AuthAuditLog.create(entry);
  } catch (err) {
    logger.error(
      { event: 'audit.persist_failed', audit_event: event, err },
      'Failed to persist audit log entry'
    );
  }
}

async function listAuditLogs(query = {}) {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(200, Math.max(1, Number(query.limit) || 50));
  const filter = {};

  if (query.event) filter.event = String(query.event).trim();
  if (query.outcome) filter.outcome = String(query.outcome).trim();
  if (query.actor_id) filter.actor_id = String(query.actor_id).trim();
  if (query.target_id) filter.target_id = String(query.target_id).trim();
  if (query.request_id) filter.request_id = String(query.request_id).trim();

  if (query.from || query.to) {
    filter.createdAt = {};
    if (query.from) {
      const fromDate = new Date(query.from);
      if (!Number.isNaN(fromDate.getTime())) filter.createdAt.$gte = fromDate;
    }
    if (query.to) {
      const toDate = new Date(query.to);
      if (!Number.isNaN(toDate.getTime())) filter.createdAt.$lte = toDate;
    }
    if (Object.keys(filter.createdAt).length === 0) delete filter.createdAt;
  }

  const [items, total] = await Promise.all([
    AuthAuditLog.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    AuthAuditLog.countDocuments(filter),
  ]);

  return {
    items,
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit) || 1,
    },
  };
}

module.exports = {
  recordAuditEvent,
  listAuditLogs,
};
