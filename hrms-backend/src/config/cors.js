/**
 * @fileoverview CORS options: allowlist from CORS_ORIGINS; deny unknown origins.
 * Never throws (a thrown Error becomes Express 500 on preflight).
 * @module config/cors
 */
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
  'http://localhost:7022',
  'http://127.0.0.1:3000',
  'http://127.0.0.1:7002',
  'http://127.0.0.1:7004',
  'http://127.0.0.1:7008',
  'http://127.0.0.1:7010',
  'http://127.0.0.1:7013',
  'http://127.0.0.1:7015',
  'http://127.0.0.1:7016',
  'http://127.0.0.1:7022',
];

const PUBLIC_URL_KEYS = [
  'NEXT_PUBLIC_APP_URL',
  'NEXT_PUBLIC_OPMS_URL',
  'NEXT_PUBLIC_USER_MANAGER_URL',
  'NEXT_PUBLIC_WORK_PLANNER_URL',
  'NEXT_PUBLIC_LEAD_MANAGER_URL',
  'NEXT_PUBLIC_EXPENSE_URL',
  'NEXT_PUBLIC_HRMS_URL',
  'APP_LOGIN_URL',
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
    .map((s) => s.trim())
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

module.exports = {
  origin(origin, callback) {
    if (!origin) return callback(null, true);

    if (LOCAL_OR_LAN_ORIGIN_REGEX.test(origin)) {
      return callback(null, true);
    }

    const list = allowedOrigins();
    if (list.includes('*') || list.includes(origin)) {
      return callback(null, true);
    }

    return callback(null, false);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'x-access-token'],
  optionsSuccessStatus: 204,
};
