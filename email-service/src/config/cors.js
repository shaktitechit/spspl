/**
 * @fileoverview CORS options for email-service.
 * @module config/cors
 */
const isProd = String(process.env.NODE_ENV || '').toLowerCase() === 'production';

const LOCAL_OR_LAN_ORIGIN_REGEX =
  /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\]|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|169\.254\.\d{1,3}\.\d{1,3})(:\d+)?$/i;

function configuredOrigins() {
  const raw = String(process.env.CORS_ORIGINS || process.env.CORS_ORIGIN || '').trim();
  if (raw === '*') return ['*'];
  return raw.split(',').map((s) => s.trim()).filter(Boolean);
}

const allowedSet = new Set(configuredOrigins());

module.exports = {
  origin(origin, callback) {
    if (!origin) return callback(null, true);
    if (allowedSet.has('*') || allowedSet.has(origin)) return callback(null, true);
    if (!isProd && LOCAL_OR_LAN_ORIGIN_REGEX.test(origin)) return callback(null, true);
    return callback(null, false);
  },
  credentials: true,
};
