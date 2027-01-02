/**
 * @fileoverview Domain service for managing team hierarchies and reporting edges in Expense Portal.
 * Uses the exact same MongoDB collection (workplannerreportingedges) as Work Planner.
 * @module modules/expense/team.service
 */
const mongoose = require('mongoose');
const { getModels } = require('../../data/mongoRegistry');
const { ApiError, toPlain } = require('./expense.common');
const {
  isExpenseAdmin,
  isExpenseManager,
  isExpenseCoordinator,
  isExpenseElevated,
} = require('../../middlewares/expenseAuth.middleware');
const {
  userId,
  asObjectId,
  getVisibleSalesUserIds,
} = require('./teamVisibility.service');

const ALLOWED_PAIRS = Object.freeze({
  executive: ['coordinator', 'manager'],
  coordinator: ['manager', 'admin'],
  manager: ['manager', 'admin'],
});

async function detectCycle(subordinateId, proposedManagerId) {
  const { WorkPlannerReportingEdge } = getModels();
  if (!WorkPlannerReportingEdge) return false;
  const visited = new Set([String(proposedManagerId)]);
  let currentLevel = [asObjectId(proposedManagerId)].filter(Boolean);
  let depth = 0;
  while (currentLevel.length > 0 && depth < 25) {
    const parentEdges = await WorkPlannerReportingEdge.find({
      subordinate: { $in: currentLevel },
      is_active: true,
    })
      .select('manager')
      .lean();

    currentLevel = [];
    for (const e of parentEdges) {
      const mid = String(e.manager);
      if (mid === String(subordinateId)) {
        return true;
      }
      if (!visited.has(mid)) {
        visited.add(mid);
        currentLevel.push(asObjectId(mid));
      }
    }
    depth++;
  }
  return false;
}

function getWorkPlannerRoles(userDoc) {
  if (!userDoc) return [];
  const portals = Array.isArray(userDoc.portals) ? userDoc.portals : [];
  const wpPortal = portals.find((p) => (p?.portal_code || p?.code) === 'work_planner');
  if (wpPortal) {
    return (Array.isArray(wpPortal.access_roles) ? wpPortal.access_roles : [wpPortal.access_role])
      .map((r) => String(r || '').toLowerCase().trim())
      .filter(Boolean);
  }
  const expPortal = portals.find((p) => ['expense', 'expenses', 'expense_portal'].includes(p?.portal_code || p?.code));
  if (expPortal) {
    return (Array.isArray(expPortal.access_roles) ? expPortal.access_roles : [expPortal.access_role])
      .map((r) => String(r || '').toLowerCase().trim())
      .filter(Boolean);
  }
  return [];
}

function primaryRole(userDoc) {
  const roles = getWorkPlannerRoles(userDoc);
  if (roles.includes('admin') || userDoc.is_super_admin) return 'admin';
  if (roles.includes('manager')) return 'manager';
  if (roles.includes('coordinator')) return 'coordinator';
  if (roles.includes('executive')) return 'executive';
  return 'executive';
}

async function loadUserOrThrow(id) {
  const { User } = getModels();
  const oid = asObjectId(id);
  if (!oid) throw new ApiError(400, 'Invalid user id');
  const doc = await User.findOne({ _id: oid, is_active: { $ne: false } }).lean();
  if (!doc) throw new ApiError(404, 'User not found');
  return doc;
}

function assertAllowedPair(subRole, mgrRole) {
  const allowed = ALLOWED_PAIRS[subRole];
  if (!allowed || !allowed.includes(mgrRole)) {
    throw new ApiError(
      400,
      `Invalid reporting: ${subRole} cannot report to ${mgrRole}. Allowed: executive→coordinator/manager, coordinator→manager/admin, manager→admin.`,
    );
  }
}

const ALL_PLAN_TYPES = Object.freeze([
  'Visits',
  'Tasks & Visits',
  'Leave',
  'Work From Home',
  'Work From Office',
]);

