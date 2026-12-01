/**
 * @fileoverview Middleware to validate expense portal access and role-based permissions (admin, finance).
 * Only users explicitly assigned to the Expense Portal can access.
 * @module middlewares/expenseAuth.middleware
 */
const { ApiError } = require('../utils/ApiError');

function normalize(str) {
  return String(str || '').trim().toLowerCase();
}

const EXPENSE_PORTAL_CODES = Object.freeze([
  'expense',
  'expenses',
  'expense_portal',
  'expense_management',
]);

const VALID_EXPENSE_ROLES = Object.freeze([
  'admin',
  'finance',
  'manager',
  'coordinator',
  'super_admin',
  'superadmin',
]);

/**
 * Finds the expense portal entry from user's portals array.
 * Returns null if user is not assigned to the expense portal.
 */
function getExpensePortalEntry(user) {
  if (!user) return null;
  const portals = Array.isArray(user.portals)
    ? user.portals
    : Array.isArray(user.portal_access)
    ? user.portal_access
    : [];

  return (
    portals.find((p) => {
      if (!p) return false;
      const code = normalize(
        p.portal_code ||
          p.code ||
          (typeof p.portal === 'object' ? p.portal?.code || p.portal?.portal_code : p.portal)
      );
      return EXPENSE_PORTAL_CODES.includes(code);
    }) || null
  );
}

/**
 * Checks if user is marked as a super admin globally.
 */
function isGlobalSuperAdmin(user) {
  if (!user) return false;
  if (user.is_super_admin || user.isSuperAdmin) return true;
  const dept = normalize(user.department);
  if (dept === 'super_admin' || dept === 'superadmin') return true;
  const role = normalize(user.role);
  if (role === 'super_admin' || role === 'superadmin') return true;
  if (
    Array.isArray(user.role_codes) &&
    user.role_codes.some((r) => ['super_admin', 'superadmin'].includes(normalize(r)))
  )
    return true;
  if (
    Array.isArray(user.roles) &&
    user.roles.some((r) => ['super_admin', 'superadmin'].includes(normalize(r.code || r.name || r)))
  )
    return true;
  return false;
}

/**
 * Extracts normalized access roles assigned to the user for the Expense Portal.
 * Considers ONLY the roles that are explicitly inside the expense portal entry array.
 * Global roles, global departments, and other portals are NOT considered.
 */
function getExpensePortalRoles(user) {
  if (!user) return [];
  const entry = getExpensePortalEntry(user);
  if (!entry) return [];

  const rawRoles = Array.isArray(entry.access_roles)
    ? entry.access_roles
    : entry.access_role
    ? [entry.access_role]
    : Array.isArray(entry.roles)
    ? entry.roles
    : [];

  const normalized = rawRoles
    .map(normalize)
    .filter(Boolean);

  const matched = new Set();
  normalized.forEach((r) => {
    if (r === 'super_admin' || r === 'superadmin') {
      matched.add('admin');
      matched.add('finance');
      matched.add('manager');
      matched.add('coordinator');
    } else if (VALID_EXPENSE_ROLES.includes(r)) {
      matched.add(r);
    }
  });

  return Array.from(matched);
}

/**
 * Checks if user has explicit access to the expense portal.
 * Only users assigned to the expense portal (or elevated in work_planner) with valid roles can access.
 */
function hasExpensePortalAccess(user) {
  if (!user) return false;
  return getExpensePortalRoles(user).length > 0;
}

/**
 * Checks if user has admin role on the expense portal (or super admin assigned to portal).
 */
function isExpenseAdmin(user) {
  if (!user) return false;
  if (!hasExpensePortalAccess(user)) return false;
  const roles = getExpensePortalRoles(user);
  return roles.includes('admin') || roles.includes('super_admin') || roles.includes('superadmin');
}

/**
 * Checks if user has manager role on the expense portal.
 */
function isExpenseManager(user) {
  if (!user) return false;
  if (!hasExpensePortalAccess(user)) return false;
  if (isExpenseAdmin(user)) return true;
  const roles = getExpensePortalRoles(user);
  return roles.includes('manager');
}

/**
 * Checks if user has coordinator role on the expense portal.
 */
function isExpenseCoordinator(user) {
  if (!user) return false;
  if (!hasExpensePortalAccess(user)) return false;
  if (isExpenseManager(user)) return true;
  const roles = getExpensePortalRoles(user);
  return roles.includes('coordinator');
}

/**
 * Checks if user has elevated role (admin, manager, or coordinator).
 */
function isExpenseElevated(user) {
  if (!user) return false;
  if (!hasExpensePortalAccess(user)) return false;
  return isExpenseAdmin(user) || isExpenseManager(user) || isExpenseCoordinator(user);
}

/**
 * Checks if user has finance role on the expense portal (or super admin assigned to portal).
 */
