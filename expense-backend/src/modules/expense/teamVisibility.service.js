/**
 * @fileoverview Visible sales_user scope for Expense Portal roles + reporting edges.
 * Shares the exact same reporting edges as Work Planner.
 * @module modules/expense/teamVisibility.service
 */
const mongoose = require('mongoose');
const { getModels } = require('../../data/mongoRegistry');
const {
  isExpenseAdmin,
  isExpenseManager,
  isExpenseCoordinator,
  isExpenseFinance,
  isSuperAdminBypass,
} = require('../../middlewares/expenseAuth.middleware');

function userId(user) {
  return user?._id || user?.id;
}

function asObjectId(id) {
  if (!id) return null;
  if (id instanceof mongoose.Types.ObjectId) return id;
  try {
    return new mongoose.Types.ObjectId(String(id));
  } catch {
    return null;
  }
}

function salesUserKey(ref) {
  if (!ref) return '';
  return String(ref._id || ref);
}

/**
 * @returns {Promise<string[]|null>} null = all users (admin / finance / super_admin); else explicit id list including self for managers/coordinators.
 */
async function getVisibleSalesUserIds(user) {
  if (isExpenseAdmin(user) || isExpenseFinance(user) || isSuperAdminBypass(user)) return null;

  const uid = String(userId(user) || '');
  if (!uid) return [];

  const { WorkPlannerReportingEdge, UserWorkPlannerSettings } = getModels();

  if (isExpenseManager(user) || isExpenseCoordinator(user)) {
    const visited = new Set();
    let currentLevel = [asObjectId(uid)].filter(Boolean);
    let depth = 0;
    const maxDepth = isExpenseAdmin(user) || isExpenseManager(user) ? 10 : 2;

    while (currentLevel.length > 0 && depth < maxDepth) {
      if (!WorkPlannerReportingEdge) break;
      const edges = await WorkPlannerReportingEdge.find({
        manager: { $in: currentLevel },
        is_active: true,
      })
        .select('subordinate')
        .lean();

      const nextLevel = [];
      for (const e of edges) {
        const sid = String(e.subordinate);
        if (sid && !visited.has(sid)) {
          visited.add(sid);
          nextLevel.push(asObjectId(sid));
        }
      }
      currentLevel = nextLevel;
      depth++;
    }

    // Subordinates assigned in UserWorkPlannerSettings
    let settingsIds = [];
    if (UserWorkPlannerSettings) {
      const userOid = asObjectId(uid);
      const settings = await UserWorkPlannerSettings.find({
        $or: [
          { assigned_manager: userOid },
          { 'plan_type_settings.assigned_manager': userOid },
        ],
      })
        .select('user')
        .lean();
      settingsIds = settings.map((s) => String(s.user)).filter(Boolean);
    }

    return [...new Set([uid, ...Array.from(visited), ...settingsIds])];
  }

  return [uid];
}

async function canAccessSalesUser(actor, salesUserRef) {
  if (!actor) return false;
  if (isExpenseAdmin(actor) || isExpenseFinance(actor) || isSuperAdminBypass(actor)) return true;
  const target = salesUserKey(salesUserRef);
  if (!target) return false;
  const visible = await getVisibleSalesUserIds(actor);
  if (visible === null) return true;
  if (visible.includes(target)) return true;

  // Manager and coordinator are allowed to see running ledgers of elevated users
  if (isExpenseManager(actor) || isExpenseCoordinator(actor)) {
    const { User } = getModels();
    const targetOid = asObjectId(target);
    if (targetOid && User) {
      const targetUser = await User.findById(targetOid).select('portals').lean();
      if (targetUser) {
        const expPortal = targetUser.portals?.find((p) =>
          ['expense', 'expenses', 'expense_portal', 'expense_management'].includes(p?.portal_code)
        );
        const expRoles = (Array.isArray(expPortal?.access_roles)
          ? expPortal.access_roles
          : expPortal?.access_role
          ? [expPortal.access_role]
          : Array.isArray(expPortal?.roles)
          ? expPortal.roles
          : []
        ).map((r) => String(r || '').toLowerCase().trim());
        const isTargetElevated = expRoles.some((r) => ['admin', 'manager', 'coordinator', 'super_admin', 'superadmin'].includes(r));
        if (isTargetElevated) return true;
      }
    }
  }

  return false;
}

/**
 * Mutates `filter` with sales_user scope for expense queries.
 */
async function applySalesUserFilter(filter, user, query = {}) {
  const visible = await getVisibleSalesUserIds(user);
  const selfId = String(userId(user) || '');
  const selfOid = asObjectId(selfId);
  const scope = String(query.scope || query.ownership || '').toLowerCase();

  const userParam =
    query.sales_user ||
    query.sales_user_id ||
    query.salesUser ||
    query.user ||
    query.userId ||
    query.user_id;

  if (userParam && userParam !== 'all') {
    const requested = String(userParam);
    if (visible === null) {
      filter.sales_user = asObjectId(requested) || requested;
      return;
    }
    if (!visible.includes(requested)) {
      filter.sales_user = { $in: [] };
      return;
    }
    filter.sales_user = asObjectId(requested) || requested;
    return;
  }

  // 'mine' scope requested
  if (scope === 'mine') {
    if (visible !== null && !visible.includes(selfId)) {
      filter.sales_user = { $in: [] };
      return;
    }
    filter.sales_user = selfOid || selfId;
    return;
  }

  // 'team' scope or all visible members
  if (visible === null) {
    if (scope === 'team') {
      filter.sales_user = { $nin: [selfOid, selfId].filter(Boolean) };
    }
    return;
  }

  // Manager/Coordinator: can view all permitted team members.
  if (scope === 'team') {
    const teamOnly = visible.filter((id) => String(id) !== selfId);
    const oids = teamOnly.map(asObjectId).filter(Boolean);
    filter.sales_user = { $in: oids };
    return;
  }

  const oids = visible.map(asObjectId).filter(Boolean);
  filter.sales_user = { $in: oids };
}

const { getExpCache } = require('../../utils/expCache');

module.exports = {
  userId,
  asObjectId,
  salesUserKey,
  getVisibleSalesUserIds: (...args) => {
    const uid = userId(args[0]);
    if (!uid) return getVisibleSalesUserIds(...args);
    return getExpCache().getOrSet(
      `team:visible:${uid}`,
      () => getVisibleSalesUserIds(...args),
      180
    );
  },
  canAccessSalesUser,
  applySalesUserFilter,
};
