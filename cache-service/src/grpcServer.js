const fs = require('fs');
const path = require('path');
const store = require('./redisStore');

const GRPC_PORT = Number(process.env.GRPC_PORT) || 50059;

function resolveProtoContracts() {
  const dockerPath = '/proto-contracts';
  return require(fs.existsSync(dockerPath) ? dockerPath : path.resolve(__dirname, '../../proto-contracts'));
}

async function startCacheGrpc() {
  const { startCacheGrpcServer } = resolveProtoContracts();
  const { server, port } = await startCacheGrpcServer({
    port: GRPC_PORT,
    handlers: {
      get: ({ namespace, key }) => store.cacheGet(namespace, key),
      set: ({ namespace, key, value_json, ttl_sec }) =>
        store.cacheSet(namespace, key, value_json, ttl_sec),
      mget: ({ namespace, keys }) => store.cacheMGet(namespace, keys),
      mset: ({ namespace, entries, ttl_sec }) =>
        store.cacheMSet(namespace, entries, ttl_sec),
      del: ({ namespace, key }) => store.cacheDelete(namespace, key),
      delMany: ({ namespace, keys }) => store.cacheDeleteMany(namespace, keys),
      invalidatePrefix: ({ namespace, prefix }) =>
        store.cacheInvalidatePrefix(namespace, prefix),
      getStats: () => store.getStats(),
    },
  });
  console.log(`[cache-service] gRPC server running on port ${port}`);
  return server;
}

module.exports = { startCacheGrpc };
