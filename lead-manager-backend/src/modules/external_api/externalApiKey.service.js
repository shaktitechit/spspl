/**
 * @fileoverview Database-managed API Key service: cryptographic generation, SHA-256 lookup with Redis cache,
 * constant-time verification, zero-downtime rotation, revocation, and Admin CRUD.
 * @module modules/external_api/externalApiKey.service
 */
const crypto = require('crypto');
const mongoose = require('mongoose');
const { getModels } = require('../../data/mongoRegistry');
const { toPlain } = require('../../utils/mongoJson');
const { ApiError } = require('../../utils/ApiError');
const { logger } = require('../../utils/logger');
const cacheService = require('../../services/cache.service');
const authService = require('../../services/authService');
const {
  softDeleteActiveById,
} = require('../../utils/mongoSoftDelete');
const {
  DEFAULT_RATE_LIMIT,
  DEFAULT_VALIDATION_CONFIG,
  REDIS_KEY_PREFIX,
} = require('./externalApi.constants');

const KEY_CACHE_TTL_SEC = Number(process.env.EXTERNAL_API_KEY_CACHE_TTL_SEC) || 300;
const LAST_USED_DEBOUNCE_SEC = 60;

/**
 * Generates a high-entropy raw API key and its prefix + SHA-256 hash.
 * Format: lm_<env>_<8-hex-prefix>_<48-hex-secret>
 * @param {'live'|'test'} environment
 */
function generateRawApiKey(environment = 'live') {
  const env = environment === 'test' ? 'test' : 'live';
  const prefixBytes = crypto.randomBytes(4).toString('hex'); // 8 hex chars
  const secretBytes = crypto.randomBytes(24).toString('hex'); // 48 hex chars (192 bits)
  const rawKey = `lm_${env}_${prefixBytes}_${secretBytes}`;
  const keyPrefix = `lm_${env}_${prefixBytes}`;
  const keyHash = hashApiKey(rawKey);
  return { rawKey, keyPrefix, keyHash };
}

/**
 * Computes deterministic SHA-256 hex digest of an API key.
 * @param {string} rawKey
 */
function hashApiKey(rawKey) {
  return crypto.createHash('sha256').update(String(rawKey)).digest('hex');
}

/**
 * Constant-time hex string equality check.
 */
function timingSafeEqualHex(a, b) {
  if (!a || !b || typeof a !== 'string' || typeof b !== 'string') return false;
  if (a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
  } catch {
    return false;
  }
}

/**
 * Normalizes a source name into a clean lowercase slug.
 */
function normalizeSourceCode(sourceCode, sourceName) {
  const raw = (sourceCode && String(sourceCode).trim()) || String(sourceName || '').trim();
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
}

/**
 * Strips sensitive hash fields from an ApiClientKey document before exposing externally or to UI.
 */
function sanitizeApiKeyDoc(doc) {
  if (!doc) return null;
  const plain = typeof doc.toObject === 'function' ? toPlain(doc.toObject()) : toPlain(doc);
  const {
    key_hash: _kh,
    previous_key_hash: _pkh,
    ...safe
  } = plain;

  const now = Date.now();
  const hasGraceWindow =
    Boolean(plain.previous_key_hash) &&
    Boolean(plain.previous_key_expires_at) &&
    new Date(plain.previous_key_expires_at).getTime() > now;

  return {
    ...safe,
    has_active_rotation_grace: hasGraceWindow,
    masked_key: safe.key_prefix ? `${safe.key_prefix}_••••••••••••••••` : '••••••••',
  };
}

/**
 * Redis cache key for an API key hash.
 */
function keyCacheKey(hash) {
  return `${REDIS_KEY_PREFIX}:key:${hash}`;
}

/**
 * Evicts primary and previous key hashes from Redis cache immediately.
 */
async function invalidateKeyCache(doc) {
  if (!doc) return;
  const keysToDelete = [];
  if (doc.key_hash) keysToDelete.push(keyCacheKey(doc.key_hash));
  if (doc.previous_key_hash) keysToDelete.push(keyCacheKey(doc.previous_key_hash));
  if (keysToDelete.length > 0) {
    await cacheService.del(keysToDelete);
  }
}

