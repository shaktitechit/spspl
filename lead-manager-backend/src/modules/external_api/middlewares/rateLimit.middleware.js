/**
 * @fileoverview Multi-tier atomic Redis Sliding-Window Rate Limiter with automatic in-memory fallback.
 * Supports pre-auth IP throttling, failed-auth brute-force lockout, and per-API-key multi-window quotas.
 * @module modules/external_api/middlewares/rateLimit.middleware
 */
const crypto = require('crypto');
const { redisClient, isRedisReady } = require('../../../config/redis');
const { logger } = require('../../../utils/logger');
const { REDIS_KEY_PREFIX, DEFAULT_RATE_LIMIT } = require('../externalApi.constants');
const { writeAuditLog } = require('./requestContext.middleware');
const { recordKeyUsage } = require('../externalApiKey.service');

/**
 * Atomic Lua sliding-window counter:
 * KEYS[1] = Redis ZSET key
 * ARGV[1] = nowMs
 * ARGV[2] = windowMs
 * ARGV[3] = limit
 * ARGV[4] = unique member id
 * Returns: { allowed (0|1), currentCount, retryAfterMs, resetEpochSec }
 */
const SLIDING_WINDOW_LUA = `
local key = KEYS[1]
local now = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local limit = tonumber(ARGV[3])
local member = ARGV[4]
local windowStart = now - window

redis.call('ZREMRANGEBYSCORE', key, '-inf', windowStart)
local count = redis.call('ZCARD', key)

if count >= limit then
  local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
  local oldestScore = now
  if oldest and #oldest >= 2 then
    oldestScore = tonumber(oldest[2])
  end
  local retryAfterMs = (oldestScore + window) - now
  if retryAfterMs < 1000 then retryAfterMs = 1000 end
  local resetSec = math.ceil((oldestScore + window) / 1000)
  return {0, count, retryAfterMs, resetSec}
end

redis.call('ZADD', key, now, member)
redis.call('PEXPIRE', key, window + 1000)
local resetSec = math.ceil((now + window) / 1000)
return {1, count + 1, 0, resetSec}
`;

// Automatic in-memory fallback store when Redis is unavailable
const memoryBuckets = new Map();
let lastPruneAt = Date.now();

function pruneMemoryBuckets(now) {
  if (now - lastPruneAt < 60_000 && memoryBuckets.size < 5000) return;
  lastPruneAt = now;
  for (const [k, entry] of memoryBuckets.entries()) {
    if (entry.expiresAt <= now) {
      memoryBuckets.delete(k);
    }
  }
}

function checkMemoryWindow(key, limit, windowMs) {
  const now = Date.now();
  pruneMemoryBuckets(now);

  const windowStart = now - windowMs;
  let entry = memoryBuckets.get(key);
  if (!entry) {
    entry = { timestamps: [], expiresAt: now + windowMs };
    memoryBuckets.set(key, entry);
  }

  entry.timestamps = entry.timestamps.filter((ts) => ts > windowStart);

  if (entry.timestamps.length >= limit) {
    const oldest = entry.timestamps[0] || now;
    const retryAfterMs = Math.max(oldest + windowMs - now, 1000);
    return {
      allowed: false,
      currentCount: entry.timestamps.length,
      limit,
      remaining: 0,
      retryAfterSec: Math.ceil(retryAfterMs / 1000),
      resetEpochSec: Math.ceil((oldest + windowMs) / 1000),
      backend: 'memory',
    };
  }

  entry.timestamps.push(now);
  entry.expiresAt = now + windowMs;
  return {
    allowed: true,
    currentCount: entry.timestamps.length,
    limit,
    remaining: Math.max(limit - entry.timestamps.length, 0),
    retryAfterSec: 0,
    resetEpochSec: Math.ceil((now + windowMs) / 1000),
    backend: 'memory',
  };
}

/**
 * Evaluates a single sliding window using Redis Lua (or memory fallback).
 */
