/**
 * @fileoverview CORS options: allowlist from CORS_ORIGINS and NEXT_PUBLIC_* URLs; deny unknown origins.
 * Never throws (a thrown Error becomes Express 500 on preflight).
 * @module config/cors
 */
const { logger } = require('../utils/logger');
const isProd = String(process.env.NODE_ENV || '').toLowerCase() === 'production';

// Matches localhost, loopback, and private LAN IP addresses (RFC 1918 & link-local)
const LOCAL_OR_LAN_ORIGIN_REGEX =
  /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\]|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|169\.254\.\d{1,3}\.\d{1,3})(:\d+)?$/i;

const localDevOrigins = [
  'http://localhost:3000',
  'http://localhost:7002',
  'http://localhost:7004',
  'http://localhost:7008',
  'http://localhost:7010',
  'http://localhost:7013',
  'http://localhost:7015',
  'http://localhost:7016',
  'http://127.0.0.1:3000',
  'http://127.0.0.1:7002',
  'http://127.0.0.1:7004',
  'http://127.0.0.1:7008',
  'http://127.0.0.1:7010',
  'http://127.0.0.1:7013',
  'http://127.0.0.1:7015',
  'http://127.0.0.1:7016',
];

const PUBLIC_URL_KEYS = [
  'NEXT_PUBLIC_APP_URL',
  'NEXT_PUBLIC_OPMS_URL',
  'NEXT_PUBLIC_USER_MANAGER_URL',
  'NEXT_PUBLIC_WORK_PLANNER_URL',
  'NEXT_PUBLIC_LEAD_MANAGER_URL',
  'NEXT_PUBLIC_EXPENSE_URL',
  'NEXT_PUBLIC_SITE_URL',
  'APP_LOGIN_URL',
  'LEAD_MANAGER_PUBLIC_URL',
];

function originFromUrl(raw) {
  const value = String(raw || '').trim();
  if (!value) return null;
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

function configuredOrigins() {
  const raw = String(process.env.CORS_ORIGINS || process.env.CORS_ORIGIN || '').trim();
  if (raw === '*') return ['*'];
  return raw
    .split(',')
    .map((s) => {
      const trimmed = s.trim();
      if (!trimmed) return '';
      if (trimmed === '*') return '*';
      return originFromUrl(trimmed) || trimmed.replace(/\/+$/, '');
    })
    .filter(Boolean);
}

function originsFromPublicUrls() {
  const out = [];
  for (const key of PUBLIC_URL_KEYS) {
    const origin = originFromUrl(process.env[key]);
    if (origin) out.push(origin);
  }
  return out;
}

function allowedOrigins() {
  const fromEnv = configuredOrigins();
  const fromPublic = originsFromPublicUrls();
  const merged = [...new Set([...fromEnv, ...fromPublic])];

  // Compose often runs NODE_ENV=production while browsers use localhost:* ports
  const allowLocalhost =
    !isProd ||
    process.env.CORS_ALLOW_LOCALHOST === '1' ||
    process.env.CORS_ALLOW_LOCALHOST === 'true' ||
    merged.length === 0 ||
    merged.some((o) => /localhost|127\.0\.0\.1/i.test(o));

  if (allowLocalhost) {
    return [...new Set([...localDevOrigins, ...merged])];
  }
  return merged;
}

let warnedEmpty = false;

module.exports = {
  origin(origin, callback) {
    // Non-browser / same-origin tools (curl, server-to-server) send no Origin
    if (!origin) return callback(null, true);

    // Always allow localhost / 127.0.0.1 / private LAN IP origins on any port for micro-frontends and local/LAN testing
    if (LOCAL_OR_LAN_ORIGIN_REGEX.test(origin)) {
      return callback(null, true);
    }

    const allowed = allowedOrigins();
    if (allowed.includes('*')) {
      return callback(null, true);
    }

    if (allowed.length === 0) {
      if (!warnedEmpty) {
        warnedEmpty = true;
        logger.warn(
          { event: 'security.cors_empty_allowlist' },
          'No CORS_ORIGINS / NEXT_PUBLIC_* origins configured; denying browser Origin headers'
        );
      }
      logger.warn({ event: 'security.cors_rejected', origin }, 'CORS origin denied (empty allowlist)');
      return callback(null, false);
    }

    const normalizedOrigin = originFromUrl(origin) || origin.replace(/\/+$/, '');
    if (allowed.includes(origin) || allowed.includes(normalizedOrigin)) {
      return callback(null, true);
    }
    logger.warn({ event: 'security.cors_rejected', origin }, 'CORS origin denied');
    return callback(null, false);
  },
  credentials: true,
  methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
  allowedHeaders: [
    'Content-Type',
    'Authorization',
    'X-Requested-With',
    'Accept',
    'Origin',
    'Cache-Control',
    'Pragma',
    'X-Request-Id',
    'X-Correlation-Id',
    'X-Client-App',
  ],
  exposedHeaders: ['X-Request-Id'],
  maxAge: 600,
};