/**
 * Ensures a LeadSource exists for the API key's source_name / source_code.
 */
async function resolveOrCreateLeadSource(sourceName, sourceCode, actorId = null) {
  const { LeadSource } = getModels();
  const trimmedName = String(sourceName || '').trim();
  const slug = normalizeSourceCode(sourceCode, trimmedName);
  if (!trimmedName) return null;

  const escapedName = trimmedName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  let source = await LeadSource.findOne({
    $or: [
      { code: slug },
      { name: { $regex: new RegExp(`^${escapedName}$`, 'i') } },
    ],
    deletedAt: null,
  });

  if (!source) {
    try {
      source = await LeadSource.create({
        name: trimmedName,
        code: slug,
        description: `External API lead integration source (${trimmedName})`,
        is_active: true,
        is_system: false,
        created_by: actorId || undefined,
        updated_by: actorId || undefined,
      });
      await cacheService.del(`${cacheService.PREFIX}:masters:sources`);
    } catch (err) {
      if (err.code === 11000) {
        source = await LeadSource.findOne({
          $or: [{ code: slug }, { name: { $regex: new RegExp(`^${escapedName}$`, 'i') } }],
        });
      } else {
        logger.warn('[ExternalApiKey] Failed to auto-create LeadSource:', err.message);
      }
    }
  }

  return source;
}

/**
 * Resolves default company ID when not explicitly provided.
 */
async function resolveDefaultCompanyId() {
  const { CompanyInfo } = getModels();
  if (CompanyInfo) {
    const doc = await CompanyInfo.findOne().lean();
    if (doc?._id) return doc._id;
  }
  try {
    const info = await authService.getCompanyInfo();
    return info?._id || null;
  } catch {
    return null;
  }
}

/**
 * Looks up an ApiClientKey by raw API key (via Redis cache -> MongoDB fallback).
 * Returns { client, matchedViaGrace } or null if not found.
 */
async function lookupByRawKey(rawKey) {
  const hash = hashApiKey(rawKey);
  const cacheKey = keyCacheKey(hash);

  let cached = await cacheService.get(cacheKey);
  if (cached && cached._id) {
    const matchedPrimary = timingSafeEqualHex(cached.key_hash, hash);
    const matchedPrevious = !matchedPrimary && timingSafeEqualHex(cached.previous_key_hash, hash);
    if (matchedPrimary || matchedPrevious) {
      return { client: cached, matchedViaGrace: matchedPrevious };
    }
  }

  const { ApiClientKey } = getModels();
  const doc = await ApiClientKey.findOne({
    $or: [{ key_hash: hash }, { previous_key_hash: hash }],
    deletedAt: null,
  }).lean();

  if (!doc) return null;

  const plain = toPlain(doc);
  const matchedPrimary = timingSafeEqualHex(plain.key_hash, hash);
  const matchedPrevious = !matchedPrimary && timingSafeEqualHex(plain.previous_key_hash, hash);
  if (!matchedPrimary && !matchedPrevious) return null;

  // Store in Redis for fast subsequent lookups
  await cacheService.set(cacheKey, plain, KEY_CACHE_TTL_SEC);
  return { client: plain, matchedViaGrace: matchedPrevious };
}

/**
 * Records usage telemetry asynchronously (debounced for last_used_at, atomic $inc for counters).
 */
