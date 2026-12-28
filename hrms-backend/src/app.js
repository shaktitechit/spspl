/**
 * @fileoverview Express App Setup for hrms-backend.
 * @module app
 */
const express = require('express');
const cors = require('cors');
const axios = require('axios');
const corsOptions = require('./config/cors');
const { JSON_BODY_LIMIT, AUTH_SERVICE_URL } = require('./config/env');
const { auditContextMiddleware } = require('./middlewares/auditContext.middleware');
const { authMiddleware, requireAuth } = require('./middlewares/auth.middleware');
const { requireHrmsAccess } = require('./middlewares/hrmsAuth.middleware');
const { errorMiddleware } = require('./middlewares/error.middleware');
const { notFound } = require('./middlewares/notFound.middleware');
const { proxyToNotificationService } = require('./utils/proxyToNotificationService');
const { UPLOAD_DIR } = require('./utils/fileStorage');
const authRoutes = require('./modules/auth/auth.routes');
const hrmsRoutes = require('./modules/hrms/hrms.routes');
const employeeAttendanceRoutes = require('./modules/employeeAttendance/employeeAttendance.routes');

const app = express();

app.use(cors(corsOptions));
app.use(express.json({ limit: JSON_BODY_LIMIT || '15mb' }));
app.use(express.urlencoded({ limit: JSON_BODY_LIMIT || '15mb', extended: true }));

app.use(auditContextMiddleware);
app.use(authMiddleware);

app.get(['/health', '/api/health'], (_req, res) => {
  res.json({ status: 'ok', service: 'hrms-backend', timestamp: new Date().toISOString() });
});

app.get(['/api/company-info', '/api/company-info/'], async (_req, res) => {
  try {
    const targetUrl = `${(AUTH_SERVICE_URL || 'http://auth-service:7003').replace(/\/$/, '')}/api/company-info`;
    const resp = await axios.get(targetUrl, { timeout: 5000 });
    return res.status(resp.status).json(resp.data);
  } catch {
    return res.status(502).json({ success: false, message: 'auth-service unreachable' });
  }
});

app.use('/uploads', express.static(UPLOAD_DIR));
app.use('/api/hrms/uploads', express.static(UPLOAD_DIR));
app.use('/api/auth', authRoutes);
app.use('/api/hrms', hrmsRoutes);
app.use('/api/employee-attendance', employeeAttendanceRoutes);
app.use('/api/notifications', requireAuth, requireHrmsAccess, proxyToNotificationService);
app.use('/api/push', requireAuth, requireHrmsAccess, proxyToNotificationService);

app.use(notFound);
app.use(errorMiddleware);

module.exports = app;
