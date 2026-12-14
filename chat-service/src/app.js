const express = require('express');
const cors = require('cors');
const { CORS_ORIGIN, JSON_BODY_LIMIT } = require('./config/env');
const { authMiddleware } = require('./middleware/auth');
const healthRoutes = require('./routes/health');
const conversationRoutes = require('./routes/conversations');
const messageRoutes = require('./routes/messages');
const fileRoutes = require('./routes/files');
const internalRoutes = require('./routes/internal');
const { logger } = require('./config/logger');

const app = express();

app.use(
  cors({
    origin: CORS_ORIGIN === '*' ? true : CORS_ORIGIN.split(',').map((s) => s.trim()),
    credentials: true,
  })
);
app.use(express.json({ limit: JSON_BODY_LIMIT }));
app.use(authMiddleware);

app.use('/health', healthRoutes);
app.use('/api/chat/conversations', conversationRoutes);
app.use('/api/chat/messages', messageRoutes);
app.use('/api/chat/files', fileRoutes);
app.use('/internal/chat', internalRoutes);

app.use((err, _req, res, _next) => {
  const status = err.statusCode || 500;
  if (status >= 500) {
    logger.error(err);
  }
  res.status(status).json({
    error: err.message || 'Internal Server Error',
  });
});

module.exports = app;
