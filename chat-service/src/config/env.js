require('dotenv').config();

function num(v, fallback) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

module.exports = {
  NODE_ENV: process.env.NODE_ENV || '',
  PORT: num(process.env.PORT, 7017),
  JWT_SECRET: process.env.JWT_SECRET || '',
  INTERNAL_API_KEY: process.env.INTERNAL_API_KEY || '',
  CORS_ORIGIN: process.env.CORS_ORIGIN || '*',
  JSON_BODY_LIMIT: process.env.JSON_BODY_LIMIT || '10mb',
  FILE_MANAGEMENT_API_URL: (process.env.FILE_MANAGEMENT_API_URL || '').replace(/\/+$/, ''),
  FILE_MANAGEMENT_API_KEY: process.env.FILE_MANAGEMENT_API_KEY || '',
  REDIS_URL: process.env.REDIS_URL || 'redis://redis:6379',
  MONGODB_URI:
    process.env.MONGODB_URI || process.env.MONGO_URI || process.env.DATABASE_URL || '',
  MONGODB_LOOKUP_FAMILY: (() => {
    const raw = process.env.MONGODB_LOOKUP_FAMILY;
    if (raw === undefined || raw === '') return 4;
    const s = String(raw).trim().toLowerCase();
    if (s === '0' || s === 'auto' || s === 'any') return undefined;
    if (s === '4' || s === 'ipv4') return 4;
    if (s === '6' || s === 'ipv6') return 6;
    const n = Number(s);
    if (n === 4 || n === 6) return n;
    return 4;
  })(),
};
