const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../config/env');

function resolveProtoContracts() {
  const dockerPath = '/proto-contracts';
  return require(
    fs.existsSync(dockerPath) ? dockerPath : path.resolve(__dirname, '../../../proto-contracts')
  );
}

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

async function requireAuth(req, res, next) {
  const token = extractToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  const authGrpcAddr = process.env.AUTH_GRPC_ADDR || '';
  if (authGrpcAddr) {
    try {
      const result = await resolveProtoContracts().verifyAuthTokenWithAddr(authGrpcAddr, token);
      if (result) {
        if (result.valid && result.user) {
          req.user = result.user;
          return next();
        }
        return res.status(401).json({ error: 'Invalid or expired token' });
      }
    } catch {
      // gRPC transport error — fall back to local JWT verification
    }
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
