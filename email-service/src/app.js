/**
 * @fileoverview Express application definition for email-service.
 * @module app
 */
const express = require('express');
const cors = require('cors');
const corsOptions = require('./config/cors');
const { JSON_BODY_LIMIT } = require('./config/env');
const { authMiddleware } = require('./middlewares/auth.middleware');
const { errorMiddleware } = require('./middlewares/error.middleware');
const { notFound } = require('./middlewares/notFound.middleware');

const directoryRoutes = require('./modules/directory/directory.routes');
const emailRoutes = require('./modules/emails/email.routes');

const app = express();

app.use(cors(corsOptions));
app.use(express.json({ limit: JSON_BODY_LIMIT || '50mb' }));
app.use(express.urlencoded({ limit: JSON_BODY_LIMIT || '50mb', extended: true }));

app.use(authMiddleware);

app.get(['/health', '/api/health'], (_req, res) => {
  res.json({
    status: 'ok',
    service: 'email-service',
    timestamp: new Date().toISOString(),
  });
});

// Directory routes mounted before emailRoutes so /users, /aliases, /groups match before /:emailId/status
app.use('/api/emails', directoryRoutes);
app.use('/api/emails', emailRoutes);

app.use(notFound);
app.use(errorMiddleware);

module.exports = app;
