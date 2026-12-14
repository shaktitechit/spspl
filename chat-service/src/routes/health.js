const express = require('express');
const mongoose = require('mongoose');
const { getRedisClient } = require('../config/redis');

const router = express.Router();

router.get('/', async (_req, res) => {
  const mongoReady = mongoose.connection.readyState === 1;
  let redisReady = false;
  try {
    const pong = await getRedisClient().ping();
    redisReady = pong === 'PONG';
  } catch (_err) {
    redisReady = false;
  }

  const healthy = mongoReady && redisReady;
  res.status(healthy ? 200 : 503).json({
    status: healthy ? 'ok' : 'degraded',
    service: 'chat-service',
    mongo: mongoReady ? 'connected' : 'disconnected',
    redis: redisReady ? 'connected' : 'disconnected',
  });
});

module.exports = router;
