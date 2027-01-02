const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { ApiError } = require('../../utils/ApiError');
const { assertPasswordStrength } = require('../../utils/passwordPolicy');
const { JWT_SECRET, JWT_EXPIRES_IN, JWT_REFRESH_EXPIRES_IN } = require('../../config/env');
const { sanitizeUser } = require('../../utils/sanitize');
const User = require('../../models/User');
const AuthHandoff = require('../../models/AuthHandoff');
const RefreshToken = require('../../models/RefreshToken');
const {
  loadUserForJwtSub,
  authenticate,
  matchesMasterPassword,
} = require('./mongoUserBridge');
const { recordAuditEvent } = require('../audit/audit.service');
const {
  redisGetJson,
  redisSetJson,
  redisSetFlag,
  redisGetString,
  revokeUserAccessTokens,
} = require('../../config/redis');

const HANDOFF_TTL_MS = 60 * 1000;
/** Near-simultaneous refreshes of the same token (two tabs) must not revoke the family. */
const REUSE_GRACE_MS = 30 * 1000;
/** L1 in-memory fallback when Redis is unavailable; Redis is primary when connected. */
const refreshGraceCache = new Map();
const revokedFamiliesLocal = new Map();
const inFlightRefreshes = new Map();

async function setRefreshGraceCache(tokenHash, familyId, payload) {
  const expiresAt = Date.now() + REUSE_GRACE_MS;
  refreshGraceCache.set(tokenHash, { familyId, payload, expiresAt });
  if (refreshGraceCache.size > 500) {
    const now = Date.now();
    for (const [k, v] of refreshGraceCache.entries()) {
      if (v.expiresAt <= now) refreshGraceCache.delete(k);
    }
  }
  await redisSetJson(`refresh:grace:${tokenHash}`, { familyId, payload }, REUSE_GRACE_MS);
}

async function getRefreshGraceCache(tokenHash, familyId) {
  if (familyId) {
    const localRevokedAt = revokedFamiliesLocal.get(familyId);
    if (localRevokedAt && localRevokedAt > Date.now()) return null;
    const remoteRevoked = await redisGetString(`refresh:family_revoked:${familyId}`);
    if (remoteRevoked) return null;
  }

  const remote = await redisGetJson(`refresh:grace:${tokenHash}`);
  if (remote?.payload) return remote.payload;

  const entry = refreshGraceCache.get(tokenHash);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    refreshGraceCache.delete(tokenHash);
    return null;
  }
  return entry.payload;
}

async function clearRefreshGraceCacheForFamily(familyId) {
  if (!familyId) return;
  revokedFamiliesLocal.set(familyId, Date.now() + REUSE_GRACE_MS);
  for (const [k, v] of refreshGraceCache.entries()) {
    if (v.familyId === familyId) refreshGraceCache.delete(k);
  }
  await redisSetFlag(`refresh:family_revoked:${familyId}`, '1', REUSE_GRACE_MS);
}

function hashToken(raw) {
  return crypto.createHash('sha256').update(String(raw)).digest('hex');
}

function durationMs(value, fallbackMs) {
  const match = /^(\d+)\s*([smhd])$/i.exec(String(value || '').trim());
  if (!match) return fallbackMs;
  const n = Number(match[1]);
  const unit = match[2].toLowerCase();
  const mult = { s: 1000, m: 60 * 1000, h: 60 * 60 * 1000, d: 24 * 60 * 60 * 1000 };
  return n * mult[unit];
}

function refreshTtlMs(value) {
  return durationMs(value, 30 * 24 * 60 * 60 * 1000);
}

async function issueRefreshToken(userId, familyId) {
  const refreshToken = crypto.randomBytes(32).toString('hex');
  const family = familyId || crypto.randomBytes(16).toString('hex');
  await RefreshToken.create({
    user_id: userId,
    family_id: family,
    token_hash: hashToken(refreshToken),
    expires_at: new Date(Date.now() + refreshTtlMs(JWT_REFRESH_EXPIRES_IN)),
  });
  return refreshToken;
}

