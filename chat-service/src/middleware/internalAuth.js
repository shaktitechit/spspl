const crypto = require('crypto');
const { INTERNAL_API_KEY } = require('../config/env');
const { ApiError } = require('../utils/ApiError');

function requireInternalAuth(req, res, next) {
  if (!INTERNAL_API_KEY) {
    return next(new ApiError(500, 'INTERNAL_API_KEY is not configured'));
  }
  const provided = req.headers['x-internal-key'];
  if (!provided || typeof provided !== 'string') {
    return next(new ApiError(401, 'Missing X-Internal-Key header'));
  }

  const a = Buffer.from(provided);
  const b = Buffer.from(INTERNAL_API_KEY);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return next(new ApiError(403, 'Invalid internal API key'));
  }
  return next();
}

module.exports = { requireInternalAuth };
