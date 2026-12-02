/**
 * @fileoverview Strict Zod v4 JSON & parameter validation schemas for External Lead Ingestion API
 * and Admin API Key Management endpoints.
 * @module modules/external_api/externalApi.validation
 */
const { z } = require('zod');
const mongoose = require('mongoose');
const {
  API_KEY_ENVIRONMENTS,
  API_KEY_SCOPES,
  API_KEY_STATUSES,
  DEDUPE_STRATEGIES,
} = require('./externalApi.constants');
const { LEAD_PRIORITIES } = require('../leads/lead.constants');

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_CLEAN_REGEX = /^\+?\d{7,15}$/;
const IDEMPOTENCY_KEY_REGEX = /^[A-Za-z0-9._:-]{8,128}$/;

/**
 * Strips leading/trailing whitespace and converts empty strings to undefined for optional fields.
 */
const optionalTrimmedString = (maxLen = 250) =>
  z.preprocess(
    (val) => {
      if (val === undefined || val === null) return undefined;
      const s = String(val).trim();
      return s === '' ? undefined : s;
    },
    z.string().max(maxLen, `Must be at most ${maxLen} characters`).optional()
  );

/**
 * Normalizes phone numbers by stripping spaces, dashes, and parentheses before validating digit count.
 */
const optionalPhoneSchema = z.preprocess(
  (val) => {
    if (val === undefined || val === null) return undefined;
    const raw = String(val).trim();
    if (!raw) return undefined;
    const cleaned = raw.replace(/[\s\-().]/g, '');
    return cleaned;
  },
  z
    .string()
    .regex(PHONE_CLEAN_REGEX, 'Phone must contain 7 to 15 digits (optional leading +)')
    .optional()
);

const optionalEmailSchema = z.preprocess(
  (val) => {
    if (val === undefined || val === null) return undefined;
    const s = String(val).trim().toLowerCase();
    return s === '' ? undefined : s;
  },
  z
    .string()
    .max(254, 'Email must be at most 254 characters')
    .regex(EMAIL_REGEX, 'Invalid email address format')
    .optional()
);

const optionalGstinSchema = z.preprocess(
  (val) => {
    if (val === undefined || val === null) return undefined;
    const s = String(val).trim().toUpperCase();
    return s === '' ? undefined : s;
  },
  z
    .string()
    .regex(GSTIN_REGEX, 'Invalid Indian GSTIN format (expected 15-character GSTIN)')
    .optional()
);

const optionalIsoDateSchema = z.preprocess(
  (val) => {
    if (val === undefined || val === null || val === '') return undefined;
    if (val instanceof Date) return val;
    const parsed = new Date(String(val).trim());
    return Number.isNaN(parsed.getTime()) ? val : parsed;
  },
  z.date({ error: 'Invalid date format (expected ISO-8601 date string)' }).optional()
);

const optionalNumberSchema = (minVal = 0, maxVal = 1_000_000_000) =>
  z.preprocess(
    (val) => {
      if (val === undefined || val === null || val === '') return undefined;
      if (typeof val === 'number') return val;
      const n = Number(val);
      return Number.isFinite(n) ? n : val;
    },
    z
      .number({ error: 'Must be a valid number' })
      .finite('Must be a finite number')
      .min(minVal, `Must be at least ${minVal}`)
      .max(maxVal, `Must be at most ${maxVal}`)
      .optional()
  );

const billingAddressSchema = z
  .object({
    address_line_1: optionalTrimmedString(300),
    address_line_2: optionalTrimmedString(300),
    city: optionalTrimmedString(100),
    district: optionalTrimmedString(100),
    state: optionalTrimmedString(100),
    pincode: z.preprocess(
      (val) => {
        if (val === undefined || val === null) return undefined;
        const s = String(val).trim();
        return s === '' ? undefined : s;
      },
      z
        .string()
        .regex(/^[A-Za-z0-9\s-]{3,12}$/, 'Invalid pincode/postal code format')
        .optional()
    ),
    country: optionalTrimmedString(100),
  })
  .strict()
  .optional();

