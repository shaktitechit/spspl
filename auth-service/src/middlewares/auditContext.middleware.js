/**
 * @fileoverview Request-scoped audit & correlation context via AsyncLocalStorage.
 * Captures request_id, IP, user-agent, origin, client_app, and resolved actor.
 * @module middlewares/auditContext.middleware
 */
const crypto = require('crypto');
const { AsyncLocalStorage } = require('async_hooks');

const storage = new AsyncLocalStorage();

function clientIp(req) {
  const forwarded = req.headers?.['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || undefined;
}

function sanitizeHeaderId(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 128) return null;
  // Allow alphanumeric, dashes, underscores, dots, colons
  if (!/^[a-zA-Z0-9._:-]+$/.test(trimmed)) return null;
  return trimmed;
}

function auditContextMiddleware(req, res, next) {
  const requestId =
    sanitizeHeaderId(req.headers?.['x-request-id']) ||
    sanitizeHeaderId(req.headers?.['x-correlation-id']) ||
    crypto.randomUUID();

  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);

  const clientApp = sanitizeHeaderId(req.headers?.['x-client-app']) || undefined;
  const origin = typeof req.headers?.origin === 'string' ? req.headers.origin.trim() : undefined;

  const ctx = {
    request_id: requestId,
    ip_address: clientIp(req),
    user_agent: req.headers?.['user-agent'] || undefined,
    origin,
    client_app: clientApp,
    method: req.method,
    path: req.originalUrl ? req.originalUrl.split('?')[0] : req.path,
    actor_id: undefined,
    actor_email: undefined,
  };

  storage.run(ctx, next);
}

function setAuditActor(user) {
  const store = storage.getStore();
  if (!store || !user) return;
  store.actor_id = user._id ? String(user._id) : undefined;
  store.actor_email = user.email ? String(user.email) : undefined;
}

function getAuditContext() {
  return storage.getStore() || {};
}

module.exports = {
  auditContextMiddleware,
  setAuditActor,
  getAuditContext,
};
