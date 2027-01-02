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
 * Returns singleton gRPC clients for all downstream services used by work-planner-backend.
 */
function getServiceClients() {
  const c = resolveProtoContracts();
  return {
    notification: env.NOTIFICATION_GRPC_ADDR
      ? c.getNotificationClient(env.NOTIFICATION_GRPC_ADDR)
      : null,
    message: env.MESSAGE_GRPC_ADDR ? c.getMessageClient(env.MESSAGE_GRPC_ADDR) : null,
    chat: env.CHAT_GRPC_ADDR ? c.getChatClient(env.CHAT_GRPC_ADDR) : null,
    video: env.VIDEO_GRPC_ADDR ? c.getVideoClient(env.VIDEO_GRPC_ADDR) : null,
    audio: env.AUDIO_GRPC_ADDR ? c.getAudioClient(env.AUDIO_GRPC_ADDR) : null,
    socket: env.SOCKET_GRPC_ADDR ? c.getSocketClient(env.SOCKET_GRPC_ADDR) : null,
    product: env.PRODUCT_GRPC_ADDR ? c.getProductClient(env.PRODUCT_GRPC_ADDR) : null,
    party: env.PARTY_GRPC_ADDR ? c.getPartyClient(env.PARTY_GRPC_ADDR) : null,
    geolocation: env.GEOLOCATION_GRPC_ADDR
      ? c.getGeolocationClient(env.GEOLOCATION_GRPC_ADDR)
      : null,
    hrms: env.HRMS_GRPC_ADDR ? c.getHrmsClient(env.HRMS_GRPC_ADDR) : null,
    cache: env.CACHE_GRPC_ADDR ? c.getCacheClient(env.CACHE_GRPC_ADDR) : null,
    db: env.DB_GRPC_ADDR ? c.getDbClient(env.DB_GRPC_ADDR) : null,
  };
}

module.exports = { getServiceClients };