async function recordKeyUsage(apiKeyId, { ipAddress = '', created = 0, duplicates = 0, errors = 0 } = {}) {
  if (!apiKeyId) return;
  try {
    const { ApiClientKey } = getModels();
    const inc = {
      'stats.total_requests': 1,
    };
    if (created > 0) inc['stats.total_leads_created'] = created;
    if (duplicates > 0) inc['stats.total_duplicates'] = duplicates;
    if (errors > 0) inc['stats.total_errors'] = errors;

    const update = { $inc: inc };

    // Debounce last_used_at writes via Redis when available
    const debounceKey = `${REDIS_KEY_PREFIX}:lastused:${apiKeyId}`;
    const recentlyUpdated = await cacheService.get(debounceKey);
    if (!recentlyUpdated) {
      update.$set = {
        last_used_at: new Date(),
        ...(ipAddress ? { last_used_ip: ipAddress } : {}),
      };
      await cacheService.set(debounceKey, 1, LAST_USED_DEBOUNCE_SEC);
    }

    await ApiClientKey.updateOne({ _id: apiKeyId }, update);
  } catch (err) {
    logger.warn(`[ExternalApiKey] Failed to update usage stats for key ${apiKeyId}: ${err.message}`);
  }
}

/* ============================================================================
 * ADMIN CRUD OPERATIONS
 * ========================================================================== */

/**
 * Lists API client keys with optional status/environment/search filters.
 */
async function listKeys({ status, environment, search } = {}) {
  const { ApiClientKey } = getModels();
  const query = { deletedAt: null };

  if (status && status !== 'all') query.status = status;
  if (environment && environment !== 'all') query.environment = environment;
  if (search && String(search).trim()) {
    const escaped = String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const rx = new RegExp(escaped, 'i');
    query.$or = [
      { name: rx },
      { source_name: rx },
      { source_code: rx },
      { key_prefix: rx },
      { description: rx },
    ];
  }

  const docs = await ApiClientKey.find(query)
    .populate('source_id', 'name code')
    .populate('default_assign_to', 'name email department')
    .populate('default_assign_users', 'name email department')
    .populate('created_by', 'name email')
    .populate('revoked_by', 'name email')
    .sort({ createdAt: -1 })
    .lean();

  // Auto-reflect expired status in view
  const now = Date.now();
  return docs.map((d) => {
    const sanitized = sanitizeApiKeyDoc(d);
    if (sanitized.status === 'active' && sanitized.expires_at && new Date(sanitized.expires_at).getTime() <= now) {
      sanitized.effective_status = 'expired';
    } else {
      sanitized.effective_status = sanitized.status;
    }
    return sanitized;
  });
}

/**
 * Gets a single API key configuration by ID.
 */
async function getKeyById(id) {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, 'Invalid API key ID');
  }
  const { ApiClientKey } = getModels();
  const doc = await ApiClientKey.findOne({ _id: id, deletedAt: null })
    .populate('source_id', 'name code')
    .populate('default_assign_to', 'name email department')
    .populate('default_assign_users', 'name email department')
    .populate('created_by', 'name email')
    .populate('updated_by', 'name email')
    .populate('revoked_by', 'name email')
    .lean();

  if (!doc) throw new ApiError(404, 'API key not found');
  return sanitizeApiKeyDoc(doc);
}

/**
 * Creates a new API key and returns both the sanitized key metadata and the one-time raw_api_key.
 */
async function createKey(data, user) {
  const { ApiClientKey } = getModels();
  const environment = data.environment || 'live';
  const { rawKey, keyPrefix, keyHash } = generateRawApiKey(environment);

  const sourceCode = normalizeSourceCode(data.source_code, data.source_name);
  const sourceDoc = await resolveOrCreateLeadSource(data.source_name, sourceCode, user?._id);
  const companyId = data.company_id || user?.company_id || (await resolveDefaultCompanyId());

  const departments = Array.isArray(data.default_departments) && data.default_departments.length > 0
    ? data.default_departments
    : [data.default_department || 'UPS/Batteries'];

  const assignUsers = Array.isArray(data.default_assign_users) && data.default_assign_users.length > 0
    ? data.default_assign_users
    : data.default_assign_to
      ? [data.default_assign_to]
      : [];

  const created = await ApiClientKey.create({
    name: data.name,
    description: data.description || '',
    key_prefix: keyPrefix,
    key_hash: keyHash,
    environment,
    source_name: sourceDoc?.name || data.source_name,
    source_code: sourceCode,
    source_id: sourceDoc?._id || null,
    company_id: companyId || null,
    default_department: departments[0] || 'UPS/Batteries',
    default_departments: departments,
    default_priority: data.default_priority || 'medium',
    default_assign_to: assignUsers[0] || null,
    default_assign_users: assignUsers,
    default_tags: Array.isArray(data.default_tags) ? data.default_tags : [sourceCode],
    scopes: Array.isArray(data.scopes) && data.scopes.length > 0 ? data.scopes : ['leads:write'],
    rate_limit: {
      ...DEFAULT_RATE_LIMIT,
      ...(data.rate_limit || {}),
    },
    allowed_ips: Array.isArray(data.allowed_ips) ? data.allowed_ips : [],
    allowed_origins: Array.isArray(data.allowed_origins) ? data.allowed_origins : [],
    validation_config: {
      ...DEFAULT_VALIDATION_CONFIG,
      ...(data.validation_config || {}),
    },
    status: 'active',
    expires_at: data.expires_at ? new Date(data.expires_at) : null,
    created_by: user?._id || undefined,
    updated_by: user?._id || undefined,
  });

  const populated = await getKeyById(created._id);

  return {
    key: populated,
    raw_api_key: rawKey,
  };
}

