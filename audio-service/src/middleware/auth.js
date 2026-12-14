const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../config/env');

function extractToken(req) {
  const h = req.headers.authorization;
  if (h && h.startsWith('Bearer ')) return h.slice(7).trim();
  if (req.headers.cookie) {
    const match = req.headers.cookie.match(
      /(?:^|;\s*)(?:access_token|shakti_session|medica_session)=([^;]+)/i
    );
    if (match?.[1]) return decodeURIComponent(match[1].trim());
  }
  return null;
}

function requireAuth(req, res, next) {
  const token = extractToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const userId = payload.sub || payload._id || payload.id;
    if (!userId) {
      return res.status(401).json({ error: 'Invalid token payload' });
    }
    req.user = {
      _id: String(userId),
      name: payload.name || 'Teammate',
    };
    return next();
  } catch (_err) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

module.exports = { requireAuth };