const productItemSchema = z
  .object({
    product_name: z.preprocess(
      (val) => (val === undefined || val === null ? '' : String(val).trim()),
      z.string().min(1, 'product_name is required').max(200, 'product_name max 200 chars')
    ),
    quantity: z.preprocess(
      (val) => (val === undefined || val === null || val === '' ? 1 : Number(val)),
      z.number({ error: 'quantity must be a number' }).positive('quantity must be > 0').max(1_000_000)
    ),
    target_price: z.preprocess(
      (val) => (val === undefined || val === null || val === '' ? 0 : Number(val)),
      z.number({ error: 'target_price must be a number' }).min(0).max(1_000_000_000)
    ),
    unit: z.preprocess(
      (val) => (val === undefined || val === null || String(val).trim() === '' ? 'pcs' : String(val).trim()),
      z.string().max(40)
    ),
    remarks: optionalTrimmedString(500),
  })
  .strict();

const contactItemSchema = z
  .object({
    name: optionalTrimmedString(150),
    department: optionalTrimmedString(100),
    designation: optionalTrimmedString(100),
    phone: optionalPhoneSchema,
    email: optionalEmailSchema,
    alternate_phone: optionalPhoneSchema,
    is_primary: z.boolean().optional(),
  })
  .strict();

const utmSchema = z
  .object({
    source: optionalTrimmedString(120),
    medium: optionalTrimmedString(120),
    campaign: optionalTrimmedString(150),
    term: optionalTrimmedString(150),
    content: optionalTrimmedString(200),
  })
  .strict()
  .optional();

const customFieldsSchema = z
  .record(
    z.string().min(1).max(64),
    z.union([z.string().max(500), z.number().finite(), z.boolean(), z.null()])
  )
  .refine((obj) => Object.keys(obj).length <= 25, {
    message: 'custom_fields can contain at most 25 keys',
  })
  .optional();

/**
 * Builds the canonical single-lead Zod schema configured by API client validation rules.
 * @param {object} [options]
 * @param {boolean} [options.strictUnknownFields=true]
 * @param {boolean} [options.requireExternalId=false]
 */
function buildExternalLeadSchema({ strictUnknownFields = true, requireExternalId = false } = {}) {
  const shape = {
    name: z.preprocess(
      (val) => (val === undefined || val === null ? '' : String(val).trim()),
      z.string().min(2, 'Lead contact name is required (min 2 characters)').max(150, 'Name max 150 characters')
    ),
    phone: optionalPhoneSchema,
    alternate_phone: optionalPhoneSchema,
    email: optionalEmailSchema,
    company_name: optionalTrimmedString(200),
    designation: optionalTrimmedString(100),
    industry: optionalTrimmedString(100),
    gst_no: optionalGstinSchema,
    billing_address: billingAddressSchema,
    requirement: optionalTrimmedString(5000),
    estimated_value: optionalNumberSchema(0, 1_000_000_000),
    expected_closing_date: optionalIsoDateSchema,
    priority: z.preprocess(
      (val) => {
        if (val === undefined || val === null || val === '') return undefined;
        return String(val).trim().toLowerCase();
      },
      z.enum(LEAD_PRIORITIES, { error: `Invalid priority. Allowed: ${LEAD_PRIORITIES.join(', ')}` }).optional()
    ),
    department: optionalTrimmedString(100),
    departments: z.array(z.string().trim().min(1).max(100)).max(10).optional(),
    products: z.array(productItemSchema).max(50, 'Maximum 50 product items allowed').optional(),
    contacts: z.array(contactItemSchema).max(10, 'Maximum 10 contacts allowed').optional(),
    notes: optionalTrimmedString(5000),
    tags: z
      .array(
        z.preprocess(
          (val) => String(val || '').trim().toLowerCase(),
          z.string().min(1).max(50)
        )
      )
      .max(20, 'Maximum 20 tags allowed')
      .optional(),
    external_id: requireExternalId
      ? z.preprocess(
          (val) => (val === undefined || val === null ? '' : String(val).trim()),
          z.string().min(1, 'external_id is required for this API key').max(128, 'external_id max 128 chars')
        )
      : optionalTrimmedString(128),
    channel: optionalTrimmedString(100),
    campaign: optionalTrimmedString(150),
    utm: utmSchema,
    custom_fields: customFieldsSchema,
  };

  const baseObj = strictUnknownFields ? z.strictObject(shape) : z.object(shape);

  return baseObj.superRefine((data, ctx) => {
    if (!data.phone && !data.email) {
      ctx.addIssue({
        code: 'custom',
        path: ['phone'],
        message: 'At least one contact channel (phone or email) is required',
      });
    }
  });
}

