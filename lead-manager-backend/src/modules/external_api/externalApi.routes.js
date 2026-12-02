/**
 * @fileoverview Express Router for public External Lead Ingestion API (/api/v1/external/*).
 * Middleware order: Request Context -> Feature Flag -> Pre-Auth IP Rate Limit -> API Key Auth -> Per-Key Rate Limit -> JSON Payload Validation -> Controller.
 * @module modules/external_api/externalApi.routes
 */
const express = require('express');
const { EXTERNAL_API_ENABLED } = require('../../config/env');
const controller = require('./externalApi.controller');
const {
  requestContextMiddleware,
  requireJsonContentType,
} = require('./middlewares/requestContext.middleware');
const {
  ipRateLimitMiddleware,
  apiKeyRateLimitMiddleware,
} = require('./middlewares/rateLimit.middleware');
const { requireApiKey } = require('./middlewares/apiKeyAuth.middleware');
const {
  validateSingleLeadPayload,
  validateBatchLeadContainer,
} = require('./middlewares/validatePayload.middleware');

const router = express.Router();

// Global request ID & context
router.use(requestContextMiddleware);

// Feature flag check
router.use((req, res, next) => {
  if (String(EXTERNAL_API_ENABLED).toLowerCase() === 'false') {
    return res.status(503).json({
      success: false,
      code: 'EXTERNAL_API_DISABLED',
      message: 'External Lead Ingestion API is currently disabled',
      request_id: req.requestId,
    });
  }
  next();
});

// Public health check (no API key required)
router.get('/health', controller.healthCheck);

// Enforce stricter body size limits on public ingestion routes
const singleBodyGuard = (req, res, next) => {
  const len = Number(req.headers['content-length'] || 0);
  if (len > 256 * 1024) {
    return res.status(413).json({
      success: false,
      code: 'PAYLOAD_TOO_LARGE',
      message: 'Single lead payload exceeds maximum allowed size of 256KB',
      request_id: req.requestId,
    });
  }
  next();
};

const batchBodyGuard = (req, res, next) => {
  const len = Number(req.headers['content-length'] || 0);
  if (len > 2 * 1024 * 1024) {
    return res.status(413).json({
      success: false,
      code: 'PAYLOAD_TOO_LARGE',
      message: 'Batch payload exceeds maximum allowed size of 2MB',
      request_id: req.requestId,
    });
  }
  next();
};

/* --- Single Lead Ingestion --- */
router.post(
  '/leads',
  singleBodyGuard,
  requireJsonContentType,
  ipRateLimitMiddleware,
  requireApiKey('leads:write'),
  apiKeyRateLimitMiddleware,
  validateSingleLeadPayload,
  controller.ingestSingleLead
);

/* --- Batch Lead Ingestion --- */
router.post(
  '/leads/batch',
  batchBodyGuard,
  requireJsonContentType,
  ipRateLimitMiddleware,
  requireApiKey('leads:batch_write'),
  apiKeyRateLimitMiddleware,
  validateBatchLeadContainer,
  controller.ingestBatchLeads
);

/* --- Scoped Lead Status Lookup --- */
router.get(
  '/leads/:ref',
  ipRateLimitMiddleware,
  requireApiKey('leads:read_status'),
  apiKeyRateLimitMiddleware,
  controller.getLeadStatus
);

module.exports = router;
