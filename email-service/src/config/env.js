/**
 * @fileoverview Configuration (env) for email-service.
 * @module config/env
 */
const path = require('path');
const fs = require('fs');

function loadEnvFile(filePath) {
  try {
    if (fs.existsSync(filePath)) {
      const content = fs.readFileSync(filePath, 'utf8');
      for (const line of content.split('\n')) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const eqIdx = trimmed.indexOf('=');
        if (eqIdx > 0) {
          const key = trimmed.slice(0, eqIdx).trim();
          let val = trimmed.slice(eqIdx + 1).trim();
          if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
            val = val.slice(1, -1);
          }
          if (process.env[key] === undefined) {
            process.env[key] = val;
          }
        }
      }
    }
  } catch (_e) {}
}

try {
  const dotenv = require('dotenv');
  dotenv.config({ path: path.resolve(__dirname, '../../../.env.docker') });
  dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
  dotenv.config({ path: path.resolve(__dirname, '../../.env.docker') });
  dotenv.config({ path: path.resolve(__dirname, '../../.env') });
  dotenv.config();
} catch (_err) {
  loadEnvFile(path.resolve(__dirname, '../../../.env.docker'));
  loadEnvFile(path.resolve(__dirname, '../../../.env'));
  loadEnvFile(path.resolve(__dirname, '../../.env.docker'));
  loadEnvFile(path.resolve(__dirname, '../../.env'));
  loadEnvFile(path.resolve(process.cwd(), '.env'));
}

function num(v, fallback) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

module.exports = {
  NODE_ENV: process.env.NODE_ENV || '',
  PORT: num(process.env.PORT || process.env.EMAIL_SERVICE_PORT, 7023),
  JSON_BODY_LIMIT: process.env.JSON_BODY_LIMIT || '50mb',
  INTERNAL_SERVICE_KEY: process.env.INTERNAL_SERVICE_KEY || '',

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
    return n === 4 || n === 6 ? n : 4;
  })(),

  REDIS_URL: process.env.REDIS_URL || '',

  MICROSOFT_GRAPH_TENANT_ID: process.env.MICROSOFT_GRAPH_TENANT_ID || '',
  MICROSOFT_GRAPH_CLIENT_ID: process.env.MICROSOFT_GRAPH_CLIENT_ID || '',
  MICROSOFT_GRAPH_CLIENT_SECRET: process.env.MICROSOFT_GRAPH_CLIENT_SECRET || '',

  EMAIL_SERVICE_PUBLIC_URL: (process.env.EMAIL_SERVICE_PUBLIC_URL || '').replace(/\/+$/, ''),
  GRAPH_WEBHOOK_CLIENT_SECRET: process.env.GRAPH_WEBHOOK_CLIENT_SECRET || 'opms-graph-webhook-secret',
  DIRECTORY_SYNC_CRON: process.env.DIRECTORY_SYNC_CRON || '*/15 * * * *',
  MAILBOX_RATE_LIMIT_PER_MIN: num(process.env.MAILBOX_RATE_LIMIT_PER_MIN, 25),
  MAILBOX_DAILY_LIMIT: num(process.env.MAILBOX_DAILY_LIMIT, 10000),
};