/**
 * Formats Zod v4 issues into clean, stable API error objects.
 */
function formatZodIssues(zodError) {
  const issues = Array.isArray(zodError?.issues) ? zodError.issues : [];
  return issues.map((issue) => ({
    path: Array.isArray(issue.path) && issue.path.length > 0 ? issue.path.join('.') : '_root',
    code: issue.code || 'invalid_value',
    message: issue.message || 'Invalid parameter value',
  }));
}

/**
 * Validates optional Idempotency-Key header.
 */
function validateIdempotencyKeyHeader(rawValue) {
  if (rawValue === undefined || rawValue === null || String(rawValue).trim() === '') {
    return { valid: true, value: '' };
  }
  const trimmed = String(rawValue).trim();
  if (!IDEMPOTENCY_KEY_REGEX.test(trimmed)) {
    return {
      valid: false,
      error: {
        path: 'headers.idempotency-key',
        code: 'invalid_format',
        message: 'Idempotency-Key must be 8-128 characters using letters, digits, ".", "_", ":", or "-"',
      },
    };
  }
  return { valid: true, value: trimmed };
}

/* ============================================================================
 * ADMIN API KEY MANAGEMENT SCHEMAS
 * ========================================================================== */

const objectIdString = z
  .string()
  .trim()
  .refine((v) => mongoose.Types.ObjectId.isValid(v), { message: 'Invalid ObjectId' });

const rateLimitConfigSchema = z
  .object({
    requests_per_minute: z.coerce.number().int().min(1).max(10000).optional(),
    requests_per_hour: z.coerce.number().int().min(1).max(500000).optional(),
    requests_per_day: z.coerce.number().int().min(1).max(5000000).optional(),
    max_batch_size: z.coerce.number().int().min(1).max(100).optional(),
  })
  .optional();

const validationConfigSchema = z
  .object({
    strict_unknown_fields: z.boolean().optional(),
    require_external_id: z.boolean().optional(),
    dedupe_strategy: z.enum(DEDUPE_STRATEGIES).optional(),
    dedupe_window_hours: z.coerce.number().int().min(1).max(720).optional(),
    field_mapping: z.record(z.string().trim().min(1).max(100), z.string().trim().min(1).max(100)).optional(),
  })
  .optional();

const createApiKeySchema = z.object({
  name: z.string().trim().min(2, 'Key name must be at least 2 characters').max(120),
  description: z.string().trim().max(500).optional().default(''),
  environment: z.enum(API_KEY_ENVIRONMENTS).optional().default('live'),
  source_name: z.string().trim().min(2, 'Source name is required').max(100),
  source_code: z.string().trim().max(64).optional(),
  company_id: objectIdString.optional().nullable(),
  default_department: z.string().trim().max(100).optional(),
  default_departments: z.array(z.string().trim().min(1).max(100)).max(10).optional(),
  default_priority: z.enum(LEAD_PRIORITIES).optional().default('medium'),
  default_assign_to: objectIdString.optional().nullable(),
  default_assign_users: z.array(objectIdString).max(20).optional(),
  default_tags: z.array(z.string().trim().min(1).max(50)).max(20).optional(),
  scopes: z.array(z.enum(API_KEY_SCOPES)).min(1, 'At least one scope is required').optional().default(['leads:write']),
  rate_limit: rateLimitConfigSchema,
  allowed_ips: z.array(z.string().trim().min(3).max(64)).max(50).optional().default([]),
  allowed_origins: z.array(z.string().trim().min(3).max(200)).max(30).optional().default([]),
  validation_config: validationConfigSchema,
  expires_at: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? null : new Date(String(v))),
    z.date().nullable().optional()
  ),
});

const updateApiKeySchema = createApiKeySchema
  .omit({ environment: true })
  .partial()
  .extend({
    status: z.enum(API_KEY_STATUSES).optional(),
  });

const rotateApiKeySchema = z.object({
  grace_hours: z.coerce.number().int().min(0).max(168).optional().default(24),
});

module.exports = {
  buildExternalLeadSchema,
  formatZodIssues,
  validateIdempotencyKeyHeader,
  createApiKeySchema,
  updateApiKeySchema,
  rotateApiKeySchema,
};
