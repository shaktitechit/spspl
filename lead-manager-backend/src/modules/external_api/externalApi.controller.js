/**
 * @fileoverview Express Controller for public External Lead Ingestion API (/api/v1/external/*).
 * @module modules/external_api/externalApi.controller
 */
const service = require('./externalApi.service');
const { recordKeyUsage } = require('./externalApiKey.service');
const { writeAuditLog } = require('./middlewares/requestContext.middleware');
const { logger } = require('../../utils/logger');

/**
 * Public liveness check endpoint.
 */
function healthCheck(req, res) {
  return res.json({
    success: true,
    status: 'ok',
    service: 'lead-manager-external-api',
    version: 'v1',
    timestamp: new Date().toISOString(),
    request_id: req.requestId,
  });
}

/**
 * POST /api/v1/external/leads
 * Ingests a single validated lead.
 */
async function ingestSingleLead(req, res) {
  try {
    const apiClient = req.apiClient;
    const ipAddress = req.externalApiContext?.ipAddress || '';

    const result = await service.ingestSingleLead({
      validated: req.validatedLead,
      apiClient,
      idempotencyKey: req.idempotencyKey || '',
      ipAddress,
      rawPayload: req.body,
    });

    void recordKeyUsage(apiClient._id, {
      ipAddress,
      created: result.outcome === 'CREATED' ? 1 : 0,
      duplicates: result.outcome === 'DUPLICATE' ? 1 : 0,
    });

    void writeAuditLog(req, {
      status: result.outcome,
      http_status: result.httpStatus,
      external_id: req.validatedLead?.external_id || '',
      idempotency_key: req.idempotencyKey || '',
      lead: result.lead?._id || null,
      lead_no: result.lead?.lead_no || '',
    });

    if (result.outcome === 'DRY_RUN') {
      return res.status(200).json({
        success: true,
        code: 'DRY_RUN_VALID',
        dry_run: true,
        message: 'Payload passed authentication, rate limit, and parameter validation (test key — no lead persisted)',
        request_id: req.requestId,
        data: result.preview,
      });
    }

    if (result.outcome === 'DUPLICATE') {
      return res.status(200).json({
        success: true,
        code: 'DUPLICATE_LEAD',
        is_duplicate: true,
        matched_by: result.matched_by,
        message: `Duplicate lead ignored; already exists as ${result.lead.lead_no}`,
        request_id: req.requestId,
        data: {
          lead_id: result.lead._id,
          lead_no: result.lead.lead_no,
          status: result.lead.status,
          created_at: result.lead.createdAt,
        },
      });
    }

    return res.status(201).json({
      success: true,
      code: 'LEAD_CREATED',
      is_duplicate: false,
      message: `Lead ${result.lead.lead_no} created successfully`,
      request_id: req.requestId,
      data: {
        lead_id: result.lead._id,
        lead_no: result.lead.lead_no,
        status: result.lead.status,
        source: result.lead.source,
        department: result.lead.department,
        priority: result.lead.priority,
        external_id: req.validatedLead?.external_id || null,
        created_at: result.lead.createdAt,
      },
    });
  } catch (err) {
    logger.error('[ExternalApi] Single lead ingestion failed:', err);
    if (req.apiClient?._id) {
      void recordKeyUsage(req.apiClient._id, {
        ipAddress: req.externalApiContext?.ipAddress,
        errors: 1,
      });
    }
    void writeAuditLog(req, {
      status: 'ERROR',
      http_status: err.statusCode || 500,
      external_id: req.validatedLead?.external_id || '',
      error_message: err.message || 'Internal server error',
    });

    return res.status(err.statusCode || 500).json({
      success: false,
      code: 'INGESTION_ERROR',
      message: err.statusCode && err.statusCode < 500 ? err.message : 'Internal server error while ingesting lead',
      request_id: req.requestId,
    });
  }
}

/**
 * POST /api/v1/external/leads/batch
 * Ingests a batch of leads with per-row validation and partial success.
 */
async function ingestBatchLeads(req, res) {
  try {
    const apiClient = req.apiClient;
    const ipAddress = req.externalApiContext?.ipAddress || '';

    const batchResult = await service.ingestBatchLeads({
      rawLeads: req.body.leads,
      apiClient,
      ipAddress,
    });

    void writeAuditLog(req, {
      status: batchResult.logStatus,
      http_status: batchResult.httpStatus,
      lead_ids: batchResult.createdIds,
      batch_summary: {
        total: batchResult.summary.total,
        created: batchResult.summary.created,
        duplicate: batchResult.summary.duplicate,
        failed: batchResult.summary.failed,
      },
    });

    return res.status(batchResult.httpStatus).json({
      success: batchResult.httpStatus < 400,
      code: batchResult.logStatus,
      dry_run: apiClient.environment === 'test',
      request_id: req.requestId,
      summary: batchResult.summary,
      results: batchResult.results,
    });
  } catch (err) {
    logger.error('[ExternalApi] Batch lead ingestion failed:', err);
    if (req.apiClient?._id) {
      void recordKeyUsage(req.apiClient._id, {
        ipAddress: req.externalApiContext?.ipAddress,
        errors: 1,
      });
    }
    void writeAuditLog(req, {
      status: 'ERROR',
      http_status: err.statusCode || 500,
      error_message: err.message || 'Batch ingestion failed',
    });

    return res.status(err.statusCode || 500).json({
      success: false,
      code: 'BATCH_INGESTION_ERROR',
      message: err.statusCode && err.statusCode < 500 ? err.message : 'Internal server error during batch ingestion',
      request_id: req.requestId,
    });
  }
}

/**
 * GET /api/v1/external/leads/:ref
 * Returns minimal status of a lead created by this API key.
 */
async function getLeadStatus(req, res, next) {
  try {
    const data = await service.getScopedLeadStatus(req.params.ref, req.apiClient);
    void recordKeyUsage(req.apiClient._id, { ipAddress: req.externalApiContext?.ipAddress });
    return res.json({
      success: true,
      request_id: req.requestId,
      data,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  healthCheck,
  ingestSingleLead,
  ingestBatchLeads,
  getLeadStatus,
};
