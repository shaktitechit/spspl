/**
 * @fileoverview Express App Setup for lead-manager-backend.
 * @module app
 */
const express = require('express');
const cors = require('cors');
const corsOptions = require('./config/cors');
const { JSON_BODY_LIMIT } = require('./config/env');
const { authMiddleware } = require('./middlewares/auth.middleware');
const { errorMiddleware } = require('./middlewares/error.middleware');
const { notFound } = require('./middlewares/notFound.middleware');

const leadRoutes = require('./modules/leads/lead.routes');
const leadMasterRoutes = require('./modules/leads/leadMaster.routes');
const quotationRoutes = require('./modules/quotations/quotation.routes');
const saleRoutes = require('./modules/sales/sale.routes');
const autoEmailRoutes = require('./modules/auto_emails/autoEmail.routes');
const attachmentRoutes = require('./modules/attachments/attachment.routes');
const termsAndConditionsRoutes = require('./modules/terms_and_conditions/terms_and_conditions.routes');
const catalogRoutes = require('./modules/catalogs/catalog.routes');
const teamRoutes = require('./modules/team/team.routes');
const leadUserRosterRoutes = require('./modules/users/user.routes');
const indiamartWebhookRoutes = require('./modules/webhooks/indiamart/indiamart.routes');
const indiamartPullRoutes = require('./modules/integrations/indiamart/indiamartPull.routes');
const externalApiRoutes = require('./modules/external_api/externalApi.routes');
const externalApiAdminRoutes = require('./modules/external_api/externalApiAdmin.routes');
const { proxyToAuthService } = require('./utils/proxyToAuthService');
const { proxyToMessageService } = require('./utils/proxyToMessageService');
const { proxyToNotificationService } = require('./utils/proxyToNotificationService');
const { proxyToOpmsBackend } = require('./utils/proxyToOpmsBackend');

const app = express();

// Trust first reverse proxy (Nginx) so req.ip reflects real client IP for rate-limiting & IP allowlists
app.set('trust proxy', 1);

app.use(cors(corsOptions));
app.use(express.json({ limit: JSON_BODY_LIMIT || '50mb' }));
app.use(express.urlencoded({ limit: JSON_BODY_LIMIT || '50mb', extended: true }));

const { auditContextMiddleware } = require('./middlewares/auditContext.middleware');
app.use(auditContextMiddleware);
app.use(authMiddleware);

app.get(['/health', '/api/health'], (req, res) => {
  res.json({ status: 'ok', service: 'lead-manager-backend', timestamp: new Date().toISOString() });
});

/* --- External Lead Ingestion API v1 (API Key Auth + Rate Limiting + Zod Validation) --- */
app.use('/api/v1/external', externalApiRoutes);

/* --- Admin-Only External API Key Management & Ingestion Logs --- */
app.use('/api/external-api', externalApiAdminRoutes);

/* --- IndiaMART Push Webhook Route --- */
app.use('/api/webhooks/indiamart', indiamartWebhookRoutes);
app.use('/indiamart', indiamartWebhookRoutes);

app.use('/api/users', leadUserRosterRoutes);
app.use('/api/users', proxyToAuthService);
app.use('/api/company-info', proxyToAuthService);
app.use('/api/branches', proxyToAuthService);

app.use('/api/leads', leadRoutes);
app.use('/api/team', teamRoutes);
app.use('/api/lead-masters', leadMasterRoutes);
app.use('/api/quotations', quotationRoutes);
app.use('/api/sales', saleRoutes);
app.use('/api/attachments', attachmentRoutes);
app.use('/attachments', attachmentRoutes);
app.use('/api/terms-and-conditions', termsAndConditionsRoutes);
app.use('/terms-and-conditions', termsAndConditionsRoutes);
app.use('/api/catalogs', catalogRoutes);
app.use('/catalogs', catalogRoutes);
app.use('/api/integrations/indiamart', indiamartPullRoutes);
app.use('/api/notifications', proxyToNotificationService);
app.use('/api/emails', proxyToMessageService);
app.use('/api/messages', proxyToMessageService);
app.use('/api/auto-emails', autoEmailRoutes);
app.use('/api/auto-emails', proxyToMessageService);
app.use('/api/communication', proxyToMessageService);
app.use('/api/settings', proxyToOpmsBackend);

app.use(notFound);
app.use(errorMiddleware);

module.exports = app;
