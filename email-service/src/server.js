/**
 * @fileoverview Server bootstrap for email-service.
 * @module server
 */
const mongoose = require('mongoose');
const app = require('./app');
const { PORT, MONGODB_URI, MONGODB_LOOKUP_FAMILY } = require('./config/env');
const workers = require('./workers');
const { logger } = require('./config/logger');
const { startEmailGrpc } = require('./grpc/emailGrpcServer');

async function startServer() {
  try {
    const opts = {};
    if (MONGODB_LOOKUP_FAMILY) opts.family = MONGODB_LOOKUP_FAMILY;
    await mongoose.connect(MONGODB_URI, opts);
    logger.info('Connected to MongoDB');

    try {
      await workers.startAll();
    } catch (workerErr) {
      logger.warn(`Could not start workers immediately: ${workerErr.message}`);
    }

    const serverPort = PORT || 7023;
    const server = app.listen(serverPort, () => {
      logger.info(`email-service running on port ${serverPort}`);
    });

    await startEmailGrpc();

    const gracefulShutdown = async (signal) => {
      logger.info(`Received ${signal}, shutting down email-service gracefully...`);
      await workers.stopAll();
      server.close(() => {
        mongoose.connection.close(false).then(() => {
          logger.info('MongoDB connection closed. Exiting process.');
          process.exit(0);
        });
      });
    };

    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));
  } catch (err) {
    logger.error('Failed to start email-service server:', err);
    process.exit(1);
  }
}

startServer();
