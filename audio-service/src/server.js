const express = require('express');
const cors = require('cors');
const { PORT, CORS_ORIGIN } = require('./config/env');
const healthRoutes = require('./routes/health');
const roomRoutes = require('./routes/rooms');
const { logger } = require('./config/logger');
const { startAudioGrpc } = require('./grpc/audioGrpcServer');

const app = express();
const corsOrigins =
  CORS_ORIGIN === '*' ? true : CORS_ORIGIN.split(',').map((s) => s.trim());

app.use(cors({ origin: corsOrigins, credentials: true }));
app.use(express.json());

app.use('/health', healthRoutes);
app.use('/api/audio/health', healthRoutes);
app.use('/api/audio/rooms', roomRoutes);

app.use((err, _req, res, _next) => {
  logger.error(err);
  res.status(err.statusCode || 500).json({ error: err.message || 'Internal Server Error' });
});

const serverPort = PORT || 7019;
const server = app.listen(serverPort, () => {
  logger.info(`audio-service (LiveKit) listening on port ${serverPort}`);
});

startAudioGrpc().catch((err) => {
  logger.error('Failed to start audio-service gRPC:', err);
});

const gracefulShutdown = (signal) => {
  logger.info(`Received ${signal}, shutting down audio-service...`);
  server.close(() => process.exit(0));
};

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));
