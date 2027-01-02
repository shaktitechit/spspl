/**
 * @fileoverview Central Cache Service for lead-manager-backend.
 * Routes caching operations to the dedicated `cache-service` over gRPC (`CACHE_GRPC_ADDR`),
 * with fail-open resilience and direct-Redis fallback when `CACHE_GRPC_ADDR` is unset.
 * @module services/cache.service
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { redisClient, isRedisReady } = require('../config/redis');
const { REDIS_DEFAULT_TTL_SEC, CACHE_GRPC_ADDR } = require('../config/env');
const { logger } = require('../utils/logger');

const CACHE_NAMESPACE = 'lm';

function resolveProtoContracts() {
  const dockerPath = '/proto-contracts';
  return require(
    fs.existsSync(dockerPath) ? dockerPath : path.resolve(__dirname, '../../../proto-contracts')
  );
}

function getGrpcCacheClient() {
  if (!CACHE_GRPC_ADDR) return null;
  try {
    return resolveProtoContracts().getCacheClient(CACHE_GRPC_ADDR);
  } catch {
    return null;
  }
}

/**
 * Resolve a deployment/database-specific namespace so co-located stacks (e.g. SPSPL & Medica)
 * never collide even if they ever point to a shared Redis instance.
 * @returns {string}
 */
function resolveCacheNamespace() {
  const explicit = (process.env.COMPOSE_PROJECT_NAME || process.env.CACHE_KEY_PREFIX || '').trim();
  if (explicit) {
    return explicit.replace(/[^a-zA-Z0-9_-]/g, '_');
  }
  const mongoUri = (process.env.MONGODB_URI || process.env.MONGO_URI || process.env.DATABASE_URL || '').trim();
  if (mongoUri) {
    const hash = crypto.createHash('sha1').update(mongoUri).digest('hex').slice(0, 8);
    const dbMatch = mongoUri.match(/\/([^/?]+)(?:\?|$)/);
    const dbName = dbMatch ? dbMatch[1].replace(/[^a-zA-Z0-9_-]/g, '_') : 'db';
    return `${dbName}_${hash}`;
  }
  return 'default';
}

const PREFIX = `${resolveCacheNamespace()}:lm`;

function toCacheSubKey(key) {
  const s = String(key || '');
  const prefixWithColon = `${PREFIX}:`;
  return s.startsWith(prefixWithColon) ? s.slice(prefixWithColon.length) : s;
}

function isReady() {
  if (CACHE_GRPC_ADDR) return Boolean(getGrpcCacheClient());
  return isRedisReady();
}

async function get(key) {
  const grpcClient = getGrpcCacheClient();
  if (grpcClient) {
    try {
      const resp = await grpcClient.get(CACHE_NAMESPACE, toCacheSubKey(key));
      if (!resp?.hit || !resp.value_json) return null;
      return JSON.parse(resp.value_json);
    } catch (err) {
      logger.warn(`[Cache GET gRPC] Failed for key ${key}: ${err.message}`);
      return null;
    }
  }

  if (!isRedisReady()) return null;
  try {
    const raw = await redisClient.get(key);
    return raw ? JSON.parse(raw) : null;
  } catch (err) {
    logger.warn(`[Cache GET] Failed for key ${key}: ${err.message}`);
    return null;
  }
}

async function set(key, value, ttlSec = REDIS_DEFAULT_TTL_SEC) {
  if (value === undefined) return false;
  const grpcClient = getGrpcCacheClient();
  if (grpcClient) {
    try {
      const resp = await grpcClient.set(
        CACHE_NAMESPACE,
        toCacheSubKey(key),
        JSON.stringify(value),
        Number(ttlSec) || 0
      );
      return Boolean(resp?.ok);
    } catch (err) {
      logger.warn(`[Cache SET gRPC] Failed for key ${key}: ${err.message}`);
      return false;
    }
  }

  if (!isRedisReady()) return false;
  try {
    const serialized = JSON.stringify(value);
    if (ttlSec && ttlSec > 0) {
      await redisClient.set(key, serialized, 'EX', ttlSec);
    } else {
      await redisClient.set(key, serialized);
    }
    return true;
  } catch (err) {
    logger.warn(`[Cache SET] Failed for key ${key}: ${err.message}`);
    return false;
  }
}

async function del(...keys) {
  const flatKeys = keys.flat().filter(Boolean);
  if (flatKeys.length === 0) return 0;

  const grpcClient = getGrpcCacheClient();
  if (grpcClient) {
    try {
      const subKeys = flatKeys.map(toCacheSubKey);
      const resp = await grpcClient.delMany(CACHE_NAMESPACE, subKeys);
      return Number(resp?.deleted_count || 0);
    } catch (err) {
      logger.warn(`[Cache DEL gRPC] Failed for keys: ${err.message}`);
      return 0;
    }
  }

  if (!isRedisReady()) return 0;
  try {
    return await redisClient.del(flatKeys);
  } catch (err) {
    logger.warn(`[Cache DEL] Failed for keys: ${err.message}`);
    return 0;
  }
}

