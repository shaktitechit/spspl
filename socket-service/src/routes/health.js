const express = require('express');
const { getRedisClients } = require('../config/redis');

const router = express.Router();

router.get('/', async (_req, res) => {
  let redisReady = false;
  try {
    const { stateClient } = getRedisClients();
    const pong = await stateClient.ping();
    redisReady = pong === 'PONG';
  } catch (_err) {
    redisReady = false;
  }

  res.status(redisReady ? 200 : 503).json({
    status: redisReady ? 'ok' : 'degraded',
    service: 'socket-service',
    redis: redisReady ? 'connected' : 'disconnected',
  });
});

module.exports = router;
