const fs = require('fs');
const path = require('path');

const nsInstances = new Map();

function resolveProtoContracts() {
  const dockerPath = '/proto-contracts';
  return require(
    fs.existsSync(dockerPath) ? dockerPath : path.resolve(__dirname, '../../../proto-contracts')
  );
}

function getNamespaceCache(namespace = 'exp') {
  if (nsInstances.has(namespace)) return nsInstances.get(namespace);
  const contracts = resolveProtoContracts();
  const inst = contracts.createNamespaceCache(
    namespace,
    () => require('../config/env').CACHE_GRPC_ADDR || ''
  );
  nsInstances.set(namespace, inst);
  return inst;
}

function getExpCache() {
  return getNamespaceCache('exp');
}

async function invalidateTargets(namespace, { keys = [], prefixes = [] } = {}) {
  const cache = getNamespaceCache(namespace);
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

async function invalidateExp({ keys = [], prefixes = [], cross = [] } = {}) {
  const tasks = [invalidateTargets('exp', { keys, prefixes })];
  if (Array.isArray(cross)) {
    for (const item of cross) {
      if (item?.namespace) {
        tasks.push(invalidateTargets(item.namespace, item));
      }
    }
  }
  await Promise.all(tasks);
}

function emitSocketSync(event, userId, payload = {}) {
  if (!event || !userId) return;
  try {
    const addr = require('../config/env').SOCKET_GRPC_ADDR || '';
    if (!addr) return;
    const socket = resolveProtoContracts().getSocketClient(addr);
    if (!socket) return;
    void socket
      .emitToUser({
        user_id: String(userId),
        event,
        payload_json: JSON.stringify({ ...payload, source: 'expense-backend', ts: Date.now() }),
      })
      .catch(() => {});
  } catch {
    // Best-effort real-time sync
  }
}

function withInvalidation(fn, buildTargets, syncOpts = null) {
  return async (...args) => {
    const res = await fn(...args);
    const targets = typeof buildTargets === 'function' ? buildTargets(args, res) : buildTargets;
    if (targets) {
      void invalidateExp(targets).catch(() => {});
    }
    if (syncOpts?.event) {
      const uid =
        typeof syncOpts.getUserId === 'function'
          ? syncOpts.getUserId(args, res)
          : res?.sales_user?._id || res?.sales_user || res?.user?._id || res?.user;
      if (uid) emitSocketSync(syncOpts.event, uid, { id: res?._id || res?.id || '' });
    }
    return res;
  };
}

module.exports = {
  getExpCache,
  invalidateExp,
  withInvalidation,
  emitSocketSync,
};
