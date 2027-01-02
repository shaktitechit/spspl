const fs = require('fs');
const path = require('path');
const {
  PRODUCT_GRPC_ADDR,
  PARTY_GRPC_ADDR,
  NOTIFICATION_GRPC_ADDR,
  MESSAGE_GRPC_ADDR,
  EMAIL_GRPC_ADDR,
  CACHE_GRPC_ADDR,
  DB_GRPC_ADDR,
  SOCKET_GRPC_ADDR,
} = require('../config/env');

function resolveProtoContracts() {
  const dockerPath = '/proto-contracts';
  if (fs.existsSync(dockerPath)) {
    return require(dockerPath);
  }
  return require(path.resolve(__dirname, '../../../proto-contracts'));
}

function getServiceClients() {
  const contracts = resolveProtoContracts();
  return {
    product: PRODUCT_GRPC_ADDR ? contracts.getProductClient(PRODUCT_GRPC_ADDR) : null,
    party: PARTY_GRPC_ADDR ? contracts.getPartyClient(PARTY_GRPC_ADDR) : null,
    notification: NOTIFICATION_GRPC_ADDR
      ? contracts.getNotificationClient(NOTIFICATION_GRPC_ADDR)
      : null,
    message: MESSAGE_GRPC_ADDR ? contracts.getMessageClient(MESSAGE_GRPC_ADDR) : null,
    email: EMAIL_GRPC_ADDR ? contracts.getEmailClient(EMAIL_GRPC_ADDR) : null,
    cache: CACHE_GRPC_ADDR ? contracts.getCacheClient(CACHE_GRPC_ADDR) : null,
    db: DB_GRPC_ADDR ? contracts.getDbClient(DB_GRPC_ADDR) : null,
    socket: SOCKET_GRPC_ADDR ? contracts.getSocketClient(SOCKET_GRPC_ADDR) : null,
  };
}

module.exports = { getServiceClients };