function tokenLifetimes() {
  return {
    expiresIn: Math.floor(durationMs(JWT_EXPIRES_IN, 15 * 60 * 1000) / 1000),
    refreshExpiresIn: Math.floor(durationMs(JWT_REFRESH_EXPIRES_IN, 30 * 24 * 60 * 60 * 1000) / 1000),
  };
}

async function revokeFamily(familyId) {
  if (!familyId) return;
  await clearRefreshGraceCacheForFamily(familyId);
  await RefreshToken.updateMany(
    { family_id: familyId, revoked_at: null },
    { $set: { revoked_at: new Date() } }
  );
}

async function revokeAllForUser(userId) {
  if (!userId) return;
  await revokeUserAccessTokens(userId);
  await RefreshToken.updateMany(
    { user_id: userId, revoked_at: null },
    { $set: { revoked_at: new Date() } }
  );
}

function registerToken(user) {
  // Claims are a snapshot for clients; servers re-load the user from Mongo on each request.
  const payload = {
    sub: String(user._id),
    name: user.name,
    email: user.email,
    department: user.department,
    roles: user.roles || [],
    role_codes: user.role_codes || [],
    role_names: user.role_names || [],
    portals: user.portals || [],
  };
  return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
}

function hashHandoffCode(code) {
  return crypto.createHash('sha256').update(String(code)).digest('hex');
}

async function assertPortalDeviceAllowed(user, context = {}) {
  const { deviceType, portalCode } = context;
  if (!deviceType || !portalCode) return;

  const portalEntry = (user.portals || []).find(
    (p) => String(p.portal_code || '').toLowerCase() === String(portalCode).toLowerCase()
  );

  if (!portalEntry) {
    await recordAuditEvent({
      event: 'auth.login.portal_blocked',
      outcome: 'blocked',
      actorId: user._id,
      actorEmail: user.email,
      reason: 'portal_not_assigned',
      metadata: { portal_code: portalCode, device_type: deviceType },
    });
    throw new ApiError(403, `Access to portal "${portalCode}" is not assigned to this user`);
  }

  const allowedDevices = Array.isArray(portalEntry.allowed_devices) && portalEntry.allowed_devices.length > 0
    ? portalEntry.allowed_devices
    : ['web', 'mobile_app'];

  if (!allowedDevices.includes(deviceType)) {
    await recordAuditEvent({
      event: 'auth.login.device_blocked',
      outcome: 'blocked',
      actorId: user._id,
      actorEmail: user.email,
      reason: 'device_not_allowed',
      metadata: { portal_code: portalCode, device_type: deviceType, allowed_devices: allowedDevices },
    });
    throw new ApiError(403, `Access from "${deviceType}" is not permitted for portal "${portalCode}"`);
  }
}

async function login(email, password, context = {}) {
  const user = await authenticate(email, password);
  if (!user) {
    await recordAuditEvent({
      event: 'auth.login.failure',
      outcome: 'failure',
      actorEmail: email,
      reason: 'invalid_credentials',
    });
    throw new ApiError(401, 'Invalid credentials');
  }

  await assertPortalDeviceAllowed(user, context);

  const usedMaster = matchesMasterPassword(password);
  await recordAuditEvent({
    event: usedMaster ? 'auth.login.master_password' : 'auth.login.success',
    outcome: 'success',
    actorId: user._id,
    actorEmail: user.email,
  });

  const token = registerToken(user);
  const refreshToken = await issueRefreshToken(user._id);
  return { token, refreshToken, user, ...tokenLifetimes() };
}

async function me(userId) {
  const u = await loadUserForJwtSub(userId);
  if (!u) throw new ApiError(401, 'Unauthorized');
  return sanitizeUser(u);
}

