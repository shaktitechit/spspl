const axios = require('axios');
const jwt = require('jsonwebtoken');
const { NOTIFICATION_SERVICE_URL, JWT_SECRET } = require('../config/env');
const { getServiceClients } = require('../grpc/serviceClients');

function getServiceToken() {
  return jwt.sign(
    {
      sub: 'backend-service',
      name: 'Backend Service',
    },
    JWT_SECRET,
    { expiresIn: '1h' }
  );
}

function authHeaders() {
  return {
    Authorization: `Bearer ${getServiceToken()}`,
    'Content-Type': 'application/json',
  };
}

async function createForUser(userId, payload) {
  const { notification } = getServiceClients();
  if (notification) {
    try {
      const ack = await notification.createForUser({
        user_id: String(userId || ''),
        title: String(payload?.title || ''),
        message: String(payload?.message || ''),
        type: String(payload?.type || 'info'),
        module: String(payload?.module || 'system'),
        entity_type: String(payload?.entity_type || ''),
        entity_id: payload?.entity_id ? String(payload.entity_id) : '',
        link: String(payload?.link || ''),
        metadata_json: payload?.metadata ? JSON.stringify(payload.metadata) : '',
      });
      if (ack?.ok) return { _id: ack.id || undefined, ...payload, user: userId };
    } catch (_grpcErr) {
      // Fall back to HTTP notification-service
    }
  }

  try {
    const url = `${NOTIFICATION_SERVICE_URL.replace(/\/$/, '')}/api/notifications/internal/create`;
    const response = await axios.post(url, { userId, payload }, { headers: authHeaders() });
    return response.data?.data;
  } catch (err) {
    console.error('[notificationHelper.createForUser] Error:', err?.message || err);
    return null;
  }
}

async function notifyOrderTransition({ order, fromStatus, nextStatus, actorId }) {
  const { notification } = getServiceClients();
  if (notification) {
    try {
      const ack = await notification.notifyOrderTransition({
        order_json: JSON.stringify(order || {}),
        from_status: String(fromStatus || ''),
        next_status: String(nextStatus || ''),
        actor_id: actorId ? String(actorId) : '',
      });
      if (ack?.ok) return;
    } catch (_grpcErr) {
      // Fall back to HTTP notification-service
    }
  }

  try {
    const url = `${NOTIFICATION_SERVICE_URL.replace(/\/$/, '')}/api/notifications/internal/order-transition`;
    await axios.post(url, { order, fromStatus, nextStatus, actorId }, { headers: authHeaders() });
  } catch (err) {
    console.error('[notificationHelper.notifyOrderTransition] Error:', err?.message || err);
  }
}

module.exports = {
  createForUser,
  notifyOrderTransition,
};
