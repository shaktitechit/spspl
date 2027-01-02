const fs = require('fs');
const path = require('path');
const env = require('../config/env');

function resolveProtoContracts() {
  const dockerPath = '/proto-contracts';
  return require(
    fs.existsSync(dockerPath) ? dockerPath : path.resolve(__dirname, '../../../proto-contracts')
  );
}

/**
 * Returns singleton gRPC clients for external backends and services used by hrms-backend.
 */
function getServiceClients() {
  const c = resolveProtoContracts();
  return {
    cache: env.CACHE_GRPC_ADDR ? c.getCacheClient(env.CACHE_GRPC_ADDR) : null,
    db: env.DB_GRPC_ADDR ? c.getDbClient(env.DB_GRPC_ADDR) : null,
    geolocation: env.GEOLOCATION_GRPC_ADDR
      ? c.getGeolocationClient(env.GEOLOCATION_GRPC_ADDR)
      : null,
    message: env.MESSAGE_GRPC_ADDR ? c.getMessageClient(env.MESSAGE_GRPC_ADDR) : null,
    notification: env.NOTIFICATION_GRPC_ADDR
      ? c.getNotificationClient(env.NOTIFICATION_GRPC_ADDR)
      : null,
    email: env.EMAIL_GRPC_ADDR ? c.getEmailClient(env.EMAIL_GRPC_ADDR) : null,
    socket: env.SOCKET_GRPC_ADDR ? c.getSocketClient(env.SOCKET_GRPC_ADDR) : null,
  };
}

module.exports = { getServiceClients };
