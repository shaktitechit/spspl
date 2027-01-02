const axios = require('axios');
const { AUTH_SERVICE_URL } = require('../../config/env');
const { ApiError } = require('../../utils/ApiError');

function authBaseUrl() {
  return (AUTH_SERVICE_URL || 'http://auth-service:7003').replace(/\/+$/, '');
}

function extractBearerToken(req) {
  const h = req?.headers?.authorization;
  if (h && h.startsWith('Bearer ')) return h;
  if (typeof req?.query?.token === 'string' && req.query.token.trim()) {
    return `Bearer ${req.query.token.trim()}`;
  }
  if (req?.headers?.cookie) {
    const match = req.headers.cookie.match(/(?:access_token|shakti_session|medica_session)=([^;]+)/i);
    if (match?.[1]) return `Bearer ${decodeURIComponent(match[1].trim())}`;
  }
  return null;
}

async function fetchAuthUsers(req, query = {}) {
  const authHeader = extractBearerToken(req);
  if (!authHeader) throw new ApiError(401, 'Authorization token required');

  try {
    const resp = await axios.get(`${authBaseUrl()}/api/users`, {
      headers: { Authorization: authHeader },
      params: query,
      timeout: 8000,
    });
    const users = resp.data?.data || resp.data?.users || [];
    return Array.isArray(users) ? users : [];
  } catch (err) {
    if (err?.response) {
      throw new ApiError(
        err.response.status || 502,
        err.response.data?.message || 'Failed to fetch users from auth-service'
      );
    }
    throw new ApiError(502, 'auth-service unreachable');
  }
}

async function fetchAuthDepartments(req, query = {}) {
  const authHeader = extractBearerToken(req);
  if (!authHeader) throw new ApiError(401, 'Authorization token required');

  try {
    const resp = await axios.get(`${authBaseUrl()}/api/departments`, {
      headers: { Authorization: authHeader },
      params: query,
      timeout: 8000,
    });
    const departments = resp.data?.data || resp.data?.departments || [];
    return Array.isArray(departments) ? departments : [];
  } catch (err) {
    if (err?.response) {
      throw new ApiError(
        err.response.status || 502,
        err.response.data?.message || 'Failed to fetch departments from auth-service'
      );
    }
    throw new ApiError(502, 'auth-service unreachable');
  }
}

const { getHrmsCache } = require('../../utils/hrmsCache');

module.exports = {
  fetchAuthUsers: (...args) => {
    const cache = getHrmsCache();
    return cache.getOrSet(
      `dir:users:${cache.hashQuery(args[1])}`,
      () => fetchAuthUsers(...args),
      180
    );
  },
  fetchAuthDepartments: (...args) => {
    const cache = getHrmsCache();
    return cache.getOrSet(
      `dir:depts:${cache.hashQuery(args[1])}`,
      () => fetchAuthDepartments(...args),
      180
    );
  },
};
