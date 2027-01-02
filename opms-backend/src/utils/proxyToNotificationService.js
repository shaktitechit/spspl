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
    const isSseRequest =
      (req.headers.accept && req.headers.accept.includes('text/event-stream')) ||
      req.originalUrl.includes('/stream');

    if (isSseRequest && NOTIFICATION_GRPC_ADDR) {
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

    const targetUrl = `${NOTIFICATION_SERVICE_URL.replace(/\/$/, '')}${req.originalUrl}`;
    const headers = { ...req.headers };
    delete headers.host;
    delete headers['content-length'];

    const axiosConfig = {
      method: req.method,
      url: targetUrl,
      headers,
      responseType: isSseRequest ? 'stream' : 'json',
      validateStatus: () => true,
    };
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      axiosConfig.data = req.body;
    }

    const response = await axios(axiosConfig);

    if (
      isSseRequest ||
      response.headers['content-type']?.includes('text/event-stream')
    ) {
      const outHeaders = {
        ...response.headers,
        'cache-control': 'no-cache, no-transform',
        'x-accel-buffering': 'no',
        connection: 'keep-alive',
      };
      delete outHeaders['content-length'];
      res.writeHead(response.status, outHeaders);
      if (typeof res.flushHeaders === 'function') res.flushHeaders();

      response.data.pipe(res);
      req.on('close', () => {
        if (response.data && typeof response.data.destroy === 'function') {
          response.data.destroy();
        }
      });
      return;
    }

    res.status(response.status).send(response.data);
  } catch (err) {
    next(err);
  }
}

module.exports = { proxyToNotificationService };
