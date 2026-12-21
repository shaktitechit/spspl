/**
 * @fileoverview Per-user Redis rate limiter (per-minute & daily quotas) for Microsoft Graph mailboxes.
 * @module modules/emails/rateLimiter.service
 */
const { getRedis } = require('./graphClient.service');
const { MAILBOX_RATE_LIMIT_PER_MIN, MAILBOX_DAILY_LIMIT } = require('../../config/env');
const { ApiError } = require('../../utils/ApiError');

function getUtcDateKey(nowMs = Date.now()) {
  return new Date(nowMs).toISOString().slice(0, 10);
}

function getMinuteBucket(nowMs = Date.now()) {
  return Math.floor(nowMs / 60000);
}

/**
 * Non-incrementing check to reject requests early if a sender has already hit their daily limit.
 * @param {string} senderGraphId
 */
async function checkDailyLimit(senderGraphId) {
  if (!senderGraphId || MAILBOX_DAILY_LIMIT <= 0) return;
  try {
    const dayKey = `email_service:limit:day:${senderGraphId}:${getUtcDateKey()}`;
    const current = Number((await getRedis().get(dayKey)) || 0);
    if (current >= MAILBOX_DAILY_LIMIT) {
      throw new ApiError(
        429,
        `Daily sending limit (${MAILBOX_DAILY_LIMIT}) reached for sender mailbox.`,
        { senderGraphId, dailyLimit: MAILBOX_DAILY_LIMIT },
        'DAILY_LIMIT_EXCEEDED'
      );
    }
  } catch (err) {
    if (err instanceof ApiError) throw err;
    // Fail open if Redis is temporarily unreachable
  }
}

/**
 * Atomically checks and increments per-user minute and daily counters before calling Graph sendMail.
 * Throws RATE_LIMITED_MINUTE (with retryAfterSeconds) or DAILY_LIMIT_EXCEEDED if exceeded.
 * @param {string} senderGraphId
 */
async function consumeSenderQuota(senderGraphId) {
  if (!senderGraphId) return;
  const nowMs = Date.now();
  const redis = getRedis();

  // 1. Per-minute check
  if (MAILBOX_RATE_LIMIT_PER_MIN > 0) {
    try {
      const minKey = `email_service:limit:min:${senderGraphId}:${getMinuteBucket(nowMs)}`;
      const minCount = await redis.incr(minKey);
      if (minCount === 1) await redis.expire(minKey, 120);
      if (minCount > MAILBOX_RATE_LIMIT_PER_MIN) {
        const msIntoMin = nowMs % 60000;
        const retryAfterSeconds = Math.max(2, Math.ceil((60000 - msIntoMin) / 1000));
        const err = new ApiError(
          429,
          `Per-minute rate limit (${MAILBOX_RATE_LIMIT_PER_MIN}/min) reached for sender.`,
          { senderGraphId, perMinuteLimit: MAILBOX_RATE_LIMIT_PER_MIN, retryAfterSeconds },
          'RATE_LIMITED_MINUTE'
        );
        err.retryAfterSeconds = retryAfterSeconds;
        throw err;
      }
    } catch (err) {
      if (err instanceof ApiError) throw err;
    }
  }

  // 2. Daily check
  if (MAILBOX_DAILY_LIMIT > 0) {
    try {
      const dayKey = `email_service:limit:day:${senderGraphId}:${getUtcDateKey(nowMs)}`;
      const dayCount = await redis.incr(dayKey);
      if (dayCount === 1) await redis.expire(dayKey, 172800);
      if (dayCount > MAILBOX_DAILY_LIMIT) {
        throw new ApiError(
          429,
          `Daily sending limit (${MAILBOX_DAILY_LIMIT}/day) reached for sender.`,
          { senderGraphId, dailyLimit: MAILBOX_DAILY_LIMIT },
          'DAILY_LIMIT_EXCEEDED'
        );
      }
    } catch (err) {
      if (err instanceof ApiError) throw err;
    }
  }
}

module.exports = {
  checkDailyLimit,
  consumeSenderQuota,
  getUtcDateKey,
  getMinuteBucket,
};
