/**
 * @fileoverview Express Controller for Admin-only API Key Management & Ingestion Audit Logs (/api/external-api/*).
 * @module modules/external_api/externalApiAdmin.controller
 */
const keyService = require('./externalApiKey.service');
const ingestionService = require('./externalApi.service');
const {
  createApiKeySchema,
  updateApiKeySchema,
  rotateApiKeySchema,
  formatZodIssues,
} = require('./externalApi.validation');
const { ApiError } = require('../../utils/ApiError');
const asyncHandler = require('../../utils/asyncHandler');

function parseOrThrow(schema, payload) {
  const parsed = schema.safeParse(payload);
  if (!parsed.success) {
    const errors = formatZodIssues(parsed.error);
    throw new ApiError(400, errors[0]?.message || 'Invalid request parameters', { errors });
  }
  return parsed.data;
}

const listKeys = asyncHandler(async (req, res) => {
  const { status, environment, search } = req.query;
  const data = await keyService.listKeys({ status, environment, search });
  return res.json({ success: true, data });
});

const getKey = asyncHandler(async (req, res) => {
  const data = await keyService.getKeyById(req.params.id);
  return res.json({ success: true, data });
});

const createKey = asyncHandler(async (req, res) => {
  const validated = parseOrThrow(createApiKeySchema, req.body);
  const result = await keyService.createKey(validated, req.user);
  return res.status(201).json({
    success: true,
    message: 'API key generated successfully. Copy the key now — it will not be shown again.',
    data: result,
  });
});

const updateKey = asyncHandler(async (req, res) => {
  const validated = parseOrThrow(updateApiKeySchema, req.body);
  const data = await keyService.updateKey(req.params.id, validated, req.user);
  return res.json({
    success: true,
    message: 'API key updated successfully',
    data,
  });
});

const rotateKey = asyncHandler(async (req, res) => {
  const validated = parseOrThrow(rotateApiKeySchema, req.body || {});
  const result = await keyService.rotateKey(req.params.id, validated, req.user);
  return res.json({
    success: true,
    message: 'API key rotated successfully. Copy the new key now — it will not be shown again.',
    data: result,
  });
});

const revokeKey = asyncHandler(async (req, res) => {
  const data = await keyService.revokeKey(req.params.id, req.user);
  return res.json({
    success: true,
    message: 'API key revoked immediately',
    data,
  });
});

const deleteKey = asyncHandler(async (req, res) => {
  const data = await keyService.deleteKey(req.params.id, req.user);
  return res.json({
    success: true,
    message: 'API key deleted successfully',
    data,
  });
});

const listLogs = asyncHandler(async (req, res) => {
  const { page, limit, api_key, source_code, status, request_id, from, to } = req.query;
  const result = await ingestionService.listLogs({
    page,
    limit,
    api_key,
    source_code,
    status,
    request_id,
    from,
    to,
  });
  return res.json({
    success: true,
    data: result.logs,
    meta: {
      total: result.total,
      page: result.page,
      limit: result.limit,
      total_pages: result.total_pages,
    },
  });
});

const getStats = asyncHandler(async (req, res) => {
  const { days } = req.query;
  const data = await ingestionService.getStats({ days });
  return res.json({ success: true, data });
});

module.exports = {
  listKeys,
  getKey,
  createKey,
  updateKey,
  rotateKey,
  revokeKey,
  deleteKey,
  listLogs,
  getStats,
};
