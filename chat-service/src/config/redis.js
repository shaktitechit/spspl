const Redis = require('ioredis');
const { Queue } = require('bullmq');
const { REDIS_URL } = require('./env');
const { logger } = require('./logger');

let redisClient = null;
let offlineNotificationQueue = null;

function getBullPrefix() {
  const projectPrefix = (
    process.env.COMPOSE_PROJECT_NAME ||
    process.env.CACHE_KEY_PREFIX ||
    ''
  ).trim();
  return projectPrefix ? `${projectPrefix.replace(/[^a-zA-Z0-9_-]/g, '_')}:bull` : 'bull';
}

function getRedisClient() {
  if (!redisClient) {
    redisClient = new Redis(REDIS_URL, {
      maxRetriesPerRequest: null,
      enableReadyCheck: true,
    });
    redisClient.on('error', (err) => {
      logger.error('Redis error:', err.message);
    });
  }
  return redisClient;
}

function getOfflineNotificationQueue() {
  if (!offlineNotificationQueue) {
    offlineNotificationQueue = new Queue('chat-offline-notifications', {
      connection: getRedisClient(),
      prefix: getBullPrefix(),
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 2000 },
        removeOnComplete: 500,
        removeOnFail: 1000,
      },
    });
  }
  return offlineNotificationQueue;
}

async function closeRedis() {
  if (offlineNotificationQueue) {
    await offlineNotificationQueue.close().catch(() => {});
    offlineNotificationQueue = null;
  }
  if (redisClient) {
    await redisClient.quit().catch(() => {});
    redisClient = null;
  }
}

module.exports = {
  getRedisClient,
  getOfflineNotificationQueue,
  closeRedis,
};
