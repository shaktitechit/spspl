/**
 * @fileoverview Structured JSON logger with automatic secret/PII redaction
 * and request correlation via auditContext.
 * @module utils/logger
 */
const { LOG_LEVEL, NODE_ENV } = require('../config/env');
const { getAuditContext } = require('../middlewares/auditContext.middleware');

const LEVELS = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

const ACTIVE_LEVEL = LEVELS[String(LOG_LEVEL || 'info').toLowerCase()] ?? LEVELS.info;

const REDACT_KEY_REGEX =
  /^(password|currentPassword|newPassword|master_?password|secret|jwt_?secret|token|access_token|refresh_token|refreshToken|code_hash|token_hash|authorization|cookie|set-cookie|handoff_?code|code|mongo_?uri|mongodb_?uri)$/i;

function maskString(str) {
  if (typeof str !== 'string') return str;
  return str
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
    .replace(/mongodb(\+srv)?:\/\/[^@\s]+@/gi, 'mongodb$1://[REDACTED]@');
}

function redact(value, depth = 0) {
  if (value === null || value === undefined) return value;
  if (depth > 6) return '[TRUNCATED]';
  if (typeof value === 'string') return maskString(value);
  if (typeof value !== 'object') return value;
  if (value instanceof Date) return value.toISOString();
  if (value instanceof Error) {
    return {
      name: value.name,
      message: maskString(value.message),
      ...(NODE_ENV !== 'production' && value.stack ? { stack: maskString(value.stack) } : {}),
    };
  }
  if (Array.isArray(value)) {
    return value.map((item) => redact(item, depth + 1));
  }
  const out = {};
  for (const [k, v] of Object.entries(value)) {
    if (REDACT_KEY_REGEX.test(k)) {
      out[k] = '[REDACTED]';
    } else {
      out[k] = redact(v, depth + 1);
    }
  }
  return out;
}

function emit(levelName, metaOrMsg, maybeMsg) {
  const numeric = LEVELS[levelName] ?? LEVELS.info;
  if (numeric < ACTIVE_LEVEL) return;

  let meta = {};
  let msg = '';
  if (typeof metaOrMsg === 'string') {
    msg = metaOrMsg;
  } else if (metaOrMsg && typeof metaOrMsg === 'object') {
    meta = metaOrMsg;
    msg = typeof maybeMsg === 'string' ? maybeMsg : '';
  }

  const ctx = getAuditContext();
  const entry = {
    timestamp: new Date().toISOString(),
    level: levelName,
    service: 'auth-service',
    ...(NODE_ENV ? { env: NODE_ENV } : {}),
    ...(ctx.request_id ? { request_id: ctx.request_id } : {}),
    ...(ctx.actor_id ? { actor_id: ctx.actor_id } : {}),
    ...(ctx.ip_address ? { ip_address: ctx.ip_address } : {}),
    ...(ctx.client_app ? { client_app: ctx.client_app } : {}),
    ...redact(meta),
    ...(msg ? { msg: maskString(msg) } : {}),
  };

  const line = JSON.stringify(entry);
  if (numeric >= LEVELS.error) {
    process.stderr.write(`${line}\n`);
  } else {
    process.stdout.write(`${line}\n`);
  }
}

const logger = {
  debug: (metaOrMsg, msg) => emit('debug', metaOrMsg, msg),
  info: (metaOrMsg, msg) => emit('info', metaOrMsg, msg),
  warn: (metaOrMsg, msg) => emit('warn', metaOrMsg, msg),
  error: (metaOrMsg, msg) => emit('error', metaOrMsg, msg),
};

function httpAccessLogger(req, res, next) {
  const start = process.hrtime.bigint();
  const path = req.originalUrl ? req.originalUrl.split('?')[0] : req.path;

  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - start) / 1e6;
    const status = res.statusCode;
    const isHealth = path === '/health' || path === '/api/health';

    let level = 'info';
    if (status >= 500) level = 'error';
    else if (status >= 400) level = 'warn';
    else if (isHealth) level = 'debug';

    logger[level](
      {
        event: 'http.request',
        method: req.method,
        path,
        status,
        duration_ms: Math.round(durationMs * 100) / 100,
        origin: req.headers?.origin || undefined,
      },
      `${req.method} ${path} ${status}`
    );
  });

  next();
}

module.exports = {
  logger,
  httpAccessLogger,
  redact,
};
