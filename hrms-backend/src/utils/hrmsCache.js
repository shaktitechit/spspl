const fs = require('fs');
const path = require('path');

let cachedInstance = null;

function resolveProtoContracts() {
  const dockerPath = '/proto-contracts';
  return require(
    fs.existsSync(dockerPath) ? dockerPath : path.resolve(__dirname, '../../../proto-contracts')
  );
}

/**
 * Returns the shared fail-open CacheService gRPC wrapper under namespace `hrms`.
 */
function getHrmsCache() {
  if (cachedInstance) return cachedInstance;
  const contracts = resolveProtoContracts();
  cachedInstance = contracts.createNamespaceCache(
    'hrms',
    () => require('../config/env').CACHE_GRPC_ADDR || ''
  );
  return cachedInstance;
}

async function invalidateHrms({ keys = [], prefixes = [] } = {}) {
  const cache = getHrmsCache();
  const tasks = [];
  if (Array.isArray(keys) && keys.length > 0) {
    tasks.push(cache.delMany(keys.filter(Boolean)));
  }
  if (Array.isArray(prefixes)) {
    for (const p of prefixes) {
      if (p) tasks.push(cache.invalidatePrefix(p));
    }
  }
  if (tasks.length > 0) {
    await Promise.all(tasks);
  }
}

function withInvalidation(fn, buildTargets) {
  return async (...args) => {
    const res = await fn(...args);
    const targets = typeof buildTargets === 'function' ? buildTargets(args, res) : buildTargets;
    if (targets) {
      void invalidateHrms(targets).catch(() => {});
    }
    return res;
  };
}

module.exports = {
  getHrmsCache,
  invalidateHrms,
  withInvalidation,
};
