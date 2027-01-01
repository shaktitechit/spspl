/**
 * @fileoverview Revokes all active refresh tokens in MongoDB and sets the
 * COMPOSE_PROJECT_NAME-prefixed Redis global revocation timestamp.
 * Usage: node src/scripts/logoutAllUsers.js
 */
const mongoose = require('mongoose');
const { MONGO_URI, REDIS_KEY_PREFIX } = require('../config/env');
const { getRedisClient, revokeAllAccessTokens } = require('../config/redis');
const RefreshToken = require('../models/RefreshToken');

async function main() {
  if (!MONGO_URI) {
    throw new Error('MONGO_URI is required');
  }

  await mongoose.connect(MONGO_URI);
  const res = await RefreshToken.updateMany(
    { revoked_at: null },
    { $set: { revoked_at: new Date() } },
  );

  const redis = getRedisClient();
  let redisRevoked = false;
  if (redis) {
    await new Promise((resolve) => {
      if (redis.status === 'ready') return resolve();
      const t = setTimeout(resolve, 2000);
      redis.once('ready', () => {
        clearTimeout(t);
        resolve();
      });
    });
    redisRevoked = await revokeAllAccessTokens();
    await redis.quit().catch(() => {});
  }

  console.log(
    JSON.stringify({
      revokedRefreshTokens: res.modifiedCount,
      redisRevoked,
      redisKeyPrefix: REDIS_KEY_PREFIX,
    }),
  );
  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
