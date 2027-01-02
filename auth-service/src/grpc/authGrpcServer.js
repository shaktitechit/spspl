const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');
const { GRPC_PORT, JWT_SECRET, CACHE_GRPC_ADDR } = require('../config/env');
const {
  getRevokedBeforeSeconds,
  redisGetJson,
  redisSetJson,
} = require('../config/redis');
const { getAuthCache } = require('../utils/authCache');
const { loadUserForJwtSub, toReqUser } = require('../modules/auth/mongoUserBridge');
const { logger } = require('../utils/logger');

const USER_CACHE_TTL_MS = 60 * 1000;

function resolveProtoContracts() {
  const dockerPath = '/proto-contracts';
  if (fs.existsSync(dockerPath)) {
    return require(dockerPath);
  }
  return require(path.resolve(__dirname, '../../../proto-contracts'));
}

function toProtoUser(user) {
  if (!user) return null;
  return {
    id: String(user._id || user.id || ''),
    name: String(user.name || ''),
    email: String(user.email || ''),
    phone: String(user.phone || ''),
    department: String(user.department || ''),
    roles: Array.isArray(user.roles) ? user.roles.map(String) : [],
    role_codes: Array.isArray(user.role_codes) ? user.role_codes.map(String) : [],
    role_names: Array.isArray(user.role_names) ? user.role_names.map(String) : [],
    portals: Array.isArray(user.portals)
      ? user.portals.map((p) => ({
          portal_id: String(p.portal_id || ''),
          portal_code: String(p.portal_code || ''),
          portal_name: String(p.portal_name || ''),
          access_roles: Array.isArray(p.access_roles) ? p.access_roles.map(String) : [],
          allowed_devices: Array.isArray(p.allowed_devices) ? p.allowed_devices.map(String) : [],
        }))
      : [],
    is_active: user.is_active !== false,
  };
}

/**
 * Verifies a Bearer JWT and resolves the live user (Redis cache -> MongoDB),
 * honoring Redis revocation timestamps.
 */
async function verifyTokenHandler({ token }) {
  const rawToken = String(token || '').trim();
  if (!rawToken) {
    return { valid: false, user: null, error: 'Missing token' };
  }

  let payload;
  try {
    payload = jwt.verify(rawToken, JWT_SECRET);
  } catch (err) {
    return {
      valid: false,
      user: null,
      error: err?.name || 'invalid_token',
    };
  }

  const sub = payload.sub || payload._id;
  if (sub) {
    const revokedBefore = await getRevokedBeforeSeconds(sub);
    if (revokedBefore > 0 && Number(payload.iat || 0) <= revokedBefore) {
      return { valid: false, user: null, error: 'token_revoked' };
    }
  }

  let user = null;
  if (sub) {
    const cacheKey = `user:${sub}`;
    user = CACHE_GRPC_ADDR
      ? await getAuthCache().get(cacheKey)
      : await redisGetJson(`grpc_user:${sub}`);
    if (!user) {
      user = await loadUserForJwtSub(sub);
      if (user) {
        if (CACHE_GRPC_ADDR) {
          void getAuthCache().set(cacheKey, user, 60);
        } else {
          await redisSetJson(`grpc_user:${sub}`, user, USER_CACHE_TTL_MS);
        }
      }
    }
  }

  if (!user && payload.email) {
    const User = require('../models/User');
    const doc = await User.findOne({ email: payload.email, is_active: { $ne: false } });
    if (doc) user = toReqUser(doc);
  }

  if (
    !user &&
    (payload.department === 'super_admin' ||
      payload.department === 'admin' ||
      payload.roles?.includes('super_admin') ||
      payload.role_codes?.includes('admin'))
  ) {
    user = {
      _id: String(sub || payload._id || 'super_admin'),
      name: payload.name || 'Administrator',
      email: payload.email || 'admin@medicaent.in',
      department: payload.department || 'super_admin',
      roles: Array.isArray(payload.roles) ? payload.roles : ['super_admin'],
      role_codes: Array.isArray(payload.role_codes) ? payload.role_codes : ['super_admin'],
      portals: Array.isArray(payload.portals) ? payload.portals : [],
      is_active: true,
    };
  }

  if (!user) {
    return { valid: false, user: null, error: 'user_not_found' };
  }

  return {
    valid: true,
    user: toProtoUser(user),
    error: '',
  };
}

async function startAuthGrpc() {
  const { startAuthGrpcServer } = resolveProtoContracts();
  const { server, port } = await startAuthGrpcServer({
    port: GRPC_PORT,
    handlers: {
      verifyToken: verifyTokenHandler,
    },
  });
  logger.info({ event: 'startup.grpc_listening', port }, `Auth gRPC server running on port ${port}`);
  return server;
}

module.exports = { startAuthGrpc, verifyTokenHandler };