/**
 * Updates an API key's metadata, defaults, rate limits, IP allowlist, or validation rules.
 */
async function updateKey(id, data, user) {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, 'Invalid API key ID');
  }
  const { ApiClientKey } = getModels();
  const doc = await ApiClientKey.findOne({ _id: id, deletedAt: null });
  if (!doc) throw new ApiError(404, 'API key not found');

  if (data.name !== undefined) doc.name = data.name;
  if (data.description !== undefined) doc.description = data.description;

  if (data.source_name !== undefined || data.source_code !== undefined) {
    const nextSourceName = data.source_name ?? doc.source_name;
    const nextSourceCode = normalizeSourceCode(data.source_code, nextSourceName);
    const sourceDoc = await resolveOrCreateLeadSource(nextSourceName, nextSourceCode, user?._id);
    doc.source_name = sourceDoc?.name || nextSourceName;
    doc.source_code = nextSourceCode;
    doc.source_id = sourceDoc?._id || doc.source_id;
  }

  if (data.default_departments !== undefined) {
    doc.default_departments = data.default_departments;
    if (data.default_departments.length > 0) {
      doc.default_department = data.default_departments[0];
    }
  } else if (data.default_department !== undefined) {
    doc.default_department = data.default_department;
    doc.default_departments = [data.default_department];
  }

  if (data.default_priority !== undefined) doc.default_priority = data.default_priority;

  if (data.default_assign_users !== undefined) {
    doc.default_assign_users = data.default_assign_users;
    doc.default_assign_to = data.default_assign_users[0] || null;
  } else if (data.default_assign_to !== undefined) {
    doc.default_assign_to = data.default_assign_to || null;
    doc.default_assign_users = data.default_assign_to ? [data.default_assign_to] : [];
  }

  if (data.default_tags !== undefined) doc.default_tags = data.default_tags;
  if (data.scopes !== undefined) doc.scopes = data.scopes;
  if (data.allowed_ips !== undefined) doc.allowed_ips = data.allowed_ips;
  if (data.allowed_origins !== undefined) doc.allowed_origins = data.allowed_origins;

  if (data.rate_limit !== undefined) {
    doc.rate_limit = {
      ...(doc.rate_limit?.toObject ? doc.rate_limit.toObject() : doc.rate_limit || DEFAULT_RATE_LIMIT),
      ...data.rate_limit,
    };
  }

  if (data.validation_config !== undefined) {
    doc.validation_config = {
      ...(doc.validation_config?.toObject ? doc.validation_config.toObject() : doc.validation_config || DEFAULT_VALIDATION_CONFIG),
      ...data.validation_config,
    };
    doc.markModified('validation_config.field_mapping');
  }

  if (data.expires_at !== undefined) {
    doc.expires_at = data.expires_at ? new Date(data.expires_at) : null;
  }

  if (data.status !== undefined) {
    doc.status = data.status;
    if (data.status === 'active') {
      doc.revoked_at = null;
      doc.revoked_by = null;
    } else if (data.status === 'revoked') {
      doc.revoked_at = new Date();
      doc.revoked_by = user?._id || null;
    }
  }

  doc.updated_by = user?._id || doc.updated_by;
  await doc.save();
  await invalidateKeyCache(doc);

  return getKeyById(doc._id);
}

