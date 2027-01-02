const fs = require('fs');
const path = require('path');
const notificationService = require('../modules/notifications/notification.service');
const sse = require('../config/sse');
const { logger } = require('../config/logger');

const GRPC_PORT = Number(process.env.GRPC_PORT) || 50055;

function resolveProtoContracts() {
  const dockerPath = '/proto-contracts';
  if (fs.existsSync(dockerPath)) {
    return require(dockerPath);
  }
  return require(path.resolve(__dirname, '../../../proto-contracts'));
}

async function createForUserHandler(req) {
  if (!req.user_id || !req.title) {
    return { ok: false, id: '', error: 'user_id and title are required' };
  }
  let metadata;
  if (req.metadata_json) {
    try {
      metadata = JSON.parse(req.metadata_json);
    } catch {
      metadata = undefined;
    }
  }
  const created = await notificationService.createForUser(req.user_id, {
    title: req.title,
    message: req.message || '',
    type: req.type || 'info',
    module: req.module || 'system',
    entity_type: req.entity_type || undefined,
    entity_id: req.entity_id || undefined,
    link: req.link || undefined,
    metadata,
  });
  return { ok: true, id: String(created?._id || ''), error: '' };
}

async function notifyOrderTransitionHandler(req) {
  if (!req.order_json) {
    return { ok: false, id: '', error: 'order_json is required' };
  }
  const order = JSON.parse(req.order_json);
  await notificationService.notifyOrderTransition({
    order,
    fromStatus: req.from_status || '',
    nextStatus: req.next_status || '',
    actorId: req.actor_id || '',
  });
  return { ok: true, id: String(order?._id || ''), error: '' };
}

async function streamNotificationsHandler(call) {
  const userId = String(call.request?.user_id || '').trim();
  if (!userId) {
    try {
      call.end();
    } catch {
      // ignore
    }
    return;
  }

  sse.addGrpcClient(userId, call);
  try {
    call.write({
      event: 'connected',
      data_json: JSON.stringify({ userId }),
    });
  } catch {
    sse.removeGrpcClient(userId, call);
    return;
  }

  const heartbeat = setInterval(() => {
    try {
      call.write({ event: 'heartbeat', data_json: '' });
    } catch {
      // ignore; cleanup runs on close/cancelled/error
    }
  }, 25000);
  if (typeof heartbeat.unref === 'function') heartbeat.unref();

  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    clearInterval(heartbeat);
    sse.removeGrpcClient(userId, call);
    try {
      call.end();
    } catch {
      // ignore
    }
  };

  call.on('cancelled', cleanup);
  call.on('close', cleanup);
  call.on('error', cleanup);
}

async function startNotificationGrpc() {
  const { startNotificationGrpcServer } = resolveProtoContracts();
  const { server, port } = await startNotificationGrpcServer({
    port: GRPC_PORT,
    handlers: {
      createForUser: createForUserHandler,
      notifyOrderTransition: notifyOrderTransitionHandler,
      streamNotifications: streamNotificationsHandler,
    },
  });
  logger.info(`notification-service gRPC running on port ${port}`);
  return server;
}

module.exports = { startNotificationGrpc };
