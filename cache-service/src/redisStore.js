const Redis = require('ioredis');

const REDIS_URL = process.env.REDIS_URL || '';
const KEY_PREFIX =
  (process.env.CACHE_KEY_PREFIX || process.env.COMPOSE_PROJECT_NAME || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_') || 'opms';

let client = null;
let ready = false;
let hits = 0;
let misses = 0;

function getClient() {
  if (client) return client;
  if (!REDIS_URL) return null;

  client = new Redis(REDIS_URL, {
    maxRetriesPerRequest: 2,
    enableReadyCheck: true,
    lazyConnect: false,
    retryStrategy(times) {
      return Math.min(times * 250, 5000);
    },
  });

  client.on('ready', () => {
    ready = true;
    console.log(`[cache-service] Redis connected (prefix=${KEY_PREFIX})`);
  });
  client.on('error', (err) => {
    ready = false;
    console.warn(`[cache-service] Redis error: ${err?.message || err}`);
  });
  client.on('close', () => {
    ready = false;
  });

  return client;
}

function buildKey(namespace, key) {
  const ns =
    String(namespace || 'default')
      .trim()
      .replace(/[^a-zA-Z0-9_:-]/g, '_') || 'default';
  const rawKey = String(key || '').replace(/^:+/, '');
  const fullPrefix = `${KEY_PREFIX}:${ns}:`;
  return rawKey.startsWith(fullPrefix) ? rawKey : `${fullPrefix}${rawKey}`;
}

async function cacheGet(namespace, key) {
  const r = getClient();
  if (!r || !ready || !key) {
    misses += 1;
    return { hit: false, value_json: '' };
  }
  try {
    const val = await r.get(buildKey(namespace, key));
    if (val === null || val === undefined) {
      misses += 1;
      return { hit: false, value_json: '' };
    }
    hits += 1;
    return { hit: true, value_json: val };
  } catch {
    misses += 1;
    return { hit: false, value_json: '' };
  }
}

async function cacheSet(namespace, key, valueJson, ttlSec = 300) {
  const r = getClient();
  if (!r || !ready || !key) return { ok: false };
  try {
    const fullKey = buildKey(namespace, key);
    if (ttlSec && ttlSec > 0) {
      await r.set(fullKey, String(valueJson ?? ''), 'EX', Number(ttlSec));
    } else {
      await r.set(fullKey, String(valueJson ?? ''));
    }
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

async function cacheMGet(namespace, keys) {
  const r = getClient();
  const cleanKeys = Array.isArray(keys) ? keys.filter(Boolean) : [];
  if (!r || !ready || !cleanKeys.length) return { entries: {} };
  try {
    const fullKeys = cleanKeys.map((k) => buildKey(namespace, k));
    const values = await r.mget(fullKeys);
    const entries = {};
    for (let i = 0; i < cleanKeys.length; i += 1) {
      if (values[i] !== null && values[i] !== undefined) {
        hits += 1;
        entries[cleanKeys[i]] = values[i];
      } else {
        misses += 1;
      }
    }
    return { entries };
  } catch {
    return { entries: {} };
  }
}

async function cacheMSet(namespace, entries, ttlSec = 300) {
  const r = getClient();
  const list = Array.isArray(entries) ? entries.filter((e) => e && e.key) : [];
  if (!r || !ready || !list.length) return { ok: false };
  try {
    const pipeline = r.pipeline();
    const ttl = Number(ttlSec);
    for (const entry of list) {
      const fullKey = buildKey(namespace, entry.key);
      if (ttl > 0) {
        pipeline.setex(fullKey, ttl, String(entry.value_json ?? ''));
      } else {
        pipeline.set(fullKey, String(entry.value_json ?? ''));
      }
    }
    await pipeline.exec();
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

async function cacheDelete(namespace, key) {
  const r = getClient();
  if (!r || !ready || !key) return { ok: false };
  try {
    await r.del(buildKey(namespace, key));
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

async function cacheDeleteMany(namespace, keys) {
  const r = getClient();
  const cleanKeys = Array.isArray(keys) ? keys.filter(Boolean) : [];
  if (!r || !ready || !cleanKeys.length) return { deleted_count: 0 };
  try {
    const fullKeys = cleanKeys.map((k) => buildKey(namespace, k));
    const deleted = await r.unlink(...fullKeys);
    return { deleted_count: Number(deleted || 0) };
  } catch {
    return { deleted_count: 0 };
  }
}

async function cacheInvalidatePrefix(namespace, prefix) {
  const r = getClient();
  if (!r || !ready) return { deleted_count: 0 };
  const pattern = `${buildKey(namespace, prefix || '')}*`;
  let cursor = '0';
  let deleted = 0;
  try {
    do {
      const [nextCursor, keys] = await r.scan(cursor, 'MATCH', pattern, 'COUNT', 200);
      cursor = nextCursor;
      if (keys.length > 0) {
        await r.unlink(...keys);
        deleted += keys.length;
      }
    } while (cursor !== '0');
    return { deleted_count: deleted };
  } catch {
    return { deleted_count: deleted };
  }
}

function getStats() {
  const total = hits + misses;
  return {
    prefix: KEY_PREFIX,
    hits,
    misses,
    hit_rate: total > 0 ? Number((hits / total).toFixed(4)) : 0,
    redis_ready: Boolean(client && ready),
  };
}

module.exports = {
  KEY_PREFIX,
  buildKey,
  getClient,
  cacheGet,
  cacheSet,
  cacheMGet,
  cacheMSet,
  cacheDelete,
  cacheDeleteMany,
  cacheInvalidatePrefix,
  getStats,
};
