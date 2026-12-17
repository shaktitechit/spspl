/**
 * @fileoverview HRMS portal access constants and strict two-step auth helpers.
 * Check 1: User must have `hrms` portal access.
 * Check 2: User's access role on `hrms` portal must be `admin`.
 * @module modules/auth/auth.constants
 */

const HRMS_PORTAL_CODE = 'hrms';
const HRMS_ALLOWED_ROLE = 'admin';
const HRMS_ROLES = Object.freeze([HRMS_ALLOWED_ROLE]);

function normalizeRole(r) {
  return String(r || '')
    .trim()
    .toLowerCase();
}

function findHrmsPortalEntry(user) {
  if (!user) return null;
  if (user.is_active === false || user.active === false) return null;

  const portals = Array.isArray(user.portals)
    ? user.portals
    : Array.isArray(user.portal_access)
    ? user.portal_access
    : [];

  return (
    portals.find((p) => {
      if (!p || typeof p !== 'object') return false;
      const code =
        p.portal_code ||
        p.code ||
        (typeof p.portal === 'object' && p.portal !== null
          ? p.portal.code || p.portal.portal_code
          : p.portal);
      return normalizeRole(code) === HRMS_PORTAL_CODE;
    }) || null
  );
}

/**
 * Check 1: Does the user have `hrms` portal access?
 */
function hasHrmsPortal(user) {
  return findHrmsPortalEntry(user) !== null;
}

/**
 * Extracts all normalized access_roles assigned to the user on the `hrms` portal.
 */
function getHrmsAccessRoles(user) {
  const hrmsPortal = findHrmsPortalEntry(user);
  if (!hrmsPortal) return [];

  const rawRoles = Array.isArray(hrmsPortal.access_roles)
    ? hrmsPortal.access_roles
    : hrmsPortal.access_role
    ? [hrmsPortal.access_role]
    : Array.isArray(hrmsPortal.roles)
    ? hrmsPortal.roles
    : [];

  return rawRoles.map(normalizeRole).filter(Boolean);
}

/**
 * Check 2: Does the user have the `admin` access role on the `hrms` portal?
 */
function isHrmsAdmin(user) {
  if (!hasHrmsPortal(user)) return false;
  return getHrmsAccessRoles(user).includes(HRMS_ALLOWED_ROLE);
}

/**
 * Runs both checks in order and returns a structured result.
 */
function checkHrmsAuth(user) {
  if (!hasHrmsPortal(user)) {
    return {
      allowed: false,
      reason: 'NO_HRMS_PORTAL',
      message: 'Access denied: user does not have hrms portal access',
    };
  }
  if (!isHrmsAdmin(user)) {
    return {
      allowed: false,
      reason: 'ADMIN_ROLE_REQUIRED',
      message: 'Access denied: only admin access role is allowed on hrms portal',
    };
  }
  return { allowed: true, reason: null, message: null };
}

function hasHrmsAccess(user) {
  return checkHrmsAuth(user).allowed;
}

module.exports = {
  HRMS_PORTAL_CODE,
  HRMS_ALLOWED_ROLE,
  HRMS_ROLES,
  hasHrmsPortal,
  getHrmsAccessRoles,
  isHrmsAdmin,
  checkHrmsAuth,
  hasHrmsAccess,
};
