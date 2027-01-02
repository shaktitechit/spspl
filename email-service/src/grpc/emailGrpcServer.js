const fs = require('fs');
const path = require('path');
const emailService = require('../modules/emails/email.service');
const { logger } = require('../config/logger');

const GRPC_PORT = Number(process.env.GRPC_PORT) || 50058;

function resolveProtoContracts() {
  const dockerPath = '/proto-contracts';
  if (fs.existsSync(dockerPath)) {
    return require(dockerPath);
  }
  return require(path.resolve(__dirname, '../../../proto-contracts'));
}

async function sendEmailHandler(req) {
  if (!req.to || !req.subject) {
    return { ok: false, id: '', status: 'failed', error: 'to and subject are required' };
  }
  let metadata;
  if (req.metadata_json) {
    try {
      metadata = JSON.parse(req.metadata_json);
    } catch {
      metadata = undefined;
    }
  }
  const result = await emailService.sendSingleEmail({
    to: req.to,
    subject: req.subject,
    html: req.html || undefined,
    text: req.text || undefined,
    from: req.from || undefined,
    senderUserId: req.sender_user_id || undefined,
    metadata,
  });
  return {
    ok: true,
    id: String(result?._id || result?.id || ''),
    status: String(result?.status || 'queued'),
    error: '',
  };
}

async function startEmailGrpc() {
  const { startEmailGrpcServer } = resolveProtoContracts();
  const { server, port } = await startEmailGrpcServer({
    port: GRPC_PORT,
    handlers: {
      sendEmail: sendEmailHandler,
    },
  });
  logger.info(`email-service gRPC running on port ${port}`);
  return server;
}

module.exports = { startEmailGrpc };
