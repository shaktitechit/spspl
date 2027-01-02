const mongoose = require('mongoose');
const app = require('./app');
const { PORT, MONGODB_URI, MONGODB_LOOKUP_FAMILY } = require('./config/env');
const { getRedisClient, closeRedis } = require('./config/redis');
const { logger } = require('./config/logger');
const { startChatGrpc } = require('./grpc/chatGrpcServer');

async function startServer() {
  try {
    if (!MONGODB_URI) {
      throw new Error('MONGODB_URI is required');
    }

    const opts = {};
    if (MONGODB_LOOKUP_FAMILY) opts.family = MONGODB_LOOKUP_FAMILY;
    await mongoose.connect(MONGODB_URI, opts);
    logger.info('Connected to MongoDB');

    getRedisClient();
    logger.info('Redis client initialized');

    const serverPort = PORT || 7017;
    const server = app.listen(serverPort, () => {
      logger.info(`chat-service running on port ${serverPort}`);
    });

    await startChatGrpc();

    const gracefulShutdown = (signal) => {
      logger.info(`Received ${signal}, shutting down chat-service gracefully...`);
      server.close(async () => {
        await closeRedis();
        await mongoose.connection.close(false);
        logger.info('Connections closed. Exiting.');
        process.exit(0);
      });
    };

    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));
  } catch (err) {
    logger.error('Failed to start chat-service:', err);
    process.exit(1);
  }
}

startServer();
