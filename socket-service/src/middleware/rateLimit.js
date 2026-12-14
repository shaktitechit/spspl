const { getRedisClients } = require('../config/redis');

/**
 * Sliding-window style counter in Redis: max `limit` events per `windowSeconds`.
 */
async function checkRateLimit(userId, action = 'msg', limit = 20, windowSeconds = 10) {
  const { stateClient } = getRedisClients();
  const key = `ratelimit:${action}:${userId}`;
  const count = await stateClient.incr(key);
  if (count === 1) {
    await stateClient.expire(key, windowSeconds);
  }
  return count <= limit;
}

module.exports = { checkRateLimit };
