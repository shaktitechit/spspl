/**
 * @fileoverview Auth routes for hrms-backend (proxies to auth-service and enforces hrms admin access).
 * @module modules/auth/auth.routes
 */
const express = require('express');
const axios = require('axios');
const asyncHandler = require('../../utils/asyncHandler');
const { ApiError } = require('../../utils/ApiError');
const { AUTH_SERVICE_URL } = require('../../config/env');
const { requireAuth } = require('../../middlewares/auth.middleware');
const { requireHrmsAccess } = require('../../middlewares/hrmsAuth.middleware');
const { checkHrmsAuth, getHrmsAccessRoles } = require('./auth.constants');

const router = express.Router();

function authBaseUrl() {
  return (AUTH_SERVICE_URL || 'http://auth-service:7003').replace(/\/+$/, '');
}

function forwardAuthError(err, next) {
  if (err?.response) {
    const status = err.response.status || 502;
    const msg =
      err.response.data?.message ||
      err.response.data?.error ||
      'Authentication service error';
    return next(new ApiError(status, msg, err.response.data?.details));
  }
  return next(new ApiError(502, 'auth-service unreachable'));
}

/**
 * POST /api/auth/login
 * Authenticates via auth-service and verifies user has hrms portal access with admin role.
 */
router.post(
  '/login',
  asyncHandler(async (req, res, next) => {
    try {
      const resp = await axios.post(`${authBaseUrl()}/api/auth/login`, req.body, {
        headers: {
          'Content-Type': 'application/json',
          ...(req.headers['user-agent'] ? { 'User-Agent': req.headers['user-agent'] } : {}),
        },
        timeout: 8000,
      });

      const payload = resp.data || {};
      const user = payload.user || payload.data?.user;

      const check = checkHrmsAuth(user);
      if (!check.allowed) {
        return next(new ApiError(403, check.message, { reason: check.reason }));
      }

      if (resp.headers['set-cookie']) {
        res.setHeader('set-cookie', resp.headers['set-cookie']);
      }

      return res.status(resp.status).json({
        ...payload,
        hrms_roles: getHrmsAccessRoles(user),
      });
    } catch (err) {
      return forwardAuthError(err, next);
    }
  })
);

/**
 * POST /api/auth/refresh
 */
router.post(
  '/refresh',
  asyncHandler(async (req, res, next) => {
    try {
      const resp = await axios.post(`${authBaseUrl()}/api/auth/refresh`, req.body || {}, {
        headers: {
          'Content-Type': 'application/json',
          ...(req.headers.cookie ? { Cookie: req.headers.cookie } : {}),
        },
        timeout: 8000,
      });
      if (resp.headers['set-cookie']) {
        res.setHeader('set-cookie', resp.headers['set-cookie']);
      }
      return res.status(resp.status).json(resp.data);
    } catch (err) {
      return forwardAuthError(err, next);
    }
  })
);

/**
 * POST /api/auth/logout
 */
router.post(
  '/logout',
  asyncHandler(async (req, res, next) => {
    try {
      const resp = await axios.post(`${authBaseUrl()}/api/auth/logout`, req.body || {}, {
        headers: {
          'Content-Type': 'application/json',
          ...(req.headers.cookie ? { Cookie: req.headers.cookie } : {}),
          ...(req.headers.authorization ? { Authorization: req.headers.authorization } : {}),
        },
        timeout: 5000,
      });
      if (resp.headers['set-cookie']) {
        res.setHeader('set-cookie', resp.headers['set-cookie']);
      }
      return res.status(resp.status).json(resp.data);
    } catch (err) {
      return forwardAuthError(err, next);
    }
  })
);

/**
 * GET /api/auth/me
 * Returns the authenticated user only if they hold hrms admin access.
 */
router.get(
  '/me',
  requireAuth,
  requireHrmsAccess,
  asyncHandler(async (req, res) => {
    res.json({
      success: true,
      user: req.user,
      hrms_roles: getHrmsAccessRoles(req.user),
    });
  })
);

/**
 * POST /api/auth/change-password
 */
router.post(
  '/change-password',
  requireAuth,
  requireHrmsAccess,
  asyncHandler(async (req, res, next) => {
    try {
      const resp = await axios.post(`${authBaseUrl()}/api/auth/change-password`, req.body, {
        headers: {
          'Content-Type': 'application/json',
          ...(req.headers.authorization ? { Authorization: req.headers.authorization } : {}),
        },
        timeout: 8000,
      });
      return res.status(resp.status).json(resp.data);
    } catch (err) {
      return forwardAuthError(err, next);
    }
  })
);

module.exports = router;
