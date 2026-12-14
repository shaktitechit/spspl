const { getRedisClients } = require('../config/redis');

const ONLINE_TTL_SECONDS = 60;
const LAST_SEEN_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days

async function markSocketConnected(userId, socketId) {
  const { stateClient } = getRedisClients();
  const socketsKey = `presence:sockets:${userId}`;
  const onlineKey = `presence:online:${userId}`;
  const lastSeenKey = `presence:lastSeen:${userId}`;
  const now = new Date().toISOString();

  await stateClient.sadd(socketsKey, socketId);
  await stateClient.set(onlineKey, '1', 'EX', ONLINE_TTL_SECONDS);
  await stateClient.set(lastSeenKey, now, 'EX', LAST_SEEN_TTL_SECONDS);
  const count = await stateClient.scard(socketsKey);
  return { becameOnline: count === 1, activeCount: count, lastSeenAt: now };
}

async function markSocketDisconnected(userId, socketId) {
  const { stateClient } = getRedisClients();
  const socketsKey = `presence:sockets:${userId}`;
  const onlineKey = `presence:online:${userId}`;
  const lastSeenKey = `presence:lastSeen:${userId}`;
  const now = new Date().toISOString();

  await stateClient.srem(socketsKey, socketId);
  await stateClient.set(lastSeenKey, now, 'EX', LAST_SEEN_TTL_SECONDS);
  const remaining = await stateClient.scard(socketsKey);
  if (remaining === 0) {
    await stateClient.del(onlineKey);
  }
  return { becameOffline: remaining === 0, activeCount: remaining, lastSeenAt: now };
}

async function refreshHeartbeat(userId) {
  const { stateClient } = getRedisClients();
  const now = new Date().toISOString();
  await Promise.all([
    stateClient.set(`presence:online:${userId}`, '1', 'EX', ONLINE_TTL_SECONDS),
    stateClient.set(`presence:lastSeen:${userId}`, now, 'EX', LAST_SEEN_TTL_SECONDS),
  ]);
}

async function queryStatuses(userIds = []) {
  const { stateClient } = getRedisClients();
  if (!Array.isArray(userIds) || userIds.length === 0) return {};

  const uniqueIds = Array.from(new Set(userIds.map(String))).slice(0, 200);
  const onlineKeys = uniqueIds.map((id) => `presence:online:${id}`);
  const lastSeenKeys = uniqueIds.map((id) => `presence:lastSeen:${id}`);

  const [onlineValues, lastSeenValues] = await Promise.all([
    stateClient.mget(onlineKeys),
    stateClient.mget(lastSeenKeys),
  ]);

  const statuses = {};
  uniqueIds.forEach((id, idx) => {
    statuses[id] = {
      status: onlineValues[idx] ? 'online' : 'offline',
      lastSeenAt: lastSeenValues[idx] || null,
    };
  });
  return statuses;
}

module.exports = {
  markSocketConnected,
  markSocketDisconnected,
  refreshHeartbeat,
  queryStatuses,
};