function isExpenseFinance(user) {
  if (!user) return false;
  if (!hasExpensePortalAccess(user)) return false;
  const roles = getExpensePortalRoles(user);
  return roles.includes('finance') || roles.includes('super_admin') || roles.includes('superadmin');
}

/**
 * Checks for super admin bypass across role flags and portal roles.
 * Applies only if user is assigned to the expense portal.
 */
function isSuperAdminBypass(user) {
  if (!user) return false;
  const entry = getExpensePortalEntry(user);
  if (!entry) return false;
  const rawRoles = Array.isArray(entry.access_roles)
    ? entry.access_roles
    : entry.access_role
    ? [entry.access_role]
    : Array.isArray(entry.roles)
    ? entry.roles
    : [];
  return rawRoles.some((r) => ['super_admin', 'superadmin'].includes(normalize(r)));
}

/**
 * Middleware: Requires that user is authenticated and has expense portal access.
 */
function requireExpensePortalAccess(req, res, next) {
  if (!req.user) {
    return next(new ApiError(401, 'Authentication required'));
  }
  if (!hasExpensePortalAccess(req.user)) {
    return next(
      new ApiError(
        403,
        'Access denied: You do not have permission for the Expense Portal. Only expense portal assigned users can access.'
      )
    );
  }
  next();
}

/**
 * Middleware: Requires 'admin' role in Expense Portal.
 */
function requireExpenseAdmin(req, res, next) {
  if (!req.user) {
    return next(new ApiError(401, 'Authentication required'));
  }
  if (!isExpenseAdmin(req.user)) {
    return next(new ApiError(403, 'Access denied: Expense Admin role required'));
  }
  next();
}

/**
 * Middleware: Requires 'finance' role in Expense Portal.
 */
function requireExpenseFinance(req, res, next) {
  if (!req.user) {
    return next(new ApiError(401, 'Authentication required'));
  }
  if (!isExpenseFinance(req.user)) {
    return next(new ApiError(403, 'Access denied: Expense Finance role required'));
  }
  next();
}

/**
 * Middleware: Requires any one of specified roles (e.g. 'admin', 'finance').
 */
function requireExpenseRole(...allowedRoles) {
  const allowed = allowedRoles.map(normalize);
  return (req, res, next) => {
    if (!req.user) {
      return next(new ApiError(401, 'Authentication required'));
    }
    if (!hasExpensePortalAccess(req.user)) {
      return next(
        new ApiError(
          403,
          'Access denied: You do not have permission for the Expense Portal. Only expense portal assigned users can access.'
        )
      );
    }
    if (isSuperAdminBypass(req.user)) {
      return next();
    }
    const isAdmin = isExpenseAdmin(req.user);
    const isFinance = isExpenseFinance(req.user);
    const isManager = isExpenseManager(req.user);
    const isCoordinator = isExpenseCoordinator(req.user);

    const hasAllowed = allowed.some((role) => {
      if (role === 'admin' && isAdmin) return true;
      if (role === 'finance' && isFinance) return true;
      if (role === 'manager' && isManager) return true;
      if (role === 'coordinator' && isCoordinator) return true;
      return false;
    });

    if (hasAllowed) {
      return next();
    }

    return next(
      new ApiError(
        403,
        `Access denied: Requires ${allowedRoles.join(' or ')} role on Expense Portal`
      )
    );
  };
}

/**
 * Middleware: Requires elevated role (Admin, Manager, Coordinator) in Expense Portal.
 */
function requireExpenseElevated(req, res, next) {
  if (!req.user) {
    return next(new ApiError(401, 'Authentication required'));
  }
  if (!isExpenseElevated(req.user)) {
    return next(new ApiError(403, 'Access denied: Elevated role (Admin, Manager, or Coordinator) required'));
  }
  next();
}

/**
 * Middleware: Requires Manager or Admin role in Expense Portal.
 */
function requireExpenseManager(req, res, next) {
  if (!req.user) {
    return next(new ApiError(401, 'Authentication required'));
  }
  if (!isExpenseManager(req.user)) {
    return next(new ApiError(403, 'Access denied: Manager or Admin role required'));
  }
  next();
}

/**
 * Middleware: Requires Coordinator, Manager, or Admin role in Expense Portal.
 */
function requireExpenseCoordinator(req, res, next) {
  if (!req.user) {
    return next(new ApiError(401, 'Authentication required'));
  }
  if (!isExpenseCoordinator(req.user)) {
    return next(new ApiError(403, 'Access denied: Coordinator role required'));
  }
  next();
}

module.exports = {
  isSuperAdminBypass,
  getExpensePortalEntry,
  getExpensePortalRoles,
  isExpenseAdmin,
  isExpenseManager,
  isExpenseCoordinator,
  isExpenseElevated,
  isExpenseFinance,
  hasExpensePortalAccess,
  requireExpensePortalAccess,
  requireExpenseAdmin,
  requireExpenseManager,
  requireExpenseCoordinator,
  requireExpenseElevated,
  requireExpenseFinance,
  requireExpenseRole,
};
