const rateLimit = require('express-rate-limit');
const { recordAuditEvent } = require('../modules/audit/audit.service');
const { getRedisClient, isRedisReady, prefixedKey } = require('../config/redis');

const WINDOW_MS = 15 * 60 * 1000;

function createRedisRateLimitStore(prefixName) {
  return {
    async increment(key) {
      const r = getRedisClient();
      if (!r || !isRedisReady()) {
        return { totalHits: 1, resetTime: new Date(Date.now() + WINDOW_MS) };
      }
      const redisKey = prefixedKey(`rl:${prefixName}:${key}`);
      const count = await r.incr(redisKey);
      if (count === 1) {
        await r.pexpire(redisKey, WINDOW_MS);
      }
      const pttl = await r.pttl(redisKey);
      const resetTime = new Date(Date.now() + (pttl > 0 ? pttl : WINDOW_MS));
      return { totalHits: count, resetTime };
    },
    async decrement(key) {
      const r = getRedisClient();
      if (!r || !isRedisReady()) return;
      await r.decr(prefixedKey(`rl:${prefixName}:${key}`)).catch(() => {});
    },
    async resetKey(key) {
      const r = getRedisClient();
      if (!r || !isRedisReady()) return;
      await r.del(prefixedKey(`rl:${prefixName}:${key}`)).catch(() => {});
    },
  };
}

function clientIp(req) {
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

function makeRateLimitHandler(limiterName, messageObj) {
  return (req, res) => {
    const email = req.body?.email ? String(req.body.email).trim().toLowerCase() : null;
    recordAuditEvent({
      event: 'auth.rate_limited',
      outcome: 'blocked',
      actorEmail: email,
      reason: limiterName,
      metadata: { limiter: limiterName, path: req.originalUrl?.split('?')[0] || req.path },
    });
    res.status(429).json(messageObj);
  };
}

/** Blocks an IP for 15 minutes after too many login attempts (any email). */
const loginIpBlocker = rateLimit({
  windowMs: WINDOW_MS,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  store: createRedisRateLimitStore('login_ip'),
  handler: makeRateLimitHandler('login_ip', {
    success: false,
    message: 'Too many login attempts from this IP. Try again in 15 minutes.',
  }),
  keyGenerator: (req) => clientIp(req),
});

/** Per IP+email window (finer than IP-only; stops password spraying one account). */
const loginEmailRateLimiter = rateLimit({
  windowMs: WINDOW_MS,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  store: createRedisRateLimitStore('login_ip_email'),
  handler: makeRateLimitHandler('login_ip_email', {
    success: false,
    message: 'Too many login attempts. Try again in 15 minutes.',
  }),
  keyGenerator: (req) => {
    const email = String(req.body?.email || '')
      .trim()
      .toLowerCase();
    const ip = clientIp(req);
    return email ? `${ip}:${email}` : ip;
  },
});

const handoffExchangeRateLimiter = rateLimit({
  windowMs: WINDOW_MS,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  store: createRedisRateLimitStore('handoff'),
  handler: makeRateLimitHandler('handoff_exchange', {
    success: false,
    message: 'Too many handoff attempts. Try again in 15 minutes.',
  }),
});

const refreshRateLimiter = rateLimit({
  windowMs: WINDOW_MS,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  store: createRedisRateLimitStore('refresh'),
  handler: makeRateLimitHandler('refresh', {
    success: false,
    message: 'Too many refresh attempts. Try again in 15 minutes.',
  }),
  keyGenerator: (req) => clientIp(req),
});

module.exports = {
  loginIpBlocker,
  loginEmailRateLimiter,
  handoffExchangeRateLimiter,
  refreshRateLimiter,
};
