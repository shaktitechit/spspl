/**
 * @fileoverview Shared Redis client for auth-service with COMPOSE_PROJECT_NAME key prefixing
 * and graceful fallback when REDIS_URL is not configured or temporarily unreachable.
 * @module config/redis
 */
const Redis = require('ioredis');
const { REDIS_URL, REDIS_KEY_PREFIX } = require('./env');
const { logger } = require('../utils/logger');

let client = null;
let ready = false;

function prefixedKey(key) {
  return `${REDIS_KEY_PREFIX}${key}`;
}

function getRedisClient() {
  if (client) return client;
  if (!REDIS_URL) return null;

  client = new Redis(REDIS_URL, {
    maxRetriesPerRequest: 2,
    enableReadyCheck: true,
    lazyConnect: false,
    retryStrategy(times) {
      return Math.min(times * 250, 5000);
    },
  });

  client.on('ready', () => {
    ready = true;
    logger.info({ prefix: REDIS_KEY_PREFIX }, 'Auth Redis connected');
  });

  client.on('error', (err) => {
    ready = false;
    logger.warn({ err: err?.message }, 'Auth Redis error');
  });

  client.on('close', () => {
    ready = false;
  });

  return client;
}

function isRedisReady() {
  return Boolean(client && ready);
}

async function redisGetJson(key) {
  const r = getRedisClient();
  if (!r || !ready) return null;
  try {
    const raw = await r.get(prefixedKey(key));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

async function redisSetJson(key, value, ttlMs) {
  const r = getRedisClient();
  if (!r || !ready) return false;
  try {
    await r.set(prefixedKey(key), JSON.stringify(value), 'PX', Math.max(1000, ttlMs));
    return true;
  } catch {
    return false;
  }
}

async function redisSetFlag(key, value, ttlMs) {
  const r = getRedisClient();
  if (!r || !ready) return false;
  try {
    if (ttlMs && ttlMs > 0) {
      await r.set(prefixedKey(key), String(value), 'PX', ttlMs);
    } else {
      await r.set(prefixedKey(key), String(value));
    }
    return true;
  } catch {
    return false;
  }
}

async function redisGetString(key) {
  const r = getRedisClient();
  if (!r || !ready) return null;
  try {
    return await r.get(prefixedKey(key));
  } catch {
    return null;
  }
}

/**
 * Returns the latest Unix timestamp (seconds) before which tokens are revoked,
 * checking both global (`revoked_before:all`) and per-user (`revoked_before:user:<id>`).
 */
async function getRevokedBeforeSeconds(userId) {
  const r = getRedisClient();
  if (!r || !ready) return 0;
  try {
    const keys = [prefixedKey('revoked_before:all')];
    if (userId) keys.push(prefixedKey(`revoked_before:user:${String(userId)}`));
    const values = await r.mget(...keys);
    let maxTs = 0;
    for (const v of values) {
      const n = Number(v);
      if (Number.isFinite(n) && n > maxTs) maxTs = n;
    }
    return maxTs;
  } catch {
    return 0;
  }
}

/**
 * Marks all access tokens issued before `now` for a user as revoked in Redis.
 * TTL defaults to 24h (well above access token lifetime).
 */
async function revokeUserAccessTokens(userId, ttlSeconds = 24 * 60 * 60) {
  if (!userId) return false;
  const nowSec = Math.floor(Date.now() / 1000);
  const r = getRedisClient();
  if (!r || !ready) return false;
  try {
    await r.set(
      prefixedKey(`revoked_before:user:${String(userId)}`),
      String(nowSec),
      'EX',
      Math.max(60, ttlSeconds),
    );
    return true;
  } catch {
    return false;
  }
}

/**
 * Marks all access tokens issued before `now` for ALL users as revoked in Redis.
 */
async function revokeAllAccessTokens(ttlSeconds = 24 * 60 * 60) {
  const nowSec = Math.floor(Date.now() / 1000);
  const r = getRedisClient();
  if (!r || !ready) return false;
  try {
    await r.set(
      prefixedKey('revoked_before:all'),
      String(nowSec),
      'EX',
      Math.max(60, ttlSeconds),
    );
    return true;
  } catch {
    return false;
  }
}

module.exports = {
  prefixedKey,
  getRedisClient,
  isRedisReady,
  redisGetJson,
  redisSetJson,
  redisSetFlag,
  redisGetString,
  getRevokedBeforeSeconds,
  revokeUserAccessTokens,
  revokeAllAccessTokens,
};