async function syncAssignedManagerSettings(subordinateId, managerId, actor) {
  const { UserWorkPlannerSettings } = getModels();
  if (!UserWorkPlannerSettings) return;
  const uid = asObjectId(subordinateId);
  if (!uid) return;

  const mgrOid = managerId ? asObjectId(managerId) : null;
  const existing = await UserWorkPlannerSettings.findOne({ user: uid }).lean();
  const existingPts = new Map(
    (Array.isArray(existing?.plan_type_settings) ? existing.plan_type_settings : []).map((p) => [
      p.plan_type,
      p,
    ]),
  );

  const plan_type_settings = ALL_PLAN_TYPES.map((plan_type) => {
    const prev = existingPts.get(plan_type);
    return {
      plan_type,
      assigned_manager: mgrOid,
      cc_emails: Array.isArray(prev?.cc_emails) ? prev.cc_emails : [],
    };
  });

  await UserWorkPlannerSettings.findOneAndUpdate(
    { user: uid },
    {
      $set: {
        assigned_manager: mgrOid,
        plan_type_settings,
        updated_by: userId(actor),
      },
      $setOnInsert: {
        created_by: userId(actor),
        cc_emails: Array.isArray(existing?.cc_emails) ? existing.cc_emails : [],
        custom_work_templates: Array.isArray(existing?.custom_work_templates)
          ? existing.custom_work_templates
          : [],
      },
    },
    { upsert: true, new: true },
  );
}

async function upsertEdge(body, actor) {
  if (!isExpenseAdmin(actor)) {
    throw new ApiError(403, 'Only Expense Portal admins can map reporting relationships');
  }

  const subordinateId = body.subordinate || body.subordinate_id || body.subordinateId;
  const managerId = body.manager || body.manager_id || body.managerId;
  if (!subordinateId || !managerId) {
    throw new ApiError(400, 'subordinate and manager are required');
  }
  if (String(subordinateId) === String(managerId)) {
    throw new ApiError(400, 'A user cannot report to themselves');
  }

  const [subDoc, mgrDoc] = await Promise.all([
    loadUserOrThrow(subordinateId),
    loadUserOrThrow(managerId),
  ]);

  const subRole = primaryRole(subDoc);
  const mgrRole = primaryRole(mgrDoc);
  assertAllowedPair(subRole, mgrRole);

  const { WorkPlannerReportingEdge } = getModels();

  const isCycle = await detectCycle(subordinateId, managerId);
  if (isCycle) {
    throw new ApiError(400, 'Circular reporting detected: cannot report to your own subordinate');
  }

  const edge = await WorkPlannerReportingEdge.findOneAndUpdate(
    {
      subordinate: asObjectId(subordinateId),
      manager: asObjectId(managerId),
    },
    {
      $set: {
        subordinate: asObjectId(subordinateId),
        manager: asObjectId(managerId),
        subordinate_role: subRole,
        manager_role: mgrRole,
        is_active: true,
        updated_by: userId(actor),
      },
      $setOnInsert: {
        created_by: userId(actor),
      },
    },
    { upsert: true, new: true },
  )
    .populate('subordinate', 'name email department portals')
    .populate('manager', 'name email department portals')
    .lean();

  await syncAssignedManagerSettings(subordinateId, managerId, actor);

  return toPlain(edge);
}

async function removeEdge(subordinateId, managerId, actor) {
  if (!isExpenseAdmin(actor)) {
    throw new ApiError(403, 'Only Expense Portal admins can unmap reporting relationships');
  }
  const { WorkPlannerReportingEdge } = getModels();
  const filter = { subordinate: asObjectId(subordinateId), is_active: true };
  if (managerId) {
    filter.manager = asObjectId(managerId);
  }

  if (managerId) {
    const edge = await WorkPlannerReportingEdge.findOneAndUpdate(
      filter,
      { $set: { is_active: false, updated_by: userId(actor) } },
      { new: true },
    ).lean();
    if (!edge) throw new ApiError(404, 'Reporting relationship not found');
  } else {
    await WorkPlannerReportingEdge.updateMany(
      filter,
      { $set: { is_active: false, updated_by: userId(actor) } },
    );
  }

  const remainingEdge = await WorkPlannerReportingEdge.findOne({
    subordinate: asObjectId(subordinateId),
    is_active: true,
  })
    .sort({ updatedAt: -1 })
    .lean();

  await syncAssignedManagerSettings(
    subordinateId,
    remainingEdge ? remainingEdge.manager : null,
    actor
  );

  return {
    success: true,
    subordinate: String(subordinateId),
    manager: managerId ? String(managerId) : null,
  };
}

