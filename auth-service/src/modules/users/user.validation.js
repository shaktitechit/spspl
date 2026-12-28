const { ApiError } = require('../../utils/ApiError');
const { assertPasswordStrength } = require('../../utils/passwordPolicy');

const PATCH_KEYS = ['name', 'email', 'phone', 'password', 'department', 'roles', 'portals', 'is_active'];
const VALID_DEVICES = new Set(['web', 'mobile_app']);

function assertPortalsValid(portals) {
  if (!Array.isArray(portals)) {
    throw new ApiError(400, 'portals must be an array');
  }
  for (const item of portals) {
    if (!item || typeof item !== 'object') continue;
    if (item.allowed_devices !== undefined) {
      if (!Array.isArray(item.allowed_devices)) {
        throw new ApiError(400, 'portals[].allowed_devices must be an array');
      }
      const normalized = item.allowed_devices
        .map((d) => String(d || '').trim().toLowerCase())
        .filter((d) => VALID_DEVICES.has(d));
      if (normalized.length === 0) {
        throw new ApiError(400, 'At least one allowed device (web or mobile_app) is required per portal');
      }
      if (normalized.length !== item.allowed_devices.length) {
        throw new ApiError(400, 'allowed_devices may only contain web or mobile_app');
      }
    }
  }
}

function assertCreate(body) {
  if (!body || typeof body !== 'object') throw new ApiError(400, 'JSON body required');
  if (!body.name || !body.email || !body.password || !body.department) {
    throw new ApiError(400, 'name, email, password, and department are required');
  }
  assertPasswordStrength(body.password);
  if (typeof body.department !== 'string' || !body.department.trim()) {
    throw new ApiError(400, 'department must be a non-empty string code');
  }
  if (body.roles !== undefined && !Array.isArray(body.roles)) {
    throw new ApiError(400, 'roles must be an array');
  }
  if (body.portals !== undefined) {
    assertPortalsValid(body.portals);
  }
}

function assertPatch(body) {
  if (!body || typeof body !== 'object') throw new ApiError(400, 'JSON body required');
  const touched = PATCH_KEYS.filter((k) => Object.prototype.hasOwnProperty.call(body, k));
  if (touched.length === 0) {
    throw new ApiError(
      400,
      `Provide at least one of: ${PATCH_KEYS.join(', ')}`
    );
  }
  if (body.password !== undefined) {
    assertPasswordStrength(body.password);
  }
  if (body.department !== undefined && (typeof body.department !== 'string' || !body.department.trim())) {
    throw new ApiError(400, 'department must be a non-empty string code');
  }
  if (body.roles !== undefined && !Array.isArray(body.roles)) {
    throw new ApiError(400, 'roles must be an array');
  }
  if (body.portals !== undefined) {
    assertPortalsValid(body.portals);
  }
}

module.exports = { assertCreate, assertPatch };
