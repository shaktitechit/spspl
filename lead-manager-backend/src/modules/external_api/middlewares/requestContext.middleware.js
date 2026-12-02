/**
 * @fileoverview Request context middleware for External Lead Ingestion API:
 * assigns X-Request-Id, captures start time & client IP, and enforces JSON Content-Type on write routes.
 * @module modules/external_api/middlewares/requestContext.middleware
 */
const crypto = require('crypto');
const { getModels } = require('../../../data/mongoRegistry');
const { logger } = require('../../../utils/logger');
const { sanitizeHeaders, truncatePayloadForLog } = require('../externalApi.mapper');

function extractClientIp(req) {
  const xff = req.headers?.['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim();
  }
  const raw = req.ip || req.socket?.remoteAddress || '';
  return String(raw).replace(/^::ffff:/, '').trim();
}

/**
 * Generates or propagates X-Request-Id and initializes req.externalApiContext.
 */
function requestContextMiddleware(req, res, next) {
  const incomingId = req.headers['x-request-id'];
  const requestId =
    typeof incomingId === 'string' && /^[A-Za-z0-9._:-]{6,64}$/.test(incomingId.trim())
      ? incomingId.trim()
      : `req_${Date.now().toString(36)}_${crypto.randomBytes(6).toString('hex')}`;

  req.requestId = requestId;
  req.externalApiContext = {
    requestId,
    startedAt: Date.now(),
    ipAddress: extractClientIp(req),
    userAgent: String(req.headers['user-agent'] || '').slice(0, 300),
  };

  res.setHeader('X-Request-Id', requestId);
  next();
}

/**
 * Enforces application/json Content-Type on write endpoints (POST/PUT/PATCH).
 */
function requireJsonContentType(req, res, next) {
  if (['POST', 'PUT', 'PATCH'].includes(req.method.toUpperCase())) {
    const contentType = String(req.headers['content-type'] || '').toLowerCase();
    if (!contentType.includes('application/json')) {
      return res.status(415).json({
        success: false,
        code: 'UNSUPPORTED_MEDIA_TYPE',
        message: 'Content-Type header must be application/json',
        request_id: req.requestId,
      });
    }
  }
  next();
}

/**
 * Persists an ExternalLeadLog entry (best-effort, non-throwing).
 */
async function writeAuditLog(req, details = {}) {
  try {
    const { ExternalLeadLog } = getModels();
    if (!ExternalLeadLog) return;

    const ctx = req.externalApiContext || {};
    const apiClient = req.apiClient || null;
    const durationMs = ctx.startedAt ? Date.now() - ctx.startedAt : 0;

    await ExternalLeadLog.create({
      request_id: req.requestId || `req_${crypto.randomBytes(8).toString('hex')}`,
      api_key: apiClient?._id || null,
      key_prefix: details.key_prefix || apiClient?.key_prefix || '',
      source_code: details.source_code || apiClient?.source_code || '',
      endpoint: req.originalUrl || req.url || '',
      method: req.method || 'POST',
      external_id: details.external_id || '',
      idempotency_key: details.idempotency_key || req.idempotencyKey || '',
      status: details.status || 'ERROR',
      http_status: details.http_status || 500,
      lead: details.lead || null,
      lead_no: details.lead_no || '',
      lead_ids: Array.isArray(details.lead_ids) ? details.lead_ids : [],
      batch_summary: details.batch_summary || undefined,
      validation_errors: Array.isArray(details.validation_errors) ? details.validation_errors : [],
      ip_address: ctx.ipAddress || extractClientIp(req),
      user_agent: ctx.userAgent || '',
      sanitized_headers: sanitizeHeaders(req.headers),
      raw_payload: truncatePayloadForLog(details.raw_payload !== undefined ? details.raw_payload : req.body),
      duration_ms: durationMs,
      error_message: details.error_message || '',
    });
  } catch (err) {
    logger.warn(`[ExternalApi] Failed to save audit log: ${err.message}`);
  }
}

module.exports = {
  extractClientIp,
  requestContextMiddleware,
  requireJsonContentType,
  writeAuditLog,
};
