/**
 * @fileoverview Payload sanitizer, source field_mapping transformer, and canonical Lead mapper
 * for the External Lead Ingestion API module.
 * @module modules/external_api/externalApi.mapper
 */
const { SENSITIVE_HEADERS, MAX_RAW_PAYLOAD_BYTES } = require('./externalApi.constants');

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Recursively removes prototype-pollution and MongoDB operator keys (`$...` or keys with `.`).
 */
function sanitizePayloadObject(value, depth = 0) {
  if (depth > 8) return undefined;
  if (value === null || value === undefined) return value;
  if (typeof value !== 'object') return value;

  if (Array.isArray(value)) {
    return value.map((item) => sanitizePayloadObject(item, depth + 1));
  }

  const out = {};
  for (const [k, v] of Object.entries(value)) {
    if (DANGEROUS_KEYS.has(k)) continue;
    if (k.startsWith('$') || k.includes('.')) continue;
    out[k] = sanitizePayloadObject(v, depth + 1);
  }
  return out;
}

/**
 * Gets a nested property safely using dot notation (e.g. "customer.mobile").
 */
function getByPath(obj, pathStr) {
  if (!obj || typeof obj !== 'object' || !pathStr) return undefined;
  const parts = String(pathStr).split('.').filter(Boolean);
  let curr = obj;
  for (const part of parts) {
    if (DANGEROUS_KEYS.has(part)) return undefined;
    if (curr === null || curr === undefined || typeof curr !== 'object') return undefined;
    curr = curr[part];
  }
  return curr;
}

/**
 * Sets a nested property safely using dot notation (e.g. "billing_address.city").
 */
function setByPath(target, pathStr, val) {
  const parts = String(pathStr).split('.').filter(Boolean);
  if (parts.length === 0) return;
  let curr = target;
  for (let i = 0; i < parts.length - 1; i++) {
    const part = parts[i];
    if (DANGEROUS_KEYS.has(part)) return;
    if (!curr[part] || typeof curr[part] !== 'object' || Array.isArray(curr[part])) {
      curr[part] = {};
    }
    curr = curr[part];
  }
  const last = parts[parts.length - 1];
  if (!DANGEROUS_KEYS.has(last)) {
    curr[last] = val;
  }
}

/**
 * Applies optional per-API-key field_mapping to transform a third-party payload into canonical shape.
 * Example field_mapping: { "full_name": "name", "mobile_no": "phone", "city": "billing_address.city" }
 */
function applyFieldMapping(payload, fieldMapping) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return payload;
  if (!fieldMapping || typeof fieldMapping !== 'object' || Object.keys(fieldMapping).length === 0) {
    return payload;
  }

  const mapped = { ...payload };
  const mappedSourceTopKeys = new Set();

  for (const [sourcePath, targetPath] of Object.entries(fieldMapping)) {
    if (!sourcePath || !targetPath) continue;
    const val = getByPath(payload, sourcePath);
    if (val !== undefined) {
      setByPath(mapped, targetPath, val);
      const topKey = String(sourcePath).split('.')[0];
      if (topKey !== targetPath) {
        mappedSourceTopKeys.add(topKey);
      }
    }
  }

  // Remove remapped top-level source keys so strict unknown-field checks succeed cleanly
  const targetTopKeys = new Set(Object.values(fieldMapping).map((t) => String(t).split('.')[0]));
  for (const topKey of mappedSourceTopKeys) {
    if (!targetTopKeys.has(topKey)) {
      delete mapped[topKey];
    }
  }

  return mapped;
}

/**
 * Redacts sensitive authentication headers before persisting in ExternalLeadLog.
 */
function sanitizeHeaders(headers = {}) {
  const clean = {};
  for (const [k, v] of Object.entries(headers || {})) {
    const lower = String(k).toLowerCase();
    if (SENSITIVE_HEADERS.includes(lower)) {
      clean[lower] = '[REDACTED]';
    } else if (typeof v === 'string') {
      clean[lower] = v.slice(0, 500);
    }
  }
  return clean;
}

/**
 * Caps raw payload size before storing in audit logs to avoid MongoDB bloat.
 */
