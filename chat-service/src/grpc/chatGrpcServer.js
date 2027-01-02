const fs = require('fs');
const path = require('path');
const messageService = require('../services/messageService');
const conversationService = require('../services/conversationService');
const { logger } = require('../config/logger');

const GRPC_PORT = Number(process.env.GRPC_PORT) || 50056;

function resolveProtoContracts() {
  const dockerPath = '/proto-contracts';
  return require(
    fs.existsSync(dockerPath) ? dockerPath : path.resolve(__dirname, '../../../proto-contracts')
  );
}

async function sendMessageHandler({ conversation_id, sender_id, type, body }) {
  if (!conversation_id || !sender_id) {
    return { ok: false, message_id: '', json_payload: '', error: 'conversation_id and sender_id are required' };
  }
  try {
    const msg = await messageService.sendMessage(conversation_id, sender_id, {
      type: type || 'text',
      body: body || '',
    });
    return {
      ok: true,
      message_id: String(msg?._id || ''),
      json_payload: JSON.stringify(msg || {}),
      error: '',
    };
  } catch (err) {
    return { ok: false, message_id: '', json_payload: '', error: err?.message || 'send_failed' };
  }
}

async function getUserConversationIdsHandler({ user_id }) {
  if (!user_id) return { conversation_ids: [] };
  const ids = await conversationService.getUserConversationIds(user_id);
  return { conversation_ids: Array.isArray(ids) ? ids.map(String) : [] };
}

async function startChatGrpc() {
  const { startChatGrpcServer } = resolveProtoContracts();
  const { server, port } = await startChatGrpcServer({
    port: GRPC_PORT,
    handlers: {
      sendMessage: sendMessageHandler,
      getUserConversationIds: getUserConversationIdsHandler,
    },
  });
  logger.info(`chat-service gRPC running on port ${port}`);
  return server;
}

module.exports = { startChatGrpc };
