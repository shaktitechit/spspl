const fs = require('fs');
const path = require('path');
const { AccessToken, TrackSource } = require('livekit-server-sdk');
const { LIVEKIT_API_KEY, LIVEKIT_API_SECRET, LIVEKIT_PUBLIC_URL } = require('../config/env');
const { logger } = require('../config/logger');

const GRPC_PORT = Number(process.env.GRPC_PORT) || 50061;

function resolveProtoContracts() {
  const dockerPath = '/proto-contracts';
  return require(
    fs.existsSync(dockerPath) ? dockerPath : path.resolve(__dirname, '../../../proto-contracts')
  );
}

async function issueRoomTokenHandler({ room_id, user_id, user_name }) {
  if (!LIVEKIT_API_KEY || !LIVEKIT_API_SECRET) {
    return { ok: false, token: '', ws_url: '', room_id: '', error: 'LiveKit credentials not configured' };
  }
  if (!room_id || !user_id) {
    return { ok: false, token: '', ws_url: '', room_id: '', error: 'room_id and user_id are required' };
  }
  const at = new AccessToken(LIVEKIT_API_KEY, LIVEKIT_API_SECRET, {
    identity: String(user_id),
    name: String(user_name || 'Teammate'),
    ttl: '2h',
  });
  at.addGrant({
    roomJoin: true,
    room: String(room_id),
    canPublish: true,
    canSubscribe: true,
    canPublishSources: [
      TrackSource.CAMERA,
      TrackSource.MICROPHONE,
      TrackSource.SCREEN_SHARE,
      TrackSource.SCREEN_SHARE_AUDIO,
    ],
  });
  const token = await at.toJwt();
  return { ok: true, token, ws_url: LIVEKIT_PUBLIC_URL, room_id: String(room_id), error: '' };
}

async function startVideoGrpc() {
  const { startVideoGrpcServer } = resolveProtoContracts();
  const { server, port } = await startVideoGrpcServer({
    port: GRPC_PORT,
    handlers: { issueRoomToken: issueRoomTokenHandler },
  });
  logger.info(`video-service gRPC listening on port ${port}`);
  return server;
}

module.exports = { startVideoGrpc };
