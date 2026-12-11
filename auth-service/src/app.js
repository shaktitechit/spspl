const express = require('express');
const cookieParser = require('cookie-parser');
const cors = require('cors');
const swaggerUi = require('swagger-ui-express');
const { JSON_BODY_LIMIT } = require('./config/env');
const corsOptions = require('./config/cors');
const { spec: swaggerDocument } = require('./docs/swagger');
const { authMiddleware } = require('./middlewares/auth.middleware');
const authRoutes = require('./modules/auth/auth.routes');
const userRoutes = require('./modules/users/user.routes');
const companyInfoRoutes = require('./modules/companyInfo/companyInfo.routes');
const portalRoutes = require('./modules/portals/portal.routes');
const departmentRoutes = require('./modules/departments/department.routes');
const branchRoutes = require('./modules/branches/branch.routes');
const { proxyToNotificationService } = require('./utils/proxyToNotificationService');
const { ApiError } = require('./utils/ApiError');
const { auditContextMiddleware, getAuditContext } = require('./middlewares/auditContext.middleware');
const { logger, httpAccessLogger } = require('./utils/logger');
const auditRoutes = require('./modules/audit/audit.routes');

const app = express();

// Behind nginx / Docker published ports — needed for accurate rate-limit keys
app.set('trust proxy', 1);

app.use(auditContextMiddleware);
app.use(httpAccessLogger);

app.use(cors(corsOptions));
app.options('*', cors(corsOptions), (_req, res) => res.sendStatus(204));
app.use(cookieParser());
app.use(express.json({ limit: JSON_BODY_LIMIT || '15mb' }));
app.use(express.urlencoded({ limit: JSON_BODY_LIMIT || '15mb', extended: true }));

app.get(['/health', '/api/health'], (req, res) => {
  res.json({ status: 'ok', service: 'auth-service', timestamp: new Date().toISOString() });
});

app.get('/api-docs.json', (req, res) => {
  res.json(swaggerDocument);
});
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument));

// Notification service verifies the JWT independently; proxy before authMiddleware
// to avoid a redundant MongoDB user lookup on every poll / SSE connection.
app.use('/api/notifications', proxyToNotificationService);

app.use(authMiddleware);

app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/company-info', companyInfoRoutes);
app.use('/api/branches', branchRoutes);
app.use('/api/portals', portalRoutes);
app.use('/api/departments', departmentRoutes);
app.use('/api/audit-logs', auditRoutes);

// 404
app.use((req, res, next) => {
  next(new ApiError(404, 'Endpoint not found'));
});

// Error handling middleware
app.use((err, req, res, next) => {
  const statusCode = err.statusCode || 500;
  const message = err.message || 'Internal Server Error';
  const requestId = req.requestId || getAuditContext().request_id || null;

  if (statusCode >= 500) {
    logger.error({ event: 'http.unhandled_error', statusCode, err }, message);
  } else {
    logger.warn({ event: 'http.client_error', statusCode, message }, message);
  }

  res.status(statusCode).json({
    success: false,
    message,
    details: err.details || null,
    ...(requestId ? { requestId } : {}),
  });
});

module.exports = app;
