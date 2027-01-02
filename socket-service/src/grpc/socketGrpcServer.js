const fs = require('fs');
const path = require('path');
const { isUserOnline } = require('../services/presenceService');
const { logger } = require('../config/logger');

const GRPC_PORT = Number(process.env.GRPC_PORT) || 50062;

function resolveProtoContracts() {
  const dockerPath = '/proto-contracts';
  return require(
    fs.existsSync(dockerPath) ? dockerPath : path.resolve(__dirname, '../../../proto-contracts')
  );
}

function parsePayload(payloadJson) {
  if (!payloadJson) return {};
  try {
    return JSON.parse(payloadJson);
  } catch {
    return { raw: payloadJson };
  }
}

async function startSocketGrpc(io) {
  const { startSocketGrpcServer } = resolveProtoContracts();
  const { server, port } = await startSocketGrpcServer({
    port: GRPC_PORT,
    handlers: {
      emitToUser: async ({ user_id, event, payload_json }) => {
        if (!user_id || !event) return { ok: false };
        io.to(`user:${user_id}`).emit(event, parsePayload(payload_json));
        return { ok: true };
      },
      emitToRoom: async ({ room, event, payload_json }) => {
        if (!room || !event) return { ok: false };
        io.to(room).emit(event, parsePayload(payload_json));
        return { ok: true };
      },
      getOnlineUsers: async ({ user_ids }) => {
        const ids = Array.isArray(user_ids) ? user_ids.filter(Boolean) : [];
        const checks = await Promise.all(
          ids.map(async (id) => ((await isUserOnline(id)) ? String(id) : null))
        );
        return { online_user_ids: checks.filter(Boolean) };
      },
    },
  });
  logger.info(`socket-service gRPC listening on port ${port}`);
  return server;
}

module.exports = { startSocketGrpc };