/**
 * Rotates an API key secret with an optional grace window (in hours) for zero-downtime migration.
 */
async function rotateKey(id, { grace_hours = 24 } = {}, user) {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, 'Invalid API key ID');
  }
  const { ApiClientKey } = getModels();
  const doc = await ApiClientKey.findOne({ _id: id, deletedAt: null });
  if (!doc) throw new ApiError(404, 'API key not found');

  const oldHashes = { key_hash: doc.key_hash, previous_key_hash: doc.previous_key_hash };
  const hours = Math.min(Math.max(Number(grace_hours) || 0, 0), 168); // 0h to 7d
  const { rawKey, keyPrefix, keyHash } = generateRawApiKey(doc.environment);

  if (hours > 0 && doc.status === 'active') {
    doc.previous_key_hash = doc.key_hash;
    doc.previous_key_expires_at = new Date(Date.now() + hours * 3600 * 1000);
  } else {
    doc.previous_key_hash = undefined;
    doc.previous_key_expires_at = null;
  }

  doc.key_prefix = keyPrefix;
  doc.key_hash = keyHash;
  doc.status = 'active';
  doc.revoked_at = null;
  doc.revoked_by = null;
  doc.updated_by = user?._id || doc.updated_by;

  await doc.save();
  await invalidateKeyCache(oldHashes);
  await invalidateKeyCache(doc);

  const key = await getKeyById(doc._id);
  return {
    key,
    raw_api_key: rawKey,
    grace_expires_at: doc.previous_key_expires_at,
  };
}

/**
 * Immediately revokes an API key (and clears any active rotation grace window + Redis cache).
 */
async function revokeKey(id, user) {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, 'Invalid API key ID');
  }
  const { ApiClientKey } = getModels();
  const doc = await ApiClientKey.findOne({ _id: id, deletedAt: null });
  if (!doc) throw new ApiError(404, 'API key not found');

  const oldHashes = { key_hash: doc.key_hash, previous_key_hash: doc.previous_key_hash };
  doc.status = 'revoked';
  doc.revoked_at = new Date();
  doc.revoked_by = user?._id || null;
  doc.previous_key_hash = undefined;
  doc.previous_key_expires_at = null;
  doc.updated_by = user?._id || doc.updated_by;

  await doc.save();
  await invalidateKeyCache(oldHashes);

  return getKeyById(doc._id);
}

/**
 * Soft-deletes an API key and evicts its cache immediately.
 */
async function deleteKey(id, user) {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, 'Invalid API key ID');
  }
  const { ApiClientKey } = getModels();
  const existing = await ApiClientKey.findOne({ _id: id, deletedAt: null });
  if (!existing) throw new ApiError(404, 'API key not found');

  const oldHashes = { key_hash: existing.key_hash, previous_key_hash: existing.previous_key_hash };
  existing.status = 'revoked';
  existing.revoked_at = new Date();
  existing.revoked_by = user?._id || null;
  await existing.save();

  await softDeleteActiveById(ApiClientKey, id, { notFoundMessage: 'API key not found' });
  await invalidateKeyCache(oldHashes);

  return { _id: String(id), deleted: true };
}

module.exports = {
  generateRawApiKey,
  hashApiKey,
  timingSafeEqualHex,
  normalizeSourceCode,
  sanitizeApiKeyDoc,
  invalidateKeyCache,
  resolveOrCreateLeadSource,
  resolveDefaultCompanyId,
  lookupByRawKey,
  recordKeyUsage,
  listKeys,
  getKeyById,
  createKey,
  updateKey,
  rotateKey,
  revokeKey,
  deleteKey,
};
