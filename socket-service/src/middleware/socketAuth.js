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

function extractToken(socket) {
  if (socket.handshake.auth && typeof socket.handshake.auth.token === 'string' && socket.handshake.auth.token.trim()) {
    return socket.handshake.auth.token.trim();
  }
  const authHeader = socket.handshake.headers?.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  if (typeof socket.handshake.query?.token === 'string' && socket.handshake.query.token.trim()) {
    return socket.handshake.query.token.trim();
  }
  const cookie = socket.handshake.headers?.cookie;
  if (cookie) {
    const match = cookie.match(
      /(?:^|;\s*)(?:access_token|shakti_session|medica_session)=([^;]+)/i
    );
    if (match?.[1]) {
      return decodeURIComponent(match[1].trim());
    }
  }
  return null;
}

async function socketAuthMiddleware(socket, next) {
  const token = extractToken(socket);
  if (!token) {
    return next(new Error('Authentication token required'));
  }

  const authGrpcAddr = process.env.AUTH_GRPC_ADDR || '';
  if (authGrpcAddr) {
    try {
      const result = await resolveProtoContracts().verifyAuthTokenWithAddr(authGrpcAddr, token);
      if (result) {
        if (result.valid && result.user) {
          socket.user = result.user;
          return next();
        }
        return next(new Error('Invalid or expired token'));
      }
    } catch {
      // gRPC transport error — fall back to local JWT verification
    }
  }

  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const userId = payload.sub || payload._id || payload.id;
    if (!userId) {
      return next(new Error('Invalid token payload'));
    }

    socket.user = {
      _id: String(userId),
      name: payload.name || '',
      email: payload.email || '',
      roles: payload.roles || [],
      exp: payload.exp || null,
    };
    return next();
  } catch (_err) {
    return next(new Error('Invalid or expired token'));
  }
}

module.exports = { socketAuthMiddleware };