async function delByPattern(pattern) {
  const grpcClient = getGrpcCacheClient();
  if (grpcClient) {
    try {
      const prefix = toCacheSubKey(String(pattern || '')).replace(/\*+$/, '');
      const resp = await grpcClient.invalidatePrefix(CACHE_NAMESPACE, prefix);
      return Number(resp?.deleted_count || 0);
    } catch (err) {
      logger.warn(`[Cache DEL_PATTERN gRPC] Failed for pattern ${pattern}: ${err.message}`);
      return 0;
    }
  }

  if (!isRedisReady()) return 0;
  try {
    const stream = redisClient.scanStream({ match: pattern, count: 100 });
    let totalDeleted = 0;
    for await (const resultKeys of stream) {
      if (resultKeys.length > 0) {
        await redisClient.del(...resultKeys);
        totalDeleted += resultKeys.length;
      }
    }
    return totalDeleted;
  } catch (err) {
    logger.warn(`[Cache DEL_PATTERN] Failed for pattern ${pattern}: ${err.message}`);
    return 0;
  }
}

async function getOrSet(key, fetchFromDbFn, ttlSec = REDIS_DEFAULT_TTL_SEC) {
  const cached = await get(key);
  if (cached !== null) return cached;

  const fresh = await fetchFromDbFn();
  if (fresh !== undefined && fresh !== null) {
    await set(key, fresh, ttlSec);
  }
  return fresh;
}

async function mgetWithDbFallback(ids, keyPrefix, fetchMissingFromDbFn, ttlSec = REDIS_DEFAULT_TTL_SEC) {
  if (!Array.isArray(ids) || ids.length === 0) return [];
  const stringIds = ids.map((id) => (id?._id ? String(id._id) : String(id))).filter(Boolean);
  if (stringIds.length === 0) return [];

  const grpcClient = getGrpcCacheClient();
  if (!grpcClient && !isRedisReady()) {
    return await fetchMissingFromDbFn(stringIds);
  }

  const keys = stringIds.map((id) => `${keyPrefix}${id}`);
  const resultMap = new Map();
  const missingIds = [];

  if (grpcClient) {
    try {
      const subKeys = keys.map(toCacheSubKey);
      const resp = await grpcClient.mget(CACHE_NAMESPACE, subKeys);
      const entries = resp?.entries || {};
      for (let i = 0; i < stringIds.length; i++) {
        const id = stringIds[i];
        const raw = entries[subKeys[i]];
        if (raw) {
          try {
            resultMap.set(id, JSON.parse(raw));
          } catch {
            missingIds.push(id);
          }
        } else {
          missingIds.push(id);
        }
      }
    } catch (err) {
      logger.warn(`[Cache MGET gRPC] Error reading prefix ${keyPrefix}: ${err.message}`);
      missingIds.push(...stringIds);
    }
  } else {
    let cachedJsonList = null;
    try {
      cachedJsonList = await redisClient.mget(keys);
    } catch (err) {
      logger.warn(`[Cache MGET] Error reading keys with prefix ${keyPrefix}: ${err.message}`);
    }
    if (Array.isArray(cachedJsonList)) {
      for (let i = 0; i < stringIds.length; i++) {
        const id = stringIds[i];
        const cached = cachedJsonList[i];
        if (cached) {
          try {
            resultMap.set(id, JSON.parse(cached));
          } catch {
            missingIds.push(id);
          }
        } else {
          missingIds.push(id);
        }
      }
    } else {
      missingIds.push(...stringIds);
    }
  }

  if (missingIds.length > 0) {
    const freshDocs = await fetchMissingFromDbFn(missingIds);
    if (Array.isArray(freshDocs) && freshDocs.length > 0) {
      if (grpcClient) {
        const entriesToSet = [];
        for (const doc of freshDocs) {
          if (!doc) continue;
          const docId = String(doc._id || doc.id);
          if (!docId) continue;
          resultMap.set(docId, doc);
          entriesToSet.push({
            key: toCacheSubKey(`${keyPrefix}${docId}`),
            value_json: JSON.stringify(doc),
          });
        }
        if (entriesToSet.length > 0) {
          void grpcClient
            .mset(CACHE_NAMESPACE, entriesToSet, Number(ttlSec) || 0)
            .catch((err) => {
              logger.warn(`[Cache BACKFILL gRPC] MSet failed for ${keyPrefix}: ${err.message}`);
            });
        }
      } else {
        const pipeline = redisClient.pipeline();
        for (const doc of freshDocs) {
          if (!doc) continue;
          const docId = String(doc._id || doc.id);
          if (!docId) continue;
          resultMap.set(docId, doc);
          pipeline.setex(`${keyPrefix}${docId}`, ttlSec, JSON.stringify(doc));
        }
        pipeline.exec().catch((err) => {
          logger.warn(`[Cache BACKFILL] Pipeline failed for ${keyPrefix}: ${err.message}`);
        });
      }
    }
  }

  return stringIds.map((id) => resultMap.get(id)).filter(Boolean);
}

