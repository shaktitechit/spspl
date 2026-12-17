/**
 * @fileoverview Middleware to validate hrms portal access and admin access role.
 * @module middlewares/hrmsAuth.middleware
 */
const { ApiError } = require('../utils/ApiError');
const {
  hasHrmsPortal,
  getHrmsAccessRoles,
  isHrmsAdmin,
  checkHrmsAuth,
  hasHrmsAccess,
} = require('../modules/auth/auth.constants');

/**
 * Validates both checks:
 * 1) User has `hrms` portal access
 * 2) User has `admin` access role on `hrms` portal
 */
function requireHrmsAccess(req, res, next) {
  if (!req.user) {
    return next(new ApiError(401, 'Authentication required'));
  }

  const check = checkHrmsAuth(req.user);
  if (!check.allowed) {
    return next(new ApiError(403, check.message, { reason: check.reason }));
  }

  next();
}

/**
 * Requires one of the specified portal roles on the `hrms` portal.
 */
function requireHrmsRole(...allowedRoles) {
  const allowed = allowedRoles.map((r) => String(r).toLowerCase().trim());
  return (req, res, next) => {
    if (!req.user) {
      return next(new ApiError(401, 'Authentication required'));
    }

    if (!hasHrmsPortal(req.user)) {
      return next(
        new ApiError(403, 'Access denied: user does not have hrms portal access', {
          reason: 'NO_HRMS_PORTAL',
        })
      );
    }

    const portalRoles = getHrmsAccessRoles(req.user);
    const hasRole = allowed.some((role) => portalRoles.includes(role));
    if (hasRole) {
      return next();
    }

    return next(
      new ApiError(
        403,
        `Access denied: only ${allowedRoles.join(' or ')} access role is allowed on hrms portal`,
        { reason: 'ADMIN_ROLE_REQUIRED' }
      )
    );
  };
}

const requireHrmsAdmin = requireHrmsRole('admin');

module.exports = {
  hasHrmsPortal,
  isHrmsAdmin,
  hasHrmsAccess,
  checkHrmsAuth,
  getHrmsAccessRoles,
  requireHrmsAccess,
  requireHrmsRole,
  requireHrmsAdmin,
};