async function consumeWindow(key, limit, windowMs, requestId = '') {
  const safeLimit = Math.max(Number(limit) || 1, 1);
  if (isRedisReady()) {
    try {
      const now = Date.now();
      const member = `${now}:${requestId || crypto.randomBytes(4).toString('hex')}`;
      const result = await redisClient.eval(
        SLIDING_WINDOW_LUA,
        1,
        key,
        String(now),
        String(windowMs),
        String(safeLimit),
        member
      );
      const allowed = Number(result[0]) === 1;
      const currentCount = Number(result[1]) || 0;
      const retryAfterMs = Number(result[2]) || 0;
      const resetEpochSec = Number(result[3]) || Math.ceil((now + windowMs) / 1000);

      return {
        allowed,
        currentCount,
        limit: safeLimit,
        remaining: Math.max(safeLimit - currentCount, 0),
        retryAfterSec: allowed ? 0 : Math.max(Math.ceil(retryAfterMs / 1000), 1),
        resetEpochSec,
        backend: 'redis',
      };
    } catch (err) {
      logger.warn(`[ExternalApi RateLimit] Redis EVAL failed, using in-memory fallback: ${err.message}`);
    }
  }

  return checkMemoryWindow(key, safeLimit, windowMs);
}

/**
 * Records a failed authentication attempt for an IP (for brute-force protection).
 */
async function recordFailedAuthAttempt(ipAddress, requestId = '') {
  if (!ipAddress) return;
  const key = `${REDIS_KEY_PREFIX}:rl:authfail:${ipAddress}`;
  const limit = Number(process.env.EXTERNAL_API_AUTH_FAIL_LIMIT_15M) || 20;
  await consumeWindow(key, limit, 15 * 60 * 1000, requestId);
}

/**
 * Checks whether an IP is currently locked out from excessive failed auth attempts.
 */
async function isIpAuthLocked(ipAddress) {
  if (!ipAddress) return { locked: false };
  const key = `${REDIS_KEY_PREFIX}:rl:authfail:${ipAddress}`;
  const limit = Number(process.env.EXTERNAL_API_AUTH_FAIL_LIMIT_15M) || 20;
  const windowMs = 15 * 60 * 1000;
  const now = Date.now();

  if (isRedisReady()) {
    try {
      await redisClient.zremrangebyscore(key, '-inf', now - windowMs);
      const count = await redisClient.zcard(key);
      if (count >= limit) {
        const oldest = await redisClient.zrange(key, 0, 0, 'WITHSCORES');
        const oldestTs = oldest && oldest.length >= 2 ? Number(oldest[1]) : now;
        const retryAfterSec = Math.max(Math.ceil((oldestTs + windowMs - now) / 1000), 1);
        return { locked: true, retryAfterSec };
      }
      return { locked: false };
    } catch {
      // fall through to memory check
    }
  }

  const entry = memoryBuckets.get(key);
  if (!entry) return { locked: false };
  const active = entry.timestamps.filter((ts) => ts > now - windowMs);
  if (active.length >= limit) {
    const retryAfterSec = Math.max(Math.ceil((active[0] + windowMs - now) / 1000), 1);
    return { locked: true, retryAfterSec };
  }
  return { locked: false };
}

/**
 * Layer 1: Pre-auth IP rate limiter + brute-force lockout guard.
 */
async function ipRateLimitMiddleware(req, res, next) {
  const ip = req.externalApiContext?.ipAddress || req.ip || 'unknown';
  const ipLimit = Number(process.env.EXTERNAL_API_IP_RATE_LIMIT_PER_MIN) || 120;

  // Check failed-auth lockout first
  const lockStatus = await isIpAuthLocked(ip);
  if (lockStatus.locked) {
    res.setHeader('Retry-After', String(lockStatus.retryAfterSec));
    void writeAuditLog(req, {
      status: 'RATE_LIMITED',
      http_status: 429,
      error_message: `IP temporarily locked due to repeated authentication failures. Retry after ${lockStatus.retryAfterSec}s.`,
    });
    return res.status(429).json({
      success: false,
      code: 'AUTH_RATE_LIMIT_EXCEEDED',
      message: `Too many failed authentication attempts from this IP. Retry after ${lockStatus.retryAfterSec}s.`,
      retry_after_seconds: lockStatus.retryAfterSec,
      request_id: req.requestId,
    });
  }

  const ipCheck = await consumeWindow(
    `${REDIS_KEY_PREFIX}:rl:ip:${ip}:min`,
    ipLimit,
    60 * 1000,
    req.requestId
  );

  if (!ipCheck.allowed) {
    res.setHeader('X-RateLimit-Limit', String(ipCheck.limit));
    res.setHeader('X-RateLimit-Remaining', '0');
    res.setHeader('X-RateLimit-Reset', String(ipCheck.resetEpochSec));
    res.setHeader('Retry-After', String(ipCheck.retryAfterSec));

    void writeAuditLog(req, {
      status: 'RATE_LIMITED',
      http_status: 429,
      error_message: `IP rate limit exceeded (${ipLimit} requests/minute)`,
    });

    return res.status(429).json({
      success: false,
      code: 'IP_RATE_LIMIT_EXCEEDED',
      message: `IP rate limit exceeded (${ipLimit} requests/minute). Retry after ${ipCheck.retryAfterSec}s.`,
      retry_after_seconds: ipCheck.retryAfterSec,
      window: 'minute',
      request_id: req.requestId,
    });
  }

  next();
}