async function listEdges(actor) {
  if (!isExpenseElevated(actor)) {
    throw new ApiError(403, 'Elevated access required');
  }
  const { WorkPlannerReportingEdge } = getModels();
  const filter = { is_active: true };
  if (!isExpenseAdmin(actor)) {
    filter.manager = asObjectId(userId(actor));
  }
  const rows = await WorkPlannerReportingEdge.find(filter)
    .populate('subordinate', 'name email department portals')
    .populate('manager', 'name email department portals')
    .sort({ updatedAt: -1 })
    .lean();
  return rows.map(toPlain);
}

async function getTree(actor) {
  if (!isExpenseAdmin(actor) && !isExpenseManager(actor)) {
    throw new ApiError(403, 'Manager or Admin access required to view the team tree');
  }
  const { User, WorkPlannerReportingEdge } = getModels();

  const [users, edges] = await Promise.all([
    User.find({
      is_active: { $ne: false },
      portals: {
        $elemMatch: {
          portal_code: { $in: ['work_planner', 'expense', 'expenses', 'expense_portal'] },
        },
      },
    })
      .select('name email department portals is_active')
      .lean(),
    WorkPlannerReportingEdge.find({ is_active: true })
      .select('subordinate manager subordinate_role manager_role')
      .lean(),
  ]);

  const managersBySub = new Map();
  const childrenByMgr = new Map();
  for (const e of edges) {
    const sid = String(e.subordinate);
    const mid = String(e.manager);
    if (!managersBySub.has(sid)) managersBySub.set(sid, []);
    managersBySub.get(sid).push(mid);

    if (!childrenByMgr.has(mid)) childrenByMgr.set(mid, []);
    childrenByMgr.get(mid).push(sid);
  }

  const enriched = users.map((u) => {
    const id = String(u._id);
    const role = primaryRole(u);
    const mgrIds = managersBySub.get(id) || [];
    return {
      ...toPlain(u),
      wp_role: role,
      role: role,
      reports_to: mgrIds[0] || null,
      manager_ids: mgrIds,
      report_ids: childrenByMgr.get(id) || [],
    };
  });

  const admins = enriched.filter((u) => u.wp_role === 'admin');
  const managers = enriched.filter((u) => u.wp_role === 'manager');
  const coordinators = enriched.filter((u) => u.wp_role === 'coordinator');
  const executives = enriched.filter((u) => u.wp_role === 'executive');
  const unassignedManagers = managers.filter((m) => (m.manager_ids || []).length === 0);
  const unassignedCoordinators = coordinators.filter((c) => (c.manager_ids || []).length === 0);
  const unassignedExecutives = executives.filter((e) => (e.manager_ids || []).length === 0);

  return {
    users: enriched,
    edges: edges.map(toPlain),
    admins,
    managers,
    coordinators,
    executives,
    unassignedManagers,
    unassignedCoordinators,
    unassignedExecutives,
  };
}

