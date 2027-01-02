const fs = require('fs');
const path = require('path');
const axios = require('axios');
const jwt = require('jsonwebtoken');
const { NOTIFICATION_SERVICE_URL, NOTIFICATION_GRPC_ADDR, AUTH_GRPC_ADDR, JWT_SECRET } = require('../config/env');
const { getServiceClients } = require('../grpc/serviceClients');

function resolveProtoContracts() {
  const dockerPath = '/proto-contracts';
  if (fs.existsSync(dockerPath)) {
    return require(dockerPath);
  }
  return require(path.resolve(__dirname, '../../../proto-contracts'));
}

async function resolveStreamUserId(req, contracts) {
  const existing = req.user?._id || req.user?.id || req.user?.sub;
  if (existing) return String(existing);

  let rawToken = null;
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    rawToken = authHeader.slice(7).trim();
  } else if (typeof req.query?.token === 'string' && req.query.token.trim()) {
    rawToken = req.query.token.trim();
  }
  if (!rawToken) return null;

  if (AUTH_GRPC_ADDR && typeof contracts.verifyAuthTokenWithAddr === 'function') {
    try {
      const grpcRes = await contracts.verifyAuthTokenWithAddr(AUTH_GRPC_ADDR, rawToken);
      if (grpcRes?.valid && grpcRes.user) {
        const uid = grpcRes.user._id || grpcRes.user.id || grpcRes.user.sub;
        if (uid) return String(uid);
      }
      if (grpcRes && grpcRes.valid === false) return null;
    } catch {
      // Fall through to local JWT verification if auth gRPC is unreachable
    }
  }

  if (JWT_SECRET) {
    try {
      const payload = jwt.verify(rawToken, JWT_SECRET);
      const uid = payload?.sub || payload?.id || payload?._id;
      if (uid) return String(uid);
    } catch {
      return null;
    }
  }
  return null;
}

async function proxyToNotificationService(req, res, next) {
  try {
    const isStream = req.headers.accept === 'text/event-stream' || req.originalUrl.includes('/stream');
    if (isStream && NOTIFICATION_GRPC_ADDR) {
      const { notification } = getServiceClients();
      if (notification) {
        const contracts = resolveProtoContracts();
        const userId = await resolveStreamUserId(req, contracts);
        if (!userId) {
          return res.status(401).json({ success: false, message: 'Authentication required' });
        }
        contracts.bridgeNotificationSse(req, res, { notificationClient: notification, userId });
        return;
      }
    }

    const base = (NOTIFICATION_SERVICE_URL || 'http://notification-service:7012').replace(/\/$/, '');
    const targetUrl = `${base}${req.originalUrl}`;
    const headers = { ...req.headers };
    delete headers.host;

    const response = await axios({
      method: req.method,
      url: targetUrl,
      data: req.body,
      headers,
      responseType: isStream ? 'stream' : 'json',
      validateStatus: () => true,
    });

    if (isStream || response.headers['content-type']?.includes('text/event-stream')) {
      const streamHeaders = {
        ...response.headers,
      };
      if (req.headers.origin) {
        streamHeaders['access-control-allow-origin'] = req.headers.origin;
        streamHeaders['access-control-allow-credentials'] = 'true';
      }
      res.writeHead(response.status, streamHeaders);
      response.data.pipe(res);
      return;
    }

    res.status(response.status).send(response.data);
  } catch (err) {
    if (err.code === 'ECONNREFUSED') {
      if (req.method === 'GET') {
        return res.status(200).json({ success: true, data: [] });
      }
      return res.status(503).json({
        success: false,
        message: 'Notification service temporarily unavailable',
      });
    }
    next(err);
  }
}

module.exports = { proxyToNotificationService };
