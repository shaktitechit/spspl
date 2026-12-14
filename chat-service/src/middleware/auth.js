const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../config/env');
const { ApiError } = require('../utils/ApiError');

function extractToken(req) {
  const h = req.headers.authorization;
  if (h && h.startsWith('Bearer ')) {
    return h.slice(7).trim();
  }
  if (typeof req.query?.token === 'string' && req.query.token.trim()) {
    return req.query.token.trim();
  }
  if (typeof req.query?.access_token === 'string' && req.query.access_token.trim()) {
    return req.query.access_token.trim();
  }
  if (req.headers['x-access-token']) {
    return String(req.headers['x-access-token']).trim();
  }
  if (req.headers.cookie) {
    const match = req.headers.cookie.match(
      /(?:^|;\s*)(?:access_token|shakti_session|medica_session)=([^;]+)/i
    );
    if (match?.[1]) {
      return decodeURIComponent(match[1].trim());
    }
  }
  return null;
}

function authMiddleware(req, res, next) {
  req.user = null;
  const rawToken = extractToken(req);
  if (!rawToken) return next();

  try {
    const payload = jwt.verify(rawToken, JWT_SECRET);
    req.user = {
      _id: String(payload.sub || payload._id || payload.id),
      name: payload.name,
      email: payload.email,
      department: payload.department,
      roles: payload.roles || [],
    };
  } catch (_err) {
    // Leave req.user as null so requireAuth handles 401 uniformly
  }
  return next();
}

function requireAuth(req, res, next) {
  if (!req.user || !req.user._id) {
    return next(new ApiError(401, 'Authentication required'));
  }
  return next();
}

module.exports = {
  authMiddleware,
  requireAuth,
};