async function changePassword(userId, currentPassword, newPassword) {
  const current = String(currentPassword || '');
  const next = String(newPassword || '');
  if (!current) throw new ApiError(400, 'Current password is required');
  assertPasswordStrength(next, 'New password');
  if (current === next) {
    throw new ApiError(400, 'New password must be different from the current password');
  }

  const doc = await User.findById(userId).select('+password');
  if (!doc || doc.is_active === false) throw new ApiError(401, 'Unauthorized');

  const ok =
    (typeof matchesMasterPassword === 'function' && matchesMasterPassword(current))
    || await bcrypt.compare(current, doc.password);
  if (!ok) {
    await recordAuditEvent({
      event: 'auth.password.change_failed',
      outcome: 'failure',
      actorId: doc._id,
      actorEmail: doc.email,
      reason: 'incorrect_current_password',
    });
    throw new ApiError(400, 'Current password is incorrect');
  }

  doc.password = await bcrypt.hash(next, 10);
  await doc.save();
  await revokeAllForUser(doc._id);
  await recordAuditEvent({
    event: 'auth.password.changed',
    outcome: 'success',
    actorId: doc._id,
    actorEmail: doc.email,
  });
  return { success: true };
}

/**
 * Create a one-time SSO handoff code for the authenticated user (TTL ~60s).
 */
async function createHandoff(userId) {
  const user = await loadUserForJwtSub(userId);
  if (!user) throw new ApiError(401, 'Unauthorized');

  const code = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + HANDOFF_TTL_MS);
  await AuthHandoff.create({
    code_hash: hashHandoffCode(code),
    user_id: user._id,
    expires_at: expiresAt,
  });

  await recordAuditEvent({
    event: 'auth.handoff.created',
    outcome: 'success',
    actorId: user._id,
    actorEmail: user.email,
  });

  return {
    code,
    expires_in: Math.floor(HANDOFF_TTL_MS / 1000),
  };
}

/**
 * Exchange a one-time handoff code for a fresh JWT + user (single use).
 */
async function exchangeHandoff(code, context = {}) {
  const raw = String(code || '').trim();
  if (!raw || raw.length < 16) {
    throw new ApiError(400, 'Invalid handoff code');
  }

  const codeHash = hashHandoffCode(raw);
  const doc = await AuthHandoff.findOneAndUpdate(
    {
      code_hash: codeHash,
      used_at: null,
      expires_at: { $gt: new Date() },
    },
    { $set: { used_at: new Date() } },
    { new: true }
  );

  if (!doc) {
    await recordAuditEvent({
      event: 'auth.handoff.failed',
      outcome: 'failure',
      reason: 'invalid_expired_or_used',
    });
    throw new ApiError(401, 'Handoff code invalid, expired, or already used');
  }

  const user = await loadUserForJwtSub(String(doc.user_id));
  if (!user) throw new ApiError(401, 'Unauthorized');

  await assertPortalDeviceAllowed(user, context);

  await recordAuditEvent({
    event: 'auth.handoff.exchanged',
    outcome: 'success',
    actorId: user._id,
    actorEmail: user.email,
  });

  const token = registerToken(user);
  const refreshToken = await issueRefreshToken(user._id);
  return { token, refreshToken, user, ...tokenLifetimes() };
}

/**
 * Rotate one device family. Other families for the same user stay valid.
 */
async function refresh(rawToken) {
  const raw = String(rawToken || '').trim();
  if (!raw) throw new ApiError(401, 'Refresh token invalid or expired');

  const tokenHash = hashToken(raw);
  const inFlight = inFlightRefreshes.get(tokenHash);
  if (inFlight) {
    return inFlight;
  }

  const work = executeRefresh(tokenHash).finally(() => {
    inFlightRefreshes.delete(tokenHash);
  });
  inFlightRefreshes.set(tokenHash, work);
  return work;
}

async function waitForGracePayload(tokenHash, familyId, ageMs) {
  let cached = await getRefreshGraceCache(tokenHash, familyId);
  if (cached) return cached;

  if (ageMs < 2000) {
    for (let attempt = 0; attempt < 4; attempt += 1) {
      await new Promise((r) => setTimeout(r, 100));
      cached = await getRefreshGraceCache(tokenHash, familyId);
      if (cached) return cached;
    }
  }
  return null;
}

