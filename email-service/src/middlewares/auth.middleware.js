/**
 * @fileoverview Internal service key authentication middleware (backend-to-backend only).
 * @module middlewares/auth.middleware
 */
const crypto = require('crypto');
const { INTERNAL_SERVICE_KEY } = require('../config/env');
const { ApiError } = require('../utils/ApiError');

function safeEqual(a, b) {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function authMiddleware(req, _res, next) {
  req.user = null;
  req.isInternalService = false;

  const serviceKey = req.headers['x-internal-service-key'];
  if (INTERNAL_SERVICE_KEY && serviceKey && safeEqual(serviceKey, INTERNAL_SERVICE_KEY)) {
    req.isInternalService = true;
    req.user = {
      _id: 'internal-service',
      name: String(req.headers['x-service-name'] || 'internal-service'),
      roles: ['service'],
    };
  }

  return next();
}

function requireAuth(req, _res, next) {
  if (!INTERNAL_SERVICE_KEY) {
    return next(
      new ApiError(500, 'INTERNAL_SERVICE_KEY is not configured.', undefined, 'AUTH_NOT_CONFIGURED')
    );
  }
  if (!req.isInternalService) {
    return next(
      new ApiError(401, 'Valid X-Internal-Service-Key header is required.', undefined, 'UNAUTHORIZED')
    );
  }
  return next();
}

module.exports = {
  authMiddleware,
  requireAuth,
};
