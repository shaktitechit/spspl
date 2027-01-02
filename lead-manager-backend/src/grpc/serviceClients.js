const fs = require('fs');
const path = require('path');
const env = require('../config/env');

function resolveProtoContracts() {
  const dockerPath = '/proto-contracts';
  return require(
    fs.existsSync(dockerPath) ? dockerPath : path.resolve(__dirname, '../../../proto-contracts')
  );
}

function getServiceClients() {
  const c = resolveProtoContracts();
  return {
    cache: env.CACHE_GRPC_ADDR ? c.getCacheClient(env.CACHE_GRPC_ADDR) : null,
    db: env.DB_GRPC_ADDR ? c.getDbClient(env.DB_GRPC_ADDR) : null,
    notification: env.NOTIFICATION_GRPC_ADDR
      ? c.getNotificationClient(env.NOTIFICATION_GRPC_ADDR)
      : null,
    message: env.MESSAGE_GRPC_ADDR ? c.getMessageClient(env.MESSAGE_GRPC_ADDR) : null,
  };
}

module.exports = { getServiceClients };
