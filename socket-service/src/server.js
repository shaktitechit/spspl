const http = require('http');
const express = require('express');
const cors = require('cors');
const { Server } = require('socket.io');
const { createAdapter } = require('@socket.io/redis-adapter');
const { PORT, CORS_ORIGIN, MAX_HTTP_BUFFER_SIZE } = require('./config/env');
const { getRedisClients, closeRedisClients } = require('./config/redis');
const {
  startDomainEventSubscriber,
  stopDomainEventSubscriber,
} = require('./services/domainEventSubscriber');
const { socketAuthMiddleware } = require('./middleware/socketAuth');
const { handleConnection } = require('./handlers/connection');
const healthRoutes = require('./routes/health');
const { logger } = require('./config/logger');
const { startSocketGrpc } = require('./grpc/socketGrpcServer');

async function startServer() {
  try {
    const app = express();
    const corsOrigins =
      CORS_ORIGIN === '*' ? true : CORS_ORIGIN.split(',').map((s) => s.trim());

    app.use(cors({ origin: corsOrigins, credentials: true }));
    app.use('/health', healthRoutes);

    const httpServer = http.createServer(app);
    const { pubClient, subClient } = getRedisClients();

    const io = new Server(httpServer, {
      path: '/socket.io/',
      maxHttpBufferSize: MAX_HTTP_BUFFER_SIZE,
      cors: {
        origin: corsOrigins,
        credentials: true,
      },
      adapter: createAdapter(pubClient, subClient),
    });

    io.use(socketAuthMiddleware);
    io.on('connection', (socket) => handleConnection(io, socket));
    startDomainEventSubscriber(io);

    const serverPort = PORT || 7018;
    httpServer.listen(serverPort, () => {
      logger.info(`socket-service listening on port ${serverPort}`);
    });

    await startSocketGrpc(io);

    const gracefulShutdown = (signal) => {
      logger.info(`Received ${signal}, shutting down socket-service gracefully...`);
      io.close(async () => {
        await stopDomainEventSubscriber();
        await closeRedisClients();
        httpServer.close(() => {
          logger.info('HTTP & Redis connections closed. Exiting.');
          process.exit(0);
        });
      });
    };

    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));
  } catch (err) {
    logger.error('Failed to start socket-service:', err);
    process.exit(1);
  }
}

startServer();