/**
 * Layer 2: Per-API-key multi-window rate limiter (minute / hour / day).
 * Must run AFTER apiKeyAuthMiddleware so req.apiClient is populated.
 */
async function apiKeyRateLimitMiddleware(req, res, next) {
  const client = req.apiClient;
  if (!client?._id) return next();

  const limits = {
    requests_per_minute: client.rate_limit?.requests_per_minute || DEFAULT_RATE_LIMIT.requests_per_minute,
    requests_per_hour: client.rate_limit?.requests_per_hour || DEFAULT_RATE_LIMIT.requests_per_hour,
    requests_per_day: client.rate_limit?.requests_per_day || DEFAULT_RATE_LIMIT.requests_per_day,
  };

  const windows = [
    { name: 'minute', key: `${REDIS_KEY_PREFIX}:rl:key:${client._id}:min`, limit: limits.requests_per_minute, ms: 60 * 1000 },
    { name: 'hour', key: `${REDIS_KEY_PREFIX}:rl:key:${client._id}:hr`, limit: limits.requests_per_hour, ms: 60 * 60 * 1000 },
    { name: 'day', key: `${REDIS_KEY_PREFIX}:rl:key:${client._id}:day`, limit: limits.requests_per_day, ms: 24 * 60 * 60 * 1000 },
  ];

  let minuteResult = null;

  for (const w of windows) {
    const result = await consumeWindow(w.key, w.limit, w.ms, req.requestId);
    if (w.name === 'minute') minuteResult = result;

    if (!result.allowed) {
      res.setHeader('X-RateLimit-Limit', String(result.limit));
      res.setHeader('X-RateLimit-Remaining', '0');
      res.setHeader('X-RateLimit-Reset', String(result.resetEpochSec));
      res.setHeader('X-RateLimit-Window', w.name);
      res.setHeader('Retry-After', String(result.retryAfterSec));

      void recordKeyUsage(client._id, {
        ipAddress: req.externalApiContext?.ipAddress,
        errors: 1,
      });
      void writeAuditLog(req, {
        status: 'RATE_LIMITED',
        http_status: 429,
        error_message: `Rate limit exceeded for ${w.name} window (${result.limit} requests/${w.name})`,
      });

      return res.status(429).json({
        success: false,
        code: 'RATE_LIMIT_EXCEEDED',
        message: `Rate limit exceeded for ${w.name} window (${result.limit} requests/${w.name}). Retry after ${result.retryAfterSec}s.`,
        retry_after_seconds: result.retryAfterSec,
        window: w.name,
        request_id: req.requestId,
      });
    }
  }

  // Expose minute-window quota headers on allowed requests
  if (minuteResult) {
    res.setHeader('X-RateLimit-Limit', String(minuteResult.limit));
    res.setHeader('X-RateLimit-Remaining', String(minuteResult.remaining));
    res.setHeader('X-RateLimit-Reset', String(minuteResult.resetEpochSec));
  }

  next();
}

/**
 * Helper for tests to reset in-memory buckets cleanly.
 */
function _resetMemoryBuckets() {
  memoryBuckets.clear();
}

module.exports = {
  consumeWindow,
  recordFailedAuthAttempt,
  isIpAuthLocked,
  ipRateLimitMiddleware,
  apiKeyRateLimitMiddleware,
  _resetMemoryBuckets,
};