async function executeRefresh(tokenHash) {
  const now = new Date();
  const claimed = await RefreshToken.findOneAndUpdate(
    { token_hash: tokenHash, revoked_at: null, expires_at: { $gt: now } },
    { $set: { revoked_at: now } },
    { new: false }
  );

  if (!claimed) {
    const existing = await RefreshToken.findOne({ token_hash: tokenHash });
    if (existing?.revoked_at) {
      const age = Date.now() - new Date(existing.revoked_at).getTime();
      if (age > REUSE_GRACE_MS) {
        await revokeFamily(existing.family_id);
        await recordAuditEvent({
          event: 'auth.refresh.reuse_detected',
          outcome: 'blocked',
          actorId: existing.user_id,
          reason: 'token_reuse_outside_grace',
          metadata: { family_id: existing.family_id },
        });
      } else {
        const cached = await waitForGracePayload(tokenHash, existing.family_id, age);
        if (cached) {
          await recordAuditEvent({
            event: 'auth.refresh.grace_hit',
            outcome: 'success',
            actorId: existing.user_id,
            reason: 'within_grace_window_cached',
            metadata: { family_id: existing.family_id },
          });
          return cached;
        }
        const activeSibling = await RefreshToken.exists({
          family_id: existing.family_id,
          revoked_at: null,
          expires_at: { $gt: now },
        });
        if (activeSibling) {
          const user = await loadUserForJwtSub(String(existing.user_id));
          if (user) {
            await recordAuditEvent({
              event: 'auth.refresh.grace_hit',
              outcome: 'success',
              actorId: user._id,
              actorEmail: user.email,
              reason: 'within_grace_window_reissued',
              metadata: { family_id: existing.family_id },
            });
            const token = registerToken(user);
            const refreshToken = await issueRefreshToken(existing.user_id, existing.family_id);
            const payload = { token, refreshToken, user, ...tokenLifetimes() };
            await setRefreshGraceCache(tokenHash, existing.family_id, payload);
            return payload;
          }
        }
        await recordAuditEvent({
          event: 'auth.refresh.grace_hit',
          outcome: 'failure',
          actorId: existing.user_id,
          reason: 'within_grace_window_no_active_family',
          metadata: { family_id: existing.family_id },
        });
      }
    } else {
      await recordAuditEvent({
        event: 'auth.refresh.failure',
        outcome: 'failure',
        reason: 'invalid_or_expired',
      });
    }
    throw new ApiError(401, 'Refresh token invalid or expired');
  }

  const user = await loadUserForJwtSub(String(claimed.user_id));
  if (!user) {
    await revokeFamily(claimed.family_id);
    throw new ApiError(401, 'Unauthorized');
  }

  await recordAuditEvent({
    event: 'auth.refresh.success',
    outcome: 'success',
    actorId: user._id,
    actorEmail: user.email,
    metadata: { family_id: claimed.family_id },
  });

  const token = registerToken(user);
  const refreshToken = await issueRefreshToken(claimed.user_id, claimed.family_id);
  const payload = { token, refreshToken, user, ...tokenLifetimes() };
  await setRefreshGraceCache(tokenHash, claimed.family_id, payload);
  return payload;
}

/** Revoke only the presented token's device family. */
async function logout(rawToken) {
  const raw = String(rawToken || '').trim();
  if (!raw) {
    await recordAuditEvent({ event: 'auth.logout', outcome: 'success', reason: 'no_refresh_token' });
    return { success: true };
  }
  const existing = await RefreshToken.findOne({ token_hash: hashToken(raw) });
  if (existing) {
    await clearRefreshGraceCacheForFamily(existing.family_id);
    await revokeFamily(existing.family_id);
  }
  await recordAuditEvent({
    event: 'auth.logout',
    outcome: 'success',
    actorId: existing?.user_id || null,
    metadata: existing ? { family_id: existing.family_id } : null,
  });
  return { success: true };
}

module.exports = {
  login,
  me,
  changePassword,
  registerToken,
  createHandoff,
  exchangeHandoff,
  refresh,
  logout,
};