async function getMyTeam(actor) {
  if (!isExpenseElevated(actor)) {
    throw new ApiError(403, 'Manager, coordinator or admin access required');
  }

  const visibleIds = await getVisibleSalesUserIds(actor);
  const { User, WorkPlannerReportingEdge, WorkPlanExpense, WorkPlanTourAdvance } = getModels();

  let memberFilter;
  if (visibleIds === null) {
    memberFilter = {
      is_active: { $ne: false },
    };
  } else {
    memberFilter = {
      _id: { $in: visibleIds.map(asObjectId).filter(Boolean) },
      is_active: { $ne: false },
    };
  }

  const members = await User.find(memberFilter)
    .select('name email department portals is_active phone')
    .lean();

  const edges = await WorkPlannerReportingEdge.find({
    is_active: true,
    $or: [
      { manager: asObjectId(userId(actor)) },
      { subordinate: asObjectId(userId(actor)) },
    ],
  })
    .populate('subordinate', 'name email department')
    .populate('manager', 'name email department')
    .lean();

  // Aggregate pending authorization count and financial metrics for team members
  const memberOids = members.map((m) => m._id);
  const [expenseAgg, advanceAgg] = await Promise.all([
    WorkPlanExpense.aggregate([
      { $match: { sales_user: { $in: memberOids }, deletedAt: null } },
      {
        $group: {
          _id: '$sales_user',
          pending_authorization_count: {
            $sum: { $cond: [{ $eq: ['$status', 'submitted'] }, 1, 0] },
          },
          pending_authorization_amount: {
            $sum: { $cond: [{ $eq: ['$status', 'submitted'] }, { $ifNull: ['$amount', 0] }, 0] },
          },
          authorized_count: {
            $sum: { $cond: [{ $eq: ['$status', 'authorized'] }, 1, 0] },
          },
          approved_unsettled_amount: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ['$status', 'approved'] },
                    { $ne: ['$settlement_status', 'settled'] },
                  ],
                },
                {
                  $subtract: [
                    { $ifNull: ['$approved_amount', '$amount'] },
                    { $ifNull: ['$settled_amount', 0] },
                  ],
                },
                0,
              ],
            },
          },
        },
      },
    ]),
    WorkPlanTourAdvance.aggregate([
      { $match: { sales_user: { $in: memberOids }, deletedAt: null } },
      {
        $group: {
          _id: '$sales_user',
          pending_advances_count: {
            $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] },
          },
          active_advance_balance: {
            $sum: {
              $cond: [
                { $eq: ['$status', 'disbursed'] },
                { $subtract: [{ $ifNull: ['$disbursed_amount', '$amount'] }, { $ifNull: ['$settled_amount', 0] }] },
                0,
              ],
            },
          },
        },
      },
    ]),
  ]);

  const expenseMap = new Map(expenseAgg.map((e) => [String(e._id), e]));
  const advanceMap = new Map(advanceAgg.map((a) => [String(a._id), a]));

  const enrichedMembers = members.map((m) => {
    const sid = String(m._id);
    const exp = expenseMap.get(sid) || {};
    const adv = advanceMap.get(sid) || {};
    const pendingAuthCount = exp.pending_authorization_count || 0;
    const pendingAuthAmount = exp.pending_authorization_amount || 0;
    const activeAdvBal = adv.active_advance_balance || 0;

    return {
      ...toPlain(m),
      wp_role: primaryRole(m),
      role: primaryRole(m),
      pending_authorization_claims: pendingAuthCount,
      pending_claims_count: pendingAuthCount,
      authorized_claims: exp.authorized_count || 0,
      approved_unsettled_amount: exp.approved_unsettled_amount || 0,
      pending_authorization_amount: pendingAuthAmount,
      pending_claims_amount: pendingAuthAmount,
      pending_advances_count: adv.pending_advances_count || 0,
      active_advance_balance: activeAdvBal,
      active_advances_amount: activeAdvBal,
    };
  });

  return {
    self_id: String(userId(actor)),
    is_admin: isExpenseAdmin(actor),
    is_manager: isExpenseManager(actor),
    is_coordinator: isExpenseCoordinator(actor),
    members: enrichedMembers,
    team: enrichedMembers,
    edges: edges.map(toPlain),
    visible_user_ids: visibleIds,
  };
}

async function getMembers(actor) {
  const team = await getMyTeam(actor);
  return {
    visible_user_ids: team.visible_user_ids,
    members: team.members,
  };
}

const { getExpCache, withInvalidation } = require('../../utils/expCache');

const invTeamCross = (fn) =>
  withInvalidation(
    fn,
    {
      prefixes: ['team:', 'passbook:', 'claim:', 'adv:', 'settle:'],
      cross: [{ namespace: 'wp', prefixes: ['team:', 'analytics:', 'reporting:'] }],
    },
    { event: 'team:sync' }
  );

module.exports = {
  upsertEdge: invTeamCross(upsertEdge),
  removeEdge: invTeamCross(removeEdge),
  listEdges,
  getTree: (...args) => {
    const actor = args[0];
    const uid = String(actor?._id || actor?.id || actor || 'anon');
    return getExpCache().getOrSet(`team:tree:${uid}`, () => getTree(...args), 180);
  },
  getMyTeam: (...args) => {
    const actor = args[0];
    const uid = String(actor?._id || actor?.id || actor || '');
    if (!uid) return getMyTeam(...args);
    return getExpCache().getOrSet(`team:my:${uid}`, () => getMyTeam(...args), 180);
  },
  getMembers,
  primaryRole,
};
