const Redis = require('ioredis');
const { REDIS_URL } = require('./env');
const { logger } = require('./logger');

let pubClient = null;
let subClient = null;
let stateClient = null;

function createRedisClient(name) {
  const client = new Redis(REDIS_URL, {
    maxRetriesPerRequest: null,
    enableReadyCheck: true,
  });
  client.on('error', (err) => {
    logger.error(`Redis (${name}) error:`, err.message);
  });
  return client;
}

function getRedisClients() {
  if (!pubClient) pubClient = createRedisClient('pub');
  if (!subClient) subClient = createRedisClient('sub');
  if (!stateClient) stateClient = createRedisClient('state');
  return { pubClient, subClient, stateClient };
}

async function closeRedisClients() {
  const clients = [pubClient, subClient, stateClient].filter(Boolean);
  await Promise.all(clients.map((c) => c.quit().catch(() => {})));
  pubClient = null;
  subClient = null;
  stateClient = null;
}

module.exports = {
  getRedisClients,
  closeRedisClients,
};