function truncatePayloadForLog(payload) {
  if (payload === undefined || payload === null) return null;
  try {
    const serialized = JSON.stringify(payload);
    if (Buffer.byteLength(serialized, 'utf8') <= MAX_RAW_PAYLOAD_BYTES) {
      return payload;
    }
    return {
      _truncated: true,
      original_bytes: Buffer.byteLength(serialized, 'utf8'),
      preview: serialized.slice(0, 2000),
    };
  } catch {
    return { _truncated: true, error: 'Non-serializable payload' };
  }
}

/**
 * Maps a validated canonical external payload + ApiClientKey defaults into a Lead document payload.
 */
function mapValidatedToLeadDoc({
  validated,
  apiClient,
  sourceDoc,
  companyId,
  idempotencyKey = '',
  rawPayload = null,
}) {
  const departments =
    Array.isArray(validated.departments) && validated.departments.length > 0
      ? validated.departments
      : validated.department
        ? [validated.department]
        : Array.isArray(apiClient.default_departments) && apiClient.default_departments.length > 0
          ? apiClient.default_departments
          : [apiClient.default_department || 'UPS/Batteries'];

  const department = departments.join(', ');

  // Contacts: use supplied contacts or synthesize primary contact
  const contacts = Array.isArray(validated.contacts) && validated.contacts.length > 0
    ? validated.contacts
    : [
        {
          name: validated.name,
          phone: validated.phone || '',
          email: validated.email || '',
          alternate_phone: validated.alternate_phone || '',
          designation: validated.designation || '',
          is_primary: true,
        },
      ];

  // Merge tags from API key defaults + payload + source_code
  const tagSet = new Set([
    apiClient.source_code,
    ...(Array.isArray(apiClient.default_tags) ? apiClient.default_tags : []),
    ...(Array.isArray(validated.tags) ? validated.tags : []),
  ].filter(Boolean));

  // Build structured notes suffix with source provenance if notes not already annotated
  const metaNotes = [
    validated.notes || '',
    validated.channel ? `Channel: ${validated.channel}` : '',
    validated.campaign ? `Campaign: ${validated.campaign}` : '',
    validated.external_id ? `External Ref ID: ${validated.external_id}` : '',
  ].filter(Boolean);

  return {
    company_id: companyId || undefined,
    name: validated.name,
    company_name: validated.company_name || '',
    email: validated.email || '',
    phone: validated.phone || '',
    alternate_phone: validated.alternate_phone || '',
    contacts,
    industry: validated.industry || '',
    designation: validated.designation || '',
    gst_no: validated.gst_no || '',
    billing_address: validated.billing_address
      ? {
          address_line_1: validated.billing_address.address_line_1 || '',
          address_line_2: validated.billing_address.address_line_2 || '',
          city: validated.billing_address.city || '',
          district: validated.billing_address.district || '',
          state: validated.billing_address.state || '',
          pincode: validated.billing_address.pincode || '',
          country: validated.billing_address.country || 'India',
        }
      : {},
    requirement: validated.requirement || '',
    estimated_value: validated.estimated_value ?? 0,
    expected_closing_date: validated.expected_closing_date || undefined,
    source: sourceDoc?.name || apiClient.source_name,
    source_id: sourceDoc?._id || apiClient.source_id || undefined,
    department,
    departments,
    priority: validated.priority || apiClient.default_priority || 'medium',
    products: Array.isArray(validated.products) ? validated.products : [],
    notes: metaNotes.join('\n'),
    tags: [...tagSet],
    external_meta: {
      source_code: apiClient.source_code,
      api_key_id: apiClient._id,
      external_id: validated.external_id || undefined,
      idempotency_key: idempotencyKey || undefined,
      channel: validated.channel || undefined,
      campaign: validated.campaign || undefined,
      utm: validated.utm || undefined,
      custom_fields: validated.custom_fields || undefined,
      received_at: new Date(),
      raw_payload: truncatePayloadForLog(rawPayload),
    },
  };
}

module.exports = {
  sanitizePayloadObject,
  applyFieldMapping,
  sanitizeHeaders,
  truncatePayloadForLog,
  mapValidatedToLeadDoc,
};
