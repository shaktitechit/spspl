/**
 * @fileoverview JSON & Parameter Validation middleware for External Lead Ingestion API.
 * Runs recursive NoSQL/prototype sanitizer, optional per-key field_mapping, Idempotency-Key check,
 * and strict Zod v4 payload schema validation.
 * @module modules/external_api/middlewares/validatePayload.middleware
 */
const {
  buildExternalLeadSchema,
  formatZodIssues,
  validateIdempotencyKeyHeader,
} = require('../externalApi.validation');
const { sanitizePayloadObject, applyFieldMapping } = require('../externalApi.mapper');
const { writeAuditLog } = require('./requestContext.middleware');
const { recordKeyUsage } = require('../externalApiKey.service');
const { DEFAULT_RATE_LIMIT } = require('../externalApi.constants');

/**
 * Validates single lead ingestion payload (POST /api/v1/external/leads).
 */
function validateSingleLeadPayload(req, res, next) {
  const apiClient = req.apiClient || {};
  const valCfg = apiClient.validation_config || {};

  // 1. Validate optional Idempotency-Key header
  const rawIdemKey = req.headers['idempotency-key'] || req.headers['x-idempotency-key'];
  const idemCheck = validateIdempotencyKeyHeader(rawIdemKey);
  if (!idemCheck.valid) {
    const errors = [idemCheck.error];
    void recordKeyUsage(apiClient._id, { ipAddress: req.externalApiContext?.ipAddress, errors: 1 });
    void writeAuditLog(req, {
      status: 'VALIDATION_FAILED',
      http_status: 400,
      validation_errors: errors,
      error_message: idemCheck.error.message,
    });
    return res.status(400).json({
      success: false,
      code: 'VALIDATION_FAILED',
      message: 'Request header validation failed',
      request_id: req.requestId,
      errors,
    });
  }
  req.idempotencyKey = idemCheck.value;

  // 2. Ensure JSON body is a non-null plain object
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    const errors = [{ path: '_root', code: 'invalid_type', message: 'Request body must be a JSON object' }];
    void recordKeyUsage(apiClient._id, { ipAddress: req.externalApiContext?.ipAddress, errors: 1 });
    void writeAuditLog(req, {
      status: 'VALIDATION_FAILED',
      http_status: 400,
      validation_errors: errors,
      error_message: 'Request body must be a JSON object',
    });
    return res.status(400).json({
      success: false,
      code: 'VALIDATION_FAILED',
      message: 'Request body must be a JSON object',
      request_id: req.requestId,
      errors,
    });
  }

  // 3. Sanitize NoSQL operators & prototype-pollution keys
  const sanitized = sanitizePayloadObject(req.body);

  // 4. Apply optional per-API-key field_mapping
  const mapped = applyFieldMapping(sanitized, valCfg.field_mapping);

  // 5. Run strict Zod parameter schema validation
  const schema = buildExternalLeadSchema({
    strictUnknownFields: valCfg.strict_unknown_fields !== false,
    requireExternalId: Boolean(valCfg.require_external_id),
  });

  const parsed = schema.safeParse(mapped);
  if (!parsed.success) {
    const errors = formatZodIssues(parsed.error);
    void recordKeyUsage(apiClient._id, { ipAddress: req.externalApiContext?.ipAddress, errors: 1 });
    void writeAuditLog(req, {
      status: 'VALIDATION_FAILED',
      http_status: 400,
      external_id: String(mapped.external_id || ''),
      validation_errors: errors,
      error_message: `Payload validation failed with ${errors.length} error(s)`,
    });
    return res.status(400).json({
      success: false,
      code: 'VALIDATION_FAILED',
      message: 'Lead payload parameter validation failed',
      request_id: req.requestId,
      errors,
    });
  }

  req.validatedLead = parsed.data;
  next();
}

/**
 * Validates batch lead ingestion container (POST /api/v1/external/leads/batch).
 * Individual items are validated per-row inside the batch handler for partial-success reporting.
 */
function validateBatchLeadContainer(req, res, next) {
  const apiClient = req.apiClient || {};
  const maxBatchSize = Math.min(
    Math.max(Number(apiClient.rate_limit?.max_batch_size) || DEFAULT_RATE_LIMIT.max_batch_size, 1),
    100
  );

  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    const errors = [{ path: '_root', code: 'invalid_type', message: 'Request body must be a JSON object with a "leads" array' }];
    void recordKeyUsage(apiClient._id, { ipAddress: req.externalApiContext?.ipAddress, errors: 1 });
    void writeAuditLog(req, {
      status: 'VALIDATION_FAILED',
      http_status: 400,
      validation_errors: errors,
      error_message: errors[0].message,
    });
    return res.status(400).json({
      success: false,
      code: 'VALIDATION_FAILED',
      message: errors[0].message,
      request_id: req.requestId,
      errors,
    });
  }

  if (!Array.isArray(req.body.leads) || req.body.leads.length === 0) {
    const errors = [{ path: 'leads', code: 'too_small', message: '"leads" must be a non-empty array' }];
    void recordKeyUsage(apiClient._id, { ipAddress: req.externalApiContext?.ipAddress, errors: 1 });
    void writeAuditLog(req, {
      status: 'VALIDATION_FAILED',
      http_status: 400,
      validation_errors: errors,
      error_message: errors[0].message,
    });
    return res.status(400).json({
      success: false,
      code: 'VALIDATION_FAILED',
      message: errors[0].message,
      request_id: req.requestId,
      errors,
    });
  }

  if (req.body.leads.length > maxBatchSize) {
    const errors = [
      {
        path: 'leads',
        code: 'too_big',
        message: `Batch size ${req.body.leads.length} exceeds maximum allowed (${maxBatchSize}) for this API key`,
      },
    ];
    void recordKeyUsage(apiClient._id, { ipAddress: req.externalApiContext?.ipAddress, errors: 1 });
    void writeAuditLog(req, {
      status: 'VALIDATION_FAILED',
      http_status: 400,
      validation_errors: errors,
      error_message: errors[0].message,
    });
    return res.status(400).json({
      success: false,
      code: 'BATCH_LIMIT_EXCEEDED',
      message: errors[0].message,
      request_id: req.requestId,
      errors,
    });
  }

  next();
}

module.exports = {
  validateSingleLeadPayload,
  validateBatchLeadContainer,
};
