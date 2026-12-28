const { ApiError } = require('../../utils/ApiError');

const VALID_DEVICES = new Set(['web', 'mobile_app']);

function normalizeDeviceContext(body, headers) {
  const rawDevice = body?.device_type ?? headers?.['x-device-type'];
  const rawPortal = body?.portal_code ?? headers?.['x-portal-code'];

  let deviceType = null;
  if (rawDevice !== undefined && rawDevice !== null && String(rawDevice).trim() !== '') {
    deviceType = String(rawDevice).trim().toLowerCase();
    if (!VALID_DEVICES.has(deviceType)) {
      throw new ApiError(400, 'device_type must be web or mobile_app');
    }
  }

  let portalCode = null;
  if (rawPortal !== undefined && rawPortal !== null && String(rawPortal).trim() !== '') {
    portalCode = String(rawPortal).trim().toLowerCase();
  }

  return { deviceType, portalCode };
}

function validateLoginBody(body, headers) {
  const { email, password } = body || {};
  if (!email || !String(email).trim()) {
    throw new ApiError(400, 'Email is required');
  }
  if (!password || !String(password).trim()) {
    throw new ApiError(400, 'Password is required');
  }
  const { deviceType, portalCode } = normalizeDeviceContext(body, headers);
  return {
    email: String(email).trim().toLowerCase(),
    password: String(password),
    deviceType,
    portalCode,
  };
}

module.exports = { validateLoginBody, normalizeDeviceContext };
