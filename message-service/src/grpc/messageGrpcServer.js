const fs = require('fs');
const path = require('path');
const messageService = require('../modules/messages/message.service');
const { logger } = require('../config/logger');

const GRPC_PORT = Number(process.env.GRPC_PORT) || 50054;

function resolveProtoContracts() {
  const dockerPath = '/proto-contracts';
  if (fs.existsSync(dockerPath)) {
    return require(dockerPath);
  }
  return require(path.resolve(__dirname, '../../../proto-contracts'));
}

async function sendMessageHandler(req) {
  if (!req.channel || !req.recipient) {
    return { ok: false, id: '', status: 'failed', error: 'channel and recipient are required' };
  }
  let metadata;
  if (req.metadata_json) {
    try {
      metadata = JSON.parse(req.metadata_json);
    } catch {
      metadata = undefined;
    }
  }
  const msg = await messageService.createAndQueueMessage({
    channel: req.channel,
    recipient: req.recipient,
    subject: req.subject || undefined,
    body: req.body || '',
    order: req.order_id || undefined,
    templateKey: req.template_key || undefined,
    metadata,
  });
  return {
    ok: true,
    id: String(msg?._id || ''),
    status: String(msg?.status || 'queued'),
    error: '',
  };
}

async function startMessageGrpc() {
  const { startMessageGrpcServer } = resolveProtoContracts();
  const { server, port } = await startMessageGrpcServer({
    port: GRPC_PORT,
    handlers: {
      sendMessage: sendMessageHandler,
    },
  });
  logger.info(`message-service gRPC running on port ${port}`);
  return server;
}

module.exports = { startMessageGrpc };
