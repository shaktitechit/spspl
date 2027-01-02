/**
 * @fileoverview Posts notifications to notification-service (shared in-app / SSE / push).
 * @module utils/notificationHelper
 */
const axios = require('axios');
const jwt = require('jsonwebtoken');
const { NOTIFICATION_SERVICE_URL, JWT_SECRET } = require('../config/env');
const { getServiceClients } = require('../grpc/serviceClients');
const { logger } = require('./logger');

function getServiceToken() {
  return jwt.sign(
    {
      sub: 'lead-manager-service',
      name: 'Lead Manager Service',
    },
    JWT_SECRET,
    { expiresIn: '1h' }
  );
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
        module: String(payload?.module || 'lead_manager'),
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
    const response = await axios.post(
      url,
      { userId, payload },
      {
        timeout: 10000,
        headers: {
          Authorization: `Bearer ${getServiceToken()}`,
          'Content-Type': 'application/json',
        },
      }
    );
    return response.data?.data ?? null;
  } catch (err) {
    logger.error(`[notificationHelper.createForUser] ${err?.message || err}`);
    return null;
  }
}

module.exports = {
  createForUser,
};
