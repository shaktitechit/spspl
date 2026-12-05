/**
 * @fileoverview Constants, defaults, scopes, and error codes for the External Lead Ingestion API module.
 * @module modules/external_api/externalApi.constants
 */

const API_KEY_ENVIRONMENTS = Object.freeze(['live', 'test']);

const API_KEY_STATUSES = Object.freeze(['active', 'revoked', 'expired']);

const API_KEY_SCOPES = Object.freeze([
  'leads:write',
  'leads:batch_write',
  'leads:read_status',
]);

const DEDUPE_STRATEGIES = Object.freeze([
  'external_id',
  'external_id_or_contact',
  'contact_window',
  'none',
]);

const LOG_STATUSES = Object.freeze([
  'CREATED',
  'DUPLICATE',
  'DRY_RUN',
  'PARTIAL_BATCH',
  'VALIDATION_FAILED',
  'AUTH_FAILED',
  'RATE_LIMITED',
  'ERROR',
]);

const DEFAULT_RATE_LIMIT = Object.freeze({
  requests_per_minute: Number(process.env.EXTERNAL_API_DEFAULT_RPM) || 60,
  requests_per_hour: Number(process.env.EXTERNAL_API_DEFAULT_RPH) || 1000,
  requests_per_day: Number(process.env.EXTERNAL_API_DEFAULT_RPD) || 10000,
  max_batch_size: 50,
});

const DEFAULT_VALIDATION_CONFIG = Object.freeze({
  strict_unknown_fields: true,
  require_external_id: false,
  dedupe_strategy: 'external_id_or_contact',
  dedupe_window_hours: 24,
  field_mapping: {},
});

const KEY_REGEX = /^lm_(live|test)_[a-f0-9]{8}_[a-f0-9]{48}$/;

const { PREFIX } = require('../../services/cache.service');
const REDIS_KEY_PREFIX = `${PREFIX}:extapi`;

const SENSITIVE_HEADERS = Object.freeze([
  'x-api-key',
  'authorization',
  'cookie',
  'set-cookie',
  'x-webhook-token',
]);

const MAX_RAW_PAYLOAD_BYTES = 32 * 1024; // 32KB cap for audit log storage

module.exports = {
  API_KEY_ENVIRONMENTS,
  API_KEY_STATUSES,
  API_KEY_SCOPES,
  DEDUPE_STRATEGIES,
  LOG_STATUSES,
  DEFAULT_RATE_LIMIT,
  DEFAULT_VALIDATION_CONFIG,
  KEY_REGEX,
  REDIS_KEY_PREFIX,
  SENSITIVE_HEADERS,
  MAX_RAW_PAYLOAD_BYTES,
};