/* =========================================================================
 * DOMAIN-SPECIFIC INVALIDATION HELPERS
 * ========================================================================= */

async function invalidateLead(leadId) {
  if (!leadId) return;
  const id = String(leadId);
  await del(
    `${PREFIX}:lead:view:${id}`,
    `${PREFIX}:lead:raw:${id}`,
    `${PREFIX}:lead:followups:${id}`,
    `${PREFIX}:quot:by_lead:${id}`
  );
  await delByPattern(`${PREFIX}:quot:by_lead:${id}*`);
  await delByPattern(`${PREFIX}:reports:lead:*`);
}

async function invalidateLeads(leadIds) {
  if (!Array.isArray(leadIds) || leadIds.length === 0) return;
  const keys = [];
  for (const lid of leadIds) {
    const id = String(lid);
    keys.push(
      `${PREFIX}:lead:view:${id}`,
      `${PREFIX}:lead:raw:${id}`,
      `${PREFIX}:lead:followups:${id}`,
      `${PREFIX}:quot:by_lead:${id}`
    );
  }
  await del(keys);
  for (const lid of leadIds) {
    await delByPattern(`${PREFIX}:quot:by_lead:${String(lid)}*`);
  }
  await delByPattern(`${PREFIX}:reports:lead:*`);
}

async function invalidateQuotation(quotationId, leadId = null) {
  if (!quotationId) return;
  const qId = String(quotationId);
  const keys = [`${PREFIX}:quot:list:${qId}`, `${PREFIX}:quot:detail:${qId}`];

  if (leadId) {
    const lId = String(leadId);
    keys.push(`${PREFIX}:quot:by_lead:${lId}`, `${PREFIX}:lead:view:${lId}`);
  }

  await del(keys);
  if (leadId) {
    await delByPattern(`${PREFIX}:quot:by_lead:${String(leadId)}*`);
  }
  await delByPattern(`${PREFIX}:reports:quot:*`);
}

async function invalidateQuotations(quotationIds) {
  if (!Array.isArray(quotationIds) || quotationIds.length === 0) return;
  const keys = [];
  for (const qId of quotationIds) {
    const id = String(qId);
    keys.push(`${PREFIX}:quot:list:${id}`, `${PREFIX}:quot:detail:${id}`);
  }
  await del(keys);
  await delByPattern(`${PREFIX}:reports:quot:*`);
}

async function invalidateTermsAndConditions(id = null) {
  const keys = [`${PREFIX}:quot:default_terms`];
  if (id) {
    keys.push(`${PREFIX}:tc:view:${id}`);
  }
  await del(keys);
  await delByPattern(`${PREFIX}:tc:*`);
}

async function invalidateCatalogs(id = null) {
  const keys = [];
  if (id) {
    keys.push(`${PREFIX}:catalog:view:${id}`);
  }
  if (keys.length > 0) {
    await del(keys);
  }
  await delByPattern(`${PREFIX}:catalog:*`);
}

async function invalidateMasterData(domain = 'all') {
  if (domain === 'all') {
    await del(
      `${PREFIX}:masters:sources`,
      `${PREFIX}:masters:departments`,
      `${PREFIX}:masters:lost_reasons`,
      `${PREFIX}:quot:default_terms`
    );
    await delByPattern(`${PREFIX}:tc:*`);
    await delByPattern(`${PREFIX}:catalog:*`);
  } else if (domain === 'terms_and_conditions') {
    await invalidateTermsAndConditions();
  } else if (domain === 'catalogs') {
    await invalidateCatalogs();
  } else {
    await del(`${PREFIX}:masters:${domain}`);
  }
}

async function invalidateTeamVisibility(userId = null) {
  if (userId) {
    await del(`${PREFIX}:team:visible:${userId}`, `${PREFIX}:team:downline:${userId}`);
  } else {
    await delByPattern(`${PREFIX}:team:visible:*`);
    await delByPattern(`${PREFIX}:team:downline:*`);
  }
}

async function invalidateReports(type = 'all') {
  if (type === 'all') {
    await delByPattern(`${PREFIX}:reports:*`);
  } else {
    await delByPattern(`${PREFIX}:reports:${type}:*`);
  }
}

module.exports = {
  PREFIX,
  isReady,
  get,
  set,
  del,
  delByPattern,
  getOrSet,
  mgetWithDbFallback,
  invalidateLead,
  invalidateLeads,
  invalidateQuotation,
  invalidateQuotations,
  invalidateMasterData,
  invalidateTermsAndConditions,
  invalidateCatalogs,
  invalidateTeamVisibility,
  invalidateReports,
};
