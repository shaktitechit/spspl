/**
 * @fileoverview Domain service for Executive Passbook, User Ledgers, Running Balances, and Financial KPIs.
 * @module modules/expense/passbook.service
 */
const { getModels } = require('../../data/mongoRegistry');
const { startOfDay, endOfDay } = require('./expense.constants');
const { ApiError, toPlain } = require('./expense.common');
const { userId, getVisibleSalesUserIds, canAccessSalesUser } = require('./teamVisibility.service');
const mongoose = require('mongoose');

function asObjectId(id) {
  if (!id) return null;
  if (id instanceof mongoose.Types.ObjectId) return id;
  if (typeof id === 'string' && mongoose.Types.ObjectId.isValid(id)) {
    return new mongoose.Types.ObjectId(id);
  }
  return null;
}

/**
 * Parses date/month/year or from_date/to_date query parameters into a Mongo date filter.
 */
function parsePeriodFilter(query = {}) {
  const filter = {};
  if (query.year && query.year !== 'all') {
    const y = parseInt(query.year, 10);
    if (!isNaN(y)) {
      if (query.month && query.month !== 'all') {
        const m = parseInt(query.month, 10);
        const monthIdx = m >= 1 && m <= 12 ? m - 1 : 0;
        filter.$gte = new Date(Date.UTC(y, monthIdx, 1, 0, 0, 0));
        filter.$lte = new Date(Date.UTC(y, monthIdx + 1, 0, 23, 59, 59, 999));
      } else {
        filter.$gte = new Date(Date.UTC(y, 0, 1, 0, 0, 0));
        filter.$lte = new Date(Date.UTC(y, 11, 31, 23, 59, 59, 999));
      }
      return filter;
    }
  }

  const fromVal = query.from_date || query.from;
  const toVal = query.to_date || query.to;
  if (fromVal || toVal) {
    if (fromVal) {
      const d = new Date(fromVal);
      if (!isNaN(d.getTime())) filter.$gte = d;
    }
    if (toVal) {
      const d = new Date(toVal);
      if (!isNaN(d.getTime())) {
        d.setUTCHours(23, 59, 59, 999);
        filter.$lte = d;
      }
    }
    return Object.keys(filter).length > 0 ? filter : null;
  }
  return null;
}

/**
 * Resolves the accurate chronological event timestamp down to the second.
 * If preferredDate is midnight (e.g. from date picker or startOfDay), it inherits
 * the time of day and seconds from timestampFallback (e.g. createdAt, settled_at, disbursed_at, etc.).
 */
function resolveEventDate(preferredDate, timestampFallback) {
  if (!preferredDate && !timestampFallback) return new Date();
  if (!preferredDate) return new Date(timestampFallback);
  const p = new Date(preferredDate);
  if (isNaN(p.getTime())) return timestampFallback ? new Date(timestampFallback) : new Date();

  // If preferredDate already has time beyond midnight (hours, mins, or secs > 0), use it directly
  if (p.getUTCHours() !== 0 || p.getUTCMinutes() !== 0 || p.getUTCSeconds() !== 0 || p.getUTCMilliseconds() !== 0) {
    return p;
  }

  // If preferredDate is midnight (e.g. from startOfDay / date-only picker),
  // inherit seconds & time-of-day from timestampFallback (such as createdAt, settled_at, disbursed_at, etc.)
  if (timestampFallback) {
    const fallback = new Date(timestampFallback);
    if (!isNaN(fallback.getTime())) {
      const pYear = p.getUTCFullYear();
      const pMonth = p.getUTCMonth();
      const pDay = p.getUTCDate();
      const fYear = fallback.getUTCFullYear();
      const fMonth = fallback.getUTCMonth();
      const fDay = fallback.getUTCDate();

      // If on the exact same calendar day, fallback has the true execution timestamp with seconds
      if (pYear === fYear && pMonth === fMonth && pDay === fDay) {
        return fallback;
      }
      // If backdated or different day, preserve preferredDate calendar date but inherit time of day from fallback
      const combined = new Date(p);
      combined.setUTCHours(
        fallback.getUTCHours(),
        fallback.getUTCMinutes(),
        fallback.getUTCSeconds(),
        fallback.getUTCMilliseconds()
      );
      return combined;
    }
  }

  return p;
}

/**
 * Resolves sales_user filter condition for KPI, analytics, and balances based on `query.scope` ('global' | 'team' | 'my' | 'mine').
 */
async function resolveScopedSalesUserMatch(query = {}, actor) {
  const scope = String(query.scope || query.ownership || '').toLowerCase();
  const selfId = actor ? String(userId(actor) || '') : '';
  const selfOid = asObjectId(selfId);
  const visible = actor ? await getVisibleSalesUserIds(actor) : null;

  if (scope === 'my' || scope === 'mine') {
    if (!selfId) return { $in: [] };
    if (visible !== null && !visible.includes(selfId)) return { $in: [] };
    return selfOid || selfId;
  }

  if (scope === 'team') {
    if (visible === null) {
      const selfIds = [selfOid, selfId].filter(Boolean);
      return selfIds.length > 0 ? { $nin: selfIds } : null;
    }
    const teamOnly = visible.filter((id) => String(id) !== selfId);
    return { $in: teamOnly.map(asObjectId).filter(Boolean) };
  }

  if (visible !== null) {
    return { $in: visible.map(asObjectId).filter(Boolean) };
  }
  return null;
}

/**
 * Computes high-level KPI metrics for the portal.
 */
async function getExpenseKpiSummary(query = {}, actor) {
  const { WorkPlanExpense, WorkPlanTourAdvance, WorkPlanExpenseSettlement } = getModels();

  const scopedUserMatch = await resolveScopedSalesUserMatch(query, actor);

  const expenseMatch = { deletedAt: null, status: { $ne: 'draft' } };
  const advanceMatch = { deletedAt: null };
  const settlementMatch = { deletedAt: null };

  if (scopedUserMatch !== null) {
    expenseMatch.sales_user = scopedUserMatch;
    advanceMatch.sales_user = scopedUserMatch;
    settlementMatch.sales_user = scopedUserMatch;
  }

  const periodFilter = parsePeriodFilter(query);
  if (periodFilter) {
    expenseMatch.expense_date = periodFilter;
    advanceMatch.$or = [
      { disbursed_at: periodFilter },
      { request_date: periodFilter },
      { createdAt: periodFilter },
    ];
    settlementMatch.$or = [
      { settlement_date: periodFilter },
      { createdAt: periodFilter },
    ];
  }

  const [expenseKpis] = await WorkPlanExpense.aggregate([
    { $match: expenseMatch },
    {
      $group: {
        _id: null,
        total_claims_count: { $sum: 1 },
        total_claims_amount: { $sum: '$amount' },
        pending_authorization_count: {
          $sum: { $cond: [{ $eq: ['$status', 'submitted'] }, 1, 0] },
        },
        pending_authorization_amount: {
          $sum: { $cond: [{ $eq: ['$status', 'submitted'] }, '$amount', 0] },
        },
        pending_approval_count: {
          $sum: { $cond: [{ $eq: ['$status', 'authorized'] }, 1, 0] },
        },
        pending_approval_amount: {
          $sum: { $cond: [{ $eq: ['$status', 'authorized'] }, { $ifNull: ['$authorized_amount', '$amount'] }, 0] },
        },
        authorized_count: {
          $sum: {
            $cond: [{ $in: ['$status', ['authorized', 'approved', 'settled']] }, 1, 0],
          },
        },
        authorized_amount: {
          $sum: {
            $cond: [
              { $in: ['$status', ['authorized', 'approved', 'settled']] },
              { $ifNull: ['$authorized_amount', { $ifNull: ['$approved_amount', '$amount'] }] },
              0,
            ],
          },
        },
        approved_count: {
          $sum: {
            $cond: [{ $in: ['$status', ['approved', 'settled']] }, 1, 0],
          },
        },
        approved_amount: {
          $sum: {
            $cond: [
              { $in: ['$status', ['approved', 'settled']] },
              { $ifNull: ['$approved_amount', '$amount'] },
              0,
            ],
          },
        },
        approved_unsettled_count: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $eq: ['$status', 'approved'] },
                  { $ne: ['$settlement_status', 'settled'] },
                ],
              },
              1,
              0,
            ],
          },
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
              { $subtract: [{ $ifNull: ['$approved_amount', '$amount'] }, { $ifNull: ['$settled_amount', 0] }] },
              0,
            ],
          },
        },
        total_settled_amount: {
          $sum: {
            $cond: [{ $eq: ['$settlement_status', 'settled'] }, { $ifNull: ['$approved_amount', '$amount'] }, 0],
          },
        },
      },
    },
  ]);

  const [advanceKpis] = await WorkPlanTourAdvance.aggregate([
    { $match: advanceMatch },
    {
      $group: {
        _id: null,
        total_advances_count: { $sum: 1 },
        pending_advances_count: {
          $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] },
        },
        pending_advances_amount: {
          $sum: { $cond: [{ $eq: ['$status', 'pending'] }, '$amount', 0] },
        },
        approved_advances_count: {
          $sum: { $cond: [{ $eq: ['$status', 'approved'] }, 1, 0] },
        },
        approved_advances_amount: {
          $sum: { $cond: [{ $eq: ['$status', 'approved'] }, { $ifNull: ['$approved_amount', '$amount'] }, 0] },
        },
        active_advances_count: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $in: ['$status', ['disbursed', 'recovered', 'refunded']] },
                  { $gt: ['$remaining_balance', 0] },
                ],
              },
              1,
              0,
            ],
          },
        },
        active_advances_balance: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $in: ['$status', ['disbursed', 'recovered', 'refunded']] },
                  { $gt: ['$remaining_balance', 0] },
                ],
              },
              '$remaining_balance',
              0,
            ],
          },
        },
        total_disbursed_count: {
          $sum: {
            $cond: [{ $in: ['$status', ['disbursed', 'recovered', 'refunded', 'settled']] }, 1, 0],
          },
        },
        total_disbursed_amount: {
          $sum: { $ifNull: ['$disbursed_amount', 0] },
        },
        total_refunded_amount: {
          $sum: { $ifNull: ['$refunded_amount', 0] },
        },
      },
    },
  ]);

  const [settlementKpis] = await WorkPlanExpenseSettlement.aggregate([
    { $match: settlementMatch },
    {
      $group: {
        _id: null,
        total_payout_count: {
          $sum: { $cond: [{ $gt: ['$direct_payment_amount', 0] }, 1, 0] },
        },
        total_payment_entries_amount: {
          $sum: { $cond: [{ $eq: ['$settlement_mode', 'payment_entry'] }, '$direct_payment_amount', 0] },
        },
        active_payment_entries_balance: {
          $sum: {
            $cond: [
              { $eq: ['$settlement_mode', 'payment_entry'] },
              {
                $cond: [
                  { $ifNull: ['$remaining_balance', false] },
                  '$remaining_balance',
                  { $subtract: ['$direct_payment_amount', { $ifNull: ['$settled_amount', 0] }] },
                ],
              },
              0,
            ],
          },
        },
        total_direct_payouts_amount: {
          $sum: { $cond: [{ $ne: ['$settlement_mode', 'payment_entry'] }, '$direct_payment_amount', 0] },
        },
      },
    },
  ]);

  const exp = expenseKpis || {};
  const adv = advanceKpis || {};
  const set = settlementKpis || {};

  const netAdvancesDisbursed = Math.max(0, (adv.total_disbursed_amount || 0) - (adv.total_refunded_amount || 0));
  const totalPaidAmount = netAdvancesDisbursed + (set.total_payment_entries_amount || 0) + (set.total_direct_payouts_amount || 0);
  const totalPaidCount = (adv.total_disbursed_count || 0) + (set.total_payout_count || 0);

  const activePaymentEntriesBalance = set.active_payment_entries_balance || 0;
  const netBalance = (exp.approved_unsettled_amount || 0) - (adv.active_advances_balance || 0) - activePaymentEntriesBalance;

  return {
    total_claims_count: exp.total_claims_count || 0,
    total_claims_amount: exp.total_claims_amount || 0,
    pending_authorization_count: exp.pending_authorization_count || 0,
    pending_authorization_amount: exp.pending_authorization_amount || 0,
    pending_approval_claims: exp.pending_approval_count || 0,
    pending_approval_count: exp.pending_approval_count || 0,
    pending_approval_amount: exp.pending_approval_amount || 0,
    authorized_count: exp.authorized_count || 0,
    authorized_amount: exp.authorized_amount || 0,
    approved_count: exp.approved_count || 0,
    approved_amount: exp.approved_amount || 0,
    approved_unsettled_claims: exp.approved_unsettled_count || 0,
    approved_unsettled_amount: exp.approved_unsettled_amount || 0,
    pending_advances_count: adv.pending_advances_count || 0,
    pending_advances_amount: adv.pending_advances_amount || 0,
    approved_advances_count: adv.approved_advances_count || 0,
    approved_advances_amount: adv.approved_advances_amount || 0,
    active_advances_count: adv.active_advances_count || 0,
    active_advances_balance: adv.active_advances_balance || 0,
    total_disbursed_advances_amount: adv.total_disbursed_amount || 0,
    total_refunded_advances_amount: adv.total_refunded_amount || 0,
    total_payment_entries_amount: set.total_payment_entries_amount || 0,
    total_direct_payouts_amount: set.total_direct_payouts_amount || 0,
    total_paid_amount: totalPaidAmount,
    total_paid_count: totalPaidCount,
    total_settled_claims_amount: exp.total_settled_amount || 0,
    net_financial_position: netBalance,
    position_type: netBalance > 0 ? 'company_payable' : netBalance < 0 ? 'advance_receivable' : 'settled',
    pending_approval: { amount: exp.pending_approval_amount || 0, count: exp.pending_approval_count || 0 },
    pending_authorization: { amount: exp.pending_authorization_amount || 0, count: exp.pending_authorization_count || 0 },
    approved_unsettled: { amount: exp.approved_unsettled_amount || 0, count: exp.approved_unsettled_count || 0 },
    active_tour_advances: { amount: adv.active_advances_balance || 0, count: adv.active_advances_count || 0 },
  };
}

/**
 * Computes executive ledger balances for all or specific Work Planner users.
 */
async function getExecutiveBalances(query = {}, actor) {
  const { User, WorkPlanExpense, WorkPlanTourAdvance, WorkPlanExpenseSettlement } = getModels();

  const isElevatedOnly =
    query.elevated === 'true' ||
    query.elevated === true ||
    query.role === 'elevated' ||
    query.is_elevated === 'true';

  const userFilter = {};
  if (query.status === 'active' || query.is_active === 'true' || query.is_active === true) {
    userFilter.is_active = { $ne: false };
  } else if (query.status === 'inactive' || query.is_active === 'false' || query.is_active === false) {
    userFilter.is_active = false;
  }

  const scope = String(query.scope || query.ownership || '').toLowerCase();
  const selfId = actor ? String(userId(actor) || '') : '';
  const selfOid = asObjectId(selfId);
  const visible = actor ? await getVisibleSalesUserIds(actor) : null;

  if (scope === 'my' || scope === 'mine') {
    if (!selfId || (visible !== null && !visible.includes(selfId))) {
      return { total: 0, page: 1, limit: 10, pages: 1, data: [] };
    }
    userFilter._id = selfOid || selfId;
  } else if (scope === 'team') {
    if (visible !== null) {
      const teamOnly = visible.filter((id) => String(id) !== selfId);
      userFilter._id = { $in: teamOnly.map(asObjectId).filter(Boolean) };
    } else {
      const selfIds = [selfOid, selfId].filter(Boolean);
      if (selfIds.length > 0) userFilter._id = { $nin: selfIds };
    }
  } else if (visible !== null) {
    // When actor is manager or coordinator, they see ALL users mapped under them (and themselves)
    const visibleOids = visible.map(asObjectId).filter(Boolean);
    userFilter._id = { $in: visibleOids };
  } else {
    // Global portal users: all users across work_planner / expense portals, plus any user with financial activity
    const financialUserIds = await Promise.all([
      WorkPlanExpense.distinct('sales_user', { deletedAt: null }),
      WorkPlanExpense.distinct('created_by', { deletedAt: null }),
      WorkPlanTourAdvance.distinct('sales_user', { deletedAt: null }),
      WorkPlanExpenseSettlement.distinct('sales_user', { deletedAt: null }),
    ]).then((lists) => Array.from(new Set(lists.flat())).filter(Boolean));

    userFilter.$or = [
      {
        portals: {
          $elemMatch: {
            portal_code: { $in: ['work_planner', 'expense', 'expenses', 'expense_portal', 'expense_management'] },
          },
        },
      },
      { 'portals.portal_code': { $in: ['work_planner', 'expense', 'expenses', 'expense_portal', 'expense_management'] } },
      { _id: { $in: financialUserIds } },
    ];
  }

  const requestedUser = query.sales_user || query.user_id;
  if (requestedUser && requestedUser !== 'all') {
    if (visible !== null && !visible.includes(String(requestedUser))) {
      return { total: 0, data: [] };
    }
    userFilter._id = asObjectId(requestedUser) || requestedUser;
  }

  const search = (query.search || query.q || '').trim();
  if (search) {
    userFilter.$or = [
      { name: { $regex: search, $options: 'i' } },
      { email: { $regex: search, $options: 'i' } },
      { department: { $regex: search, $options: 'i' } },
    ];
  }

  const periodFilter = parsePeriodFilter(query);

  const users = await User.find(userFilter)
    .select('_id name email department phone portals is_active')
    .sort({ name: 1 })
    .lean();

  if (users.length === 0) {
    return { total: 0, data: [] };
  }

  const userIds = users.map((u) => u._id);
  const matchIds = Array.from(new Set([...userIds, ...userIds.map(String)]));

  // 1. Advances Aggregate
  const advancesMatch = {
    $or: [
      { sales_user: { $in: matchIds } },
      { sales_user: null, created_by: { $in: matchIds } },
    ],
    status: { $in: ['disbursed', 'recovered', 'refunded', 'settled'] },
    deletedAt: null,
  };
  if (periodFilter) {
    advancesMatch.$and = [
      {
        $or: [
          { disbursed_at: periodFilter },
          { request_date: periodFilter },
          { createdAt: periodFilter },
        ],
      },
    ];
  }

  const advancesAgg = await WorkPlanTourAdvance.aggregate([
    { $match: advancesMatch },
    {
      $group: {
        _id: { $ifNull: ['$sales_user', '$created_by'] },
        total_remaining_balance: {
          $sum: { $cond: [{ $gt: ['$remaining_balance', 0] }, '$remaining_balance', 0] },
        },
        total_disbursed_amount: { $sum: { $ifNull: ['$disbursed_amount', 0] } },
        total_refunded_amount: { $sum: { $ifNull: ['$refunded_amount', 0] } },
        active_advances_count: {
          $sum: { $cond: [{ $gt: ['$remaining_balance', 0] }, 1, 0] },
        },
      },
    },
  ]);

  const advanceMap = new Map();
  advancesAgg.forEach((a) => advanceMap.set(String(a._id), a));

  // 2. Expenses Aggregate
  const expensesMatch = {
    $or: [
      { sales_user: { $in: matchIds } },
      { sales_user: null, created_by: { $in: matchIds } },
    ],
    deletedAt: null,
    status: { $ne: 'draft' },
  };
  if (periodFilter) {
    expensesMatch.expense_date = periodFilter;
  }

  const expensesAgg = await WorkPlanExpense.aggregate([
    { $match: expensesMatch },
    {
      $group: {
        _id: { $ifNull: ['$sales_user', '$created_by'] },
        total_claims_submitted_amount: { $sum: { $ifNull: ['$amount', 0] } },
        total_claims_submitted_count: { $sum: 1 },
        total_claims_authorized_amount: {
          $sum: {
            $cond: [
              { $in: ['$status', ['authorized', 'approved', 'settled']] },
              { $ifNull: ['$authorized_amount', { $ifNull: ['$approved_amount', '$amount'] }] },
              0,
            ],
          },
        },
        total_claims_authorized_count: {
          $sum: {
            $cond: [
              { $in: ['$status', ['authorized', 'approved', 'settled']] },
              1,
              0,
            ],
          },
        },
        total_claims_approved_amount: {
          $sum: {
            $cond: [
              { $in: ['$status', ['approved', 'settled']] },
              { $ifNull: ['$approved_amount', '$amount'] },
              0,
            ],
          },
        },
        total_claims_approved_count: {
          $sum: {
            $cond: [
              { $in: ['$status', ['approved', 'settled']] },
              1,
              0,
            ],
          },
        },
        total_claims_approved_claimed_amount: {
          $sum: {
            $cond: [
              { $in: ['$status', ['approved', 'settled']] },
              { $ifNull: ['$amount', 0] },
              0,
            ],
          },
        },
        total_claims_disallowed_amount: {
          $sum: {
            $cond: [
              { $in: ['$status', ['approved', 'settled']] },
              {
                $max: [
                  0,
                  {
                    $subtract: [
                      { $ifNull: ['$amount', 0] },
                      { $ifNull: ['$approved_amount', '$amount'] },
                    ],
                  },
                ],
              },
              0,
            ],
          },
        },
        unapproved_claims_amount: {
          $sum: { $cond: [{ $eq: ['$status', 'submitted'] }, { $ifNull: ['$amount', 0] }, 0] },
        },
        unapproved_claims_count: {
          $sum: { $cond: [{ $eq: ['$status', 'submitted'] }, 1, 0] },
        },
        unsettled_approved_amount: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $eq: ['$status', 'approved'] },
                  { $ne: ['$settlement_status', 'settled'] },
                ],
              },
              { $subtract: [{ $ifNull: ['$approved_amount', '$amount'] }, { $ifNull: ['$settled_amount', 0] }] },
              0,
            ],
          },
        },
        unsettled_approved_count: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $eq: ['$status', 'approved'] },
                  { $ne: ['$settlement_status', 'settled'] },
                ],
              },
              1,
              0,
            ],
          },
        },
        total_settled_amount: {
          $sum: {
            $cond: [{ $eq: ['$settlement_status', 'settled'] }, { $ifNull: ['$approved_amount', '$amount'] }, 0],
          },
        },
      },
    },
  ]);

  const expenseMap = new Map();
  expensesAgg.forEach((e) => expenseMap.set(String(e._id), e));

  // 3. Settlements Aggregate (Payment entries and payouts by user)
  const settlementsMatch = {
    $or: [
      { sales_user: { $in: matchIds } },
      { sales_user: null, created_by: { $in: matchIds } },
    ],
    deletedAt: null,
  };
  if (periodFilter) {
    settlementsMatch.$and = [
      {
        $or: [
          { settlement_date: periodFilter },
          { createdAt: periodFilter },
        ],
      },
    ];
  }

  const settlementsAgg = await WorkPlanExpenseSettlement.aggregate([
    {
      $match: settlementsMatch,
    },
    {
      $group: {
        _id: { $ifNull: ['$sales_user', '$created_by'] },
        total_payment_entries: {
          $sum: {
            $cond: [
              { $eq: ['$settlement_mode', 'payment_entry'] },
              {
                $cond: [
                  { $ifNull: ['$remaining_balance', false] },
                  '$remaining_balance',
                  { $subtract: ['$direct_payment_amount', { $ifNull: ['$settled_amount', 0] }] },
                ],
              },
              0,
            ],
          },
        },
        total_direct_payment_entries: {
          $sum: {
            $cond: [
              { $eq: ['$settlement_mode', 'payment_entry'] },
              { $ifNull: ['$direct_payment_amount', 0] },
              0,
            ],
          },
        },
        total_direct_payouts: {
          $sum: { $ifNull: ['$direct_payment_amount', 0] },
        },
        payment_entries_count: { $sum: 1 },
      },
    },
  ]);

  const settlementMap = new Map();
  settlementsAgg.forEach((s) => settlementMap.set(String(s._id), s));

  const results = users.map((u) => {
    const sId = String(u._id);
    const adv = advanceMap.get(sId) || {
      total_remaining_balance: 0,
      total_disbursed_amount: 0,
      total_refunded_amount: 0,
      active_advances_count: 0,
    };
    const exp = expenseMap.get(sId) || {
      total_claims_submitted_amount: 0,
      total_claims_submitted_count: 0,
      total_claims_authorized_amount: 0,
      total_claims_authorized_count: 0,
      total_claims_approved_amount: 0,
      total_claims_approved_count: 0,
      total_claims_approved_claimed_amount: 0,
      total_claims_disallowed_amount: 0,
      unapproved_claims_amount: 0,
      unapproved_claims_count: 0,
      unsettled_approved_amount: 0,
      unsettled_approved_count: 0,
      total_settled_amount: 0,
    };
    const set = settlementMap.get(sId) || {
      total_payment_entries: 0,
      total_direct_payment_entries: 0,
      total_direct_payouts: 0,
      payment_entries_count: 0,
    };

    const netAdvancesDisbursed = Math.max(0, (adv.total_disbursed_amount || 0) - (adv.total_refunded_amount || 0));
    const totalPaidAmount = netAdvancesDisbursed + (set.total_direct_payouts || 0);
    const netBal = exp.unsettled_approved_amount - adv.total_remaining_balance - set.total_payment_entries;
    const posStatus = netBal > 0 ? 'due_to_employee' : netBal < 0 ? 'due_to_company' : 'balanced';

    const expPortal = (u.portals || []).find((p) =>
      ['expense', 'expenses', 'expense_portal', 'expense_management'].includes(p?.portal_code)
    );
    const wpPortal = (u.portals || []).find((p) => (p?.portal_code || p?.code) === 'work_planner');

    const rawRoles = [
      ...(Array.isArray(expPortal?.access_roles) ? expPortal.access_roles : [expPortal?.access_role]),
      ...(Array.isArray(wpPortal?.access_roles) ? wpPortal.access_roles : [wpPortal?.access_role]),
    ].filter(Boolean);

    const userRoles = Array.from(new Set(rawRoles.map((r) => String(r || '').toLowerCase().trim())));
    const isElevated = userRoles.some((r) => ['admin', 'manager', 'coordinator', 'super_admin', 'superadmin'].includes(r));
    const primaryRole = userRoles.find((r) => ['admin', 'manager', 'coordinator', 'finance'].includes(r)) || userRoles[0] || 'executive';

    return {
      sales_user: {
        _id: sId,
        name: u.name,
        email: u.email,
        department: u.department,
        phone: u.phone,
        roles: userRoles,
        role: primaryRole,
        is_elevated: isElevated,
        is_active: u.is_active !== false,
      },
      active_advance_balance: adv.total_remaining_balance,
      total_advances_disbursed: adv.total_disbursed_amount,
      total_advances_refunded: adv.total_refunded_amount,
      active_advances_count: adv.active_advances_count,
      total_claims_submitted_amount: exp.total_claims_submitted_amount,
      total_claims_submitted_count: exp.total_claims_submitted_count,
      total_claims_authorized_amount: exp.total_claims_authorized_amount || 0,
      total_claims_authorized_count: exp.total_claims_authorized_count || 0,
      total_claims_approved_amount: exp.total_claims_approved_amount,
      total_claims_approved_count: exp.total_claims_approved_count,
      total_claims_approved_claimed_amount: exp.total_claims_approved_claimed_amount,
      total_claims_disallowed_amount: exp.total_claims_disallowed_amount,
      unapproved_claims_amount: exp.unapproved_claims_amount,
      unapproved_claims_count: exp.unapproved_claims_count,
      unsettled_approved_claims: exp.unsettled_approved_amount,
      unsettled_approved_claims_amount: exp.unsettled_approved_amount,
      unsettled_approved_count: exp.unsettled_approved_count,
      total_settled_amount: exp.total_settled_amount,
      total_payment_entries: set.total_payment_entries,
      total_direct_payment_entries: set.total_direct_payment_entries,
      total_paid_amount: totalPaidAmount,
      net_balance: netBal,
      net_position: netBal,
      position: netBal > 0 ? 'Company Owes User' : netBal < 0 ? 'User Owes Company' : 'Settled',
      position_status: posStatus,
    };
  });

  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = query.limit ? Math.max(1, Math.min(500, parseInt(query.limit, 10) || 10)) : null;
  const total = results.length;
  const pages = limit ? Math.max(1, Math.ceil(total / limit)) : 1;
  const paginatedData = limit ? results.slice((page - 1) * limit, page * limit) : results;

  return {
    total,
    page,
    limit: limit || total,
    pages,
    data: paginatedData,
  };
}

/**
 * Builds chronological debit/credit passbook ledger and comprehensive financial dossier for a Work Planner user.
 * Supports targetUserId as an ObjectId, email, or username.
 */
async function getExecutivePassbook(targetUserId, query = {}, actor) {
  const { User, WorkPlanExpense, WorkPlanTourAdvance, WorkPlanExpenseSettlement } = getModels();

  let userDoc = null;
  if (targetUserId && mongoose.Types.ObjectId.isValid(targetUserId)) {
    userDoc = await User.findById(targetUserId)
      .select('_id name email department phone wp_role')
      .lean();
  }

  if (!userDoc && targetUserId) {
    const rawTarget = String(targetUserId).trim();
    const slugName = rawTarget.replace(/-/g, ' ');
    userDoc = await User.findOne({
      $or: [
        { email: rawTarget },
        { name: new RegExp(`^${slugName}$`, 'i') },
        { name: new RegExp(`^${rawTarget}$`, 'i') },
      ],
    })
      .select('_id name email department phone wp_role')
      .lean();
  }

  if (!userDoc) {
    throw new Error(`User "${targetUserId}" not found.`);
  }

  const actualUserId = userDoc._id;

  if (actor) {
    const allowed = await canAccessSalesUser(actor, actualUserId);
    if (!allowed) {
      throw new ApiError(403, 'You do not have access to view this user passbook and ledger');
    }
  }
  const matchUserIds = [actualUserId, String(actualUserId), asObjectId(actualUserId)].filter(Boolean);

  const dateFilter = {};
  if (query.from_date || query.from) {
    dateFilter.$gte = startOfDay(query.from_date || query.from);
  }
  if (query.to_date || query.to) {
    dateFilter.$lte = endOfDay(query.to_date || query.to);
  }

  // 1. Fetch Disbursed Advances (Debit to User = Cash received from company)
  const advFilter = {
    sales_user: { $in: matchUserIds },
    status: { $in: ['disbursed', 'recovered', 'refunded', 'settled'] },
    deletedAt: null,
  };
  const advances = await WorkPlanTourAdvance.find(advFilter)
    .populate('sales_user', '_id name email')
    .populate('approved_by', '_id name email')
    .populate('disbursed_by', '_id name email')
    .populate('refunded_by', '_id name email')
    .lean();

  // 2. Fetch Approved Claims (Credit to User = Company liability / expense payable)
  const expFilter = {
    sales_user: { $in: matchUserIds },
    status: { $in: ['approved', 'settled'] },
    deletedAt: null,
  };
  const expenses = await WorkPlanExpense.find(expFilter)
    .populate('sales_user', '_id name email')
    .populate('approved_by', '_id name email')
    .populate('authorized_by', '_id name email')
    .populate('receipt_attachment')
    .lean();

  // 3. Fetch Settlements (Offsetting transactions and payment entries)
  const setFilter = {
    sales_user: { $in: matchUserIds },
    deletedAt: null,
  };
  const settlements = await WorkPlanExpenseSettlement.find(setFilter)
    .populate({ path: 'settled_by', select: '_id name email', strictPopulate: false })
    .populate({ path: 'claims.expense', strictPopulate: false })
    .populate({ path: 'advances.advance', strictPopulate: false })
    .populate({ path: 'payment_entries.payment_entry', strictPopulate: false })
    .lean();

  // 4. Fetch All Claims for Dossier (exclude drafts; drafts belong only to employee local scratchpad)
  const allClaims = await WorkPlanExpense.find({
    sales_user: { $in: matchUserIds },
    status: { $ne: 'draft' },
    deletedAt: null,
  })
    .populate('sales_user', '_id name email')
    .populate('approved_by', '_id name email')
    .populate('authorized_by', '_id name email')
    .populate('receipt_attachment')
    .populate('attachments')
    .populate('start_reading_image')
    .populate('end_reading_image')
    .sort({ expense_date: -1, createdAt: -1 })
    .lean();

  // 4b. Fetch Draft Claims for Dossier summary
  const draftClaims = await WorkPlanExpense.find({
    sales_user: { $in: matchUserIds },
    status: 'draft',
    deletedAt: null,
  }).lean();
  const draftClaimsAmount = draftClaims.reduce((acc, c) => acc + Number(c.amount || 0), 0);
  const draftClaimsCount = draftClaims.length;

  // 5. Fetch All Advances for Dossier
  const allAdvances = await WorkPlanTourAdvance.find({
    sales_user: { $in: matchUserIds },
    deletedAt: null,
  })
    .populate('sales_user', '_id name email')
    .populate('approved_by', '_id name email')
    .populate('disbursed_by', '_id name email')
    .populate('attachments')
    .sort({ request_date: -1, createdAt: -1 })
    .lean();

  // Assemble chronological ledger events
  const ledgerEntries = [];

  // Advances Disbursed & Refunds
  advances.forEach((adv) => {
    // 1. Advance disbursement event (Debit: cash received by user)
    const reqAmount = Number(adv.amount || 0);
    const appAmount = adv.approved_amount != null ? Number(adv.approved_amount) : reqAmount;
    const disbAmount = adv.disbursed_amount != null ? Number(adv.disbursed_amount) : appAmount;
    const disbDate = resolveEventDate(adv.disbursed_at, adv.updatedAt || adv.createdAt || adv.request_date);
    if (disbAmount > 0) {
      ledgerEntries.push({
        id: String(adv._id),
        date: disbDate,
        type: 'ADVANCE_DISBURSED',
        entry_type: 'advance_disbursement',
        category: 'Tour Advance',
        reference_number: adv.advance_number,
        reference: adv.advance_number || `ADV-${String(adv._id).slice(-6).toUpperCase()}`,
        description: adv.purpose || 'Tour Advance Disbursed',
        title: `Tour Advance Disbursed (${adv.purpose || 'Tour'})`,
        details: adv.disbursement_notes || adv.purpose || 'Tour advance funds disbursed',
        payment_method: adv.payment_method || 'Bank Transfer',
        transaction_reference: adv.transaction_reference,
        requested_amount: reqAmount,
        approved_amount: appAmount,
        disbursed_amount: disbAmount,
        is_amended: Boolean(adv.is_amended),
        amount: disbAmount,
        debit: disbAmount, // Advance given
        credit: 0,
        status: adv.status,
        approved_by: adv.approved_by,
        disbursed_by: adv.disbursed_by,
        actor_name: adv.disbursed_by?.name || 'Finance Authority',
        attachments: adv.attachments || [],
        attachment_details: adv.attachment_details || [],
      });
    }

    // 2. Advance Refund event(s) (Credit: cash returned by user, reducing advance debt)
    if (Array.isArray(adv.refunds) && adv.refunds.length > 0) {
      adv.refunds.forEach((ref, rIdx) => {
        const refAmt = Number(ref.amount || 0);
        const refDate = resolveEventDate(ref.refund_date || ref.accepted_at, adv.refunded_at || adv.updatedAt || adv.createdAt);
        if (refAmt > 0) {
          ledgerEntries.push({
            id: `${adv._id}_refund_${rIdx}`,
            date: refDate,
            type: 'ADVANCE_REFUND',
            entry_type: 'advance_refund',
            category: 'Advance Refund',
            reference_number: adv.advance_number,
            reference: adv.advance_number || `ADV-${String(adv._id).slice(-6).toUpperCase()}`,
            description: ref.notes ? `Refund of unused balance: ${ref.notes}` : `Refund of unused advance (${adv.advance_number})`,
            title: `Tour Advance Refund (${adv.advance_number || 'Advance'})`,
            details: ref.notes || 'Unspent advance refunded back to company',
            payment_method: ref.payment_method || 'Refund',
            transaction_reference: ref.transaction_reference || adv.refund_reference,
            amount: refAmt,
            debit: 0,
            credit: refAmt,
            status: 'refunded',
            refunded_by: adv.refunded_by,
            actor_name: adv.refunded_by?.name || (typeof ref.accepted_by === 'object' ? ref.accepted_by?.name : 'Finance Authority'),
            attachments: ref.attachments || [],
            attachment_details: ref.attachment_details || [],
          });
        }
      });
    } else if (Number(adv.refunded_amount || 0) > 0) {
      const refAmt = Number(adv.refunded_amount || 0);
      const refDate = adv.refunded_at || adv.updatedAt || adv.createdAt;
      ledgerEntries.push({
        id: `${adv._id}_refund`,
        date: refDate,
        type: 'ADVANCE_REFUND',
        entry_type: 'advance_refund',
        category: 'Advance Refund',
        reference_number: adv.advance_number,
        reference: adv.advance_number || `ADV-${String(adv._id).slice(-6).toUpperCase()}`,
        description: adv.refund_notes ? `Refund of unused balance: ${adv.refund_notes}` : `Refund of unused advance (${adv.advance_number})`,
        title: `Tour Advance Refund (${adv.advance_number || 'Advance'})`,
        details: adv.refund_notes || 'Unspent advance refunded back to company',
        payment_method: 'Refund',
        transaction_reference: adv.refund_reference,
        amount: refAmt,
        debit: 0,
        credit: refAmt,
        status: 'refunded',
        refunded_by: adv.refunded_by,
        actor_name: adv.refunded_by?.name || 'Finance Authority',
      });
    }

    // 3. Rejected Advance event
    if (adv.status === 'rejected') {
      const rejAmount = Number(adv.amount || 0);
      const rejDate = resolveEventDate(adv.approved_at, adv.updatedAt || adv.createdAt);
      ledgerEntries.push({
        id: `ADV-REJ-${adv._id}`,
        advance_id: String(adv._id),
        date: rejDate,
        type: 'ADVANCE_REJECTED',
        entry_type: 'advance_rejected',
        category: 'Tour Advance',
        reference_number: adv.advance_number,
        reference: adv.advance_number || `ADV-${String(adv._id).slice(-6).toUpperCase()}`,
        description: adv.rejection_reason ? `Rejected: ${adv.rejection_reason}` : (adv.purpose || 'Tour advance rejected'),
        title: `Rejected Tour Advance (${adv.purpose || 'Advance'})`,
        details: adv.rejection_reason ? `Rejected: ${adv.rejection_reason}` : (adv.purpose || 'Tour advance rejected'),
        rejection_reason: adv.rejection_reason || 'Advance request rejected',
        remarks: adv.rejection_reason || 'Advance request rejected',
        payment_method: 'Advance Request',
        amount: rejAmount,
        debit: 0,
        credit: 0,
        status: 'rejected',
        approved_by: adv.approved_by,
        actor_name: adv.approved_by?.name || 'Manager / Authority',
        attachments: adv.attachments || [],
        attachment_details: adv.attachment_details || (Array.isArray(adv.attachments) ? adv.attachments : []),
      });
    }
  });

  // Approved Expenses (Credit: Company reimburses employee)
  expenses.forEach((exp) => {
    const allAtts = [];
    const seenAttIds = new Set();
    const addUniqueAtt = (item) => {
      if (!item) return;
      const idKey = String(typeof item === 'object' ? (item._id || item.attachment_id || item.filename || item.url) : item);
      if (idKey && !seenAttIds.has(idKey)) {
        seenAttIds.add(idKey);
        if (typeof item === 'object') allAtts.push(item);
        else allAtts.push({ _id: item, original_name: 'Attachment' });
      }
    };
    if (exp.receipt_attachment) addUniqueAtt(exp.receipt_attachment);
    if (Array.isArray(exp.attachments)) {
      for (const a of exp.attachments) addUniqueAtt(a);
    }
    if (exp.start_reading_image) addUniqueAtt(exp.start_reading_image);
    if (exp.end_reading_image) addUniqueAtt(exp.end_reading_image);

    const expDate = resolveEventDate(exp.approved_at, exp.updatedAt || exp.createdAt || exp.expense_date);
    ledgerEntries.push({
      id: String(exp._id),
      date: expDate,
      type: 'EXPENSE_APPROVED',
      entry_type: 'expense_approved',
      category: exp.category,
      sub_category: exp.sub_category,
      reference_number: exp.bill_number || `EXP-${String(exp._id).slice(-6)}`,
      reference: exp.bill_number || `EXP-${String(exp._id).slice(-6)}`,
      description: exp.description || `${exp.category} expense`,
      title: `Approved Expense Claim (${exp.category || 'General'})`,
      details: exp.description || `${exp.category} expense`,
      payment_method: exp.payment_mode,
      claimed_amount: Number(exp.amount || 0),
      authorized_amount: exp.authorized_amount != null ? Number(exp.authorized_amount) : null,
      authorized_by: exp.authorized_by,
      authorized_at: exp.authorized_at,
      is_authorization_amended: Boolean(exp.is_authorization_amended),
      approved_amount: Number(exp.approved_amount != null ? exp.approved_amount : (exp.amount || 0)),
      disallowed_amount: Math.max(0, Number(exp.amount || 0) - Number(exp.approved_amount != null ? exp.approved_amount : (exp.amount || 0))),
      is_amended: Boolean(exp.is_amended),
      amount: Number(exp.approved_amount != null ? exp.approved_amount : (exp.amount || 0)),
      debit: 0,
      credit: Number(exp.approved_amount != null ? exp.approved_amount : (exp.amount || 0)), // Claim approved
      status: exp.settlement_status === 'settled' ? 'Settled' : 'Unsettled',
      approved_by: exp.approved_by,
      actor_name: exp.approved_by?.name || 'Manager',
      approved_at: exp.approved_at,
      attachments: exp.attachments || [],
      attachment_details: allAtts,
    });
  });

  // Settlements Executed
  settlements.forEach((set) => {
    const setDate = resolveEventDate(set.settled_at || set.settlement_date, set.createdAt || set.updatedAt);
    if (set.settlement_mode === 'payment_entry') {
      ledgerEntries.push({
        id: String(set._id),
        settlement_id: String(set._id),
        date: setDate,
        type: 'PAYMENT_ENTRY',
        entry_type: 'payment_entry',
        category: 'Treasury Payment',
        reference_number: set.settlement_number,
        reference: set.settlement_number || `PAY-${String(set._id).slice(-6).toUpperCase()}`,
        description: set.settlement_notes || 'Direct Treasury Payment / Disbursement Entry',
        title: set.settlement_notes || 'Direct Treasury Payment Entry',
        details: set.settlement_notes || 'Direct treasury payment entry',
        payment_method: set.payment_method,
        transaction_reference: set.transaction_reference,
        amount: set.direct_payment_amount || 0,
        debit: set.direct_payment_amount || 0, // Reduces payable liability
        credit: 0,
        status: 'Processed',
        settled_by: set.settled_by,
        actor_name: set.settled_by?.name || 'Finance Authority',
      });
      return;
    }

    // Note: Internal offset reconciliations (advance offsets and payment entry offsets)
    // are non-cash settlement linkings. Following standard financial ledger practices,
    // the ledger strictly tracks Approved claims, Payments, and Advance Disbursements/Refunds.

    if (set.direct_payment_amount > 0) {
      ledgerEntries.push({
        id: `${set._id}_direct_payout`,
        settlement_id: String(set._id),
        date: setDate,
        type: 'SETTLEMENT_DIRECT_PAYOUT',
        entry_type: 'payment_entry',
        category: 'Reimbursement Payout',
        reference_number: set.settlement_number,
        reference: set.settlement_number || `SETTLE-${String(set._id).slice(-6).toUpperCase()}`,
        description: set.settlement_notes || `Reimbursement Direct Payout (${set.claims?.length || 0} claims)`,
        title: `Reimbursement Payout (${set.settlement_number || 'Settlement'})`,
        details: set.settlement_notes || `Reimbursement Direct Payout (${set.claims?.length || 0} claims)`,
        payment_method: set.payment_method || 'Bank Transfer',
        transaction_reference: set.transaction_reference,
        amount: set.direct_payment_amount,
        direct_payment_amount: set.direct_payment_amount,
        debit: set.direct_payment_amount,
        credit: 0,
        status: 'Paid',
        settled_by: set.settled_by,
        actor_name: set.settled_by?.name || 'Finance Authority',
      });
    }
  });

  // Sort chronological with seconds and priority tie-breaker
  const typePriority = {
    expense_approved: 3,
    payment_entry: 4,
    settlement_voucher: 5,
    advance_disbursement: 8,
    advance_refund: 9,
    advance_rejected: 10,
  };
  ledgerEntries.sort((a, b) => {
    const diff = new Date(a.date).getTime() - new Date(b.date).getTime();
    if (diff !== 0) return diff;
    return (typePriority[a.entry_type] || 50) - (typePriority[b.entry_type] || 50);
  });

  // Compute running balance across history and apply fromDate / toDate filtering with opening balance
  const fromDate = (query.from_date || query.from) ? startOfDay(query.from_date || query.from) : null;
  const toDate = (query.to_date || query.to) ? endOfDay(query.to_date || query.to) : null;

  let runningBalance = 0;
  let runningAdvance = 0;
  let runningPayment = 0;
  let runningClaim = 0;

  let openingBalance = 0;
  let openingAdvance = 0;
  let openingPayment = 0;
  let openingClaim = 0;

  const filteredEntries = [];

  for (const item of ledgerEntries) {
    const itemDate = new Date(item.date);

    if (fromDate && itemDate < fromDate) {
      openingBalance += (item.credit - item.debit);
      if (item.type === 'ADVANCE_DISBURSED') openingAdvance += (item.debit || 0);
      if (item.type === 'ADVANCE_REFUND') openingAdvance -= (item.credit || 0);
      if (item.type === 'EXPENSE_APPROVED') openingClaim += (item.credit || 0);
      if (item.type === 'PAYMENT_ENTRY') openingPayment += (item.debit || 0);
      if (item.type === 'SETTLEMENT_ADVANCE_OFFSET') openingAdvance -= (item.offset_amount || 0);
      if (item.type === 'SETTLEMENT_PAYMENT_OFFSET') openingPayment -= (item.offset_amount || 0);
      if (item.type === 'SETTLEMENT_DIRECT_PAYOUT') openingClaim -= (item.debit || 0);

      runningBalance = openingBalance;
      runningAdvance = openingAdvance;
      runningPayment = openingPayment;
      runningClaim = openingClaim;
      continue;
    }

    if (toDate && itemDate > toDate) {
      continue;
    }

    runningBalance += (item.credit - item.debit);
    if (item.type === 'ADVANCE_DISBURSED') runningAdvance += (item.debit || 0);
    if (item.type === 'ADVANCE_REFUND') runningAdvance -= (item.credit || 0);
    if (item.type === 'EXPENSE_APPROVED') runningClaim += (item.credit || 0);
    if (item.type === 'PAYMENT_ENTRY') runningPayment += (item.debit || 0);
    if (item.type === 'SETTLEMENT_ADVANCE_OFFSET') runningAdvance -= (item.offset_amount || 0);
    if (item.type === 'SETTLEMENT_PAYMENT_OFFSET') runningPayment -= (item.offset_amount || 0);
    if (item.type === 'SETTLEMENT_DIRECT_PAYOUT') runningClaim -= (item.debit || 0);

    filteredEntries.push({
      ...item,
      running_balance: runningBalance,
      running_advance_balance: Math.max(0, runningAdvance),
      running_payment_entry: Math.max(0, runningPayment),
      running_claim_receivable: Math.max(0, runningClaim),
      running_net_position: runningBalance,
    });
  }

  // Filter dossier arrays if fromDate or toDate is provided
  const filterByDate = (d) => {
    if (!d) return true;
    const t = new Date(d);
    if (fromDate && t < fromDate) return false;
    if (toDate && t > toDate) return false;
    return true;
  };

  const filteredClaims = allClaims.filter((c) => filterByDate(c.expense_date || c.createdAt));
  const filteredApprovedClaims = expenses.filter((e) => filterByDate(e.expense_date || e.approved_at || e.createdAt));
  const filteredAdvances = allAdvances.filter((a) => filterByDate(a.request_date || a.createdAt));
  const filteredSettlements = settlements.filter((s) => filterByDate(s.settlement_date || s.createdAt));

  // Metrics computation
  const totalAdvancesRequested = allAdvances.reduce((acc, adv) => acc + Number(adv.amount || 0), 0);
  const totalAdvancesApproved = allAdvances.reduce(
    (acc, adv) => acc + (adv.status !== 'rejected' && adv.status !== 'pending' ? Number(adv.approved_amount != null ? adv.approved_amount : adv.amount || 0) : 0),
    0
  );
  const totalAdvancesReceived = advances.reduce(
    (acc, adv) => acc + (adv.disbursed_amount != null ? Number(adv.disbursed_amount) : Number(adv.approved_amount != null ? adv.approved_amount : adv.amount || 0)),
    0
  );
  const totalAdvancesRefunded = allAdvances.reduce(
    (acc, adv) => acc + Number(adv.refunded_amount || 0),
    0
  );
  const totalSubmittedAmt = allClaims.reduce((acc, c) => acc + (c.amount || 0), 0);
  const unapprovedClaims = allClaims.filter((c) => ['submitted', 'authorized'].includes(c.status));
  const totalUnapprovedAmt = unapprovedClaims.reduce((acc, c) => acc + (c.amount || 0), 0);
  const approvedClaims = allClaims.filter((c) => ['approved', 'settled'].includes(c.status));
  const totalApprovedAmt = approvedClaims.reduce((acc, c) => acc + (c.approved_amount != null ? c.approved_amount : (c.amount || 0)), 0);
  const rejectedClaims = allClaims.filter((c) => c.status === 'rejected');
  const totalRejectedAmt = rejectedClaims.reduce((acc, c) => acc + (c.amount || 0), 0);
  const totalApprovedCuts = approvedClaims.reduce(
    (acc, c) => acc + Math.max(0, (c.amount || 0) - (c.approved_amount != null ? c.approved_amount : c.amount || 0)),
    0
  );
  const totalClaimsDisallowedAmt = totalRejectedAmt + totalApprovedCuts;
  const decidedClaims = allClaims.filter((c) => ['approved', 'settled', 'rejected'].includes(c.status));
  const totalDecidedClaimedAmt = decidedClaims.reduce((acc, c) => acc + (c.amount || 0), 0);
  const sanctionRate = totalDecidedClaimedAmt > 0
    ? Math.round((totalApprovedAmt / totalDecidedClaimedAmt) * 100)
    : 100;

  const totalSettledAmt = allClaims.reduce((acc, c) => acc + (c.settled_amount || 0), 0);
  const unsettledApprovedAmt = approvedClaims.reduce(
    (acc, c) => acc + Math.max(0, (c.approved_amount != null ? c.approved_amount : (c.amount || 0)) - (c.settled_amount || 0)),
    0
  );
  const activeAdvanceBal = allAdvances
    .filter((a) => ['disbursed', 'recovered', 'refunded'].includes(a.status))
    .reduce((acc, a) => acc + Number(a.remaining_balance || 0), 0);
  const totalAdvancesAdjusted = Math.max(0, (totalAdvancesReceived - totalAdvancesRefunded) - activeAdvanceBal);

  const paymentEntrySettlements = settlements.filter((s) => s.settlement_mode === 'payment_entry');
  const totalPaymentEntriesAmt = paymentEntrySettlements.reduce(
    (acc, s) => acc + Number(s.direct_payment_amount || 0),
    0
  );
  const activePaymentEntriesBal = paymentEntrySettlements.reduce((acc, s) => {
    const rem = s.remaining_balance !== undefined
      ? Number(s.remaining_balance)
      : Math.max(0, Number(s.direct_payment_amount || 0) - Number(s.settled_amount || 0));
    return acc + rem;
  }, 0);
  const claimDirectPayouts = settlements.filter((s) => s.settlement_mode !== 'payment_entry');
  const totalDirectPayoutsAmt = claimDirectPayouts.reduce(
    (acc, s) => acc + Number(s.direct_payment_amount || 0),
    0
  );
  const totalTreasuryPayouts = totalPaymentEntriesAmt + totalDirectPayoutsAmt;

  return {
    user: toPlain(userDoc),
    sales_user: toPlain(userDoc),
    opening_advance_balance: Math.round(openingAdvance * 100) / 100,
    opening_payment_entry: Math.round(openingPayment * 100) / 100,
    opening_claim_receivable: Math.round(openingClaim * 100) / 100,
    opening_net_position: Math.round(openingBalance * 100) / 100,
    current_advance_balance: activeAdvanceBal,
    current_claim_receivable: unsettledApprovedAmt,
    current_payment_entry: activePaymentEntriesBal,
    total_payment_entries: totalPaymentEntriesAmt,
    current_net_position: runningBalance,
    summary: {
      total_entries: filteredEntries.length,
      current_running_balance: runningBalance,
      net_balance: runningBalance,
      position: runningBalance > 0 ? 'Company Payable' : runningBalance < 0 ? 'User Owes Company' : 'Settled',
      total_advances_received: totalAdvancesReceived,
      total_advances_requested: totalAdvancesRequested,
      total_advances_approved: totalAdvancesApproved,
      total_advances_refunded: totalAdvancesRefunded,
      total_advances_adjusted: totalAdvancesAdjusted,
      net_advances_disbursed: totalAdvancesReceived - totalAdvancesRefunded,
      total_claims_submitted_count: allClaims.length,
      total_claims_submitted_amount: totalSubmittedAmt,
      total_claims_unapproved_count: unapprovedClaims.length,
      total_claims_unapproved_amount: totalUnapprovedAmt,
      unapproved_claims_count: unapprovedClaims.length,
      unapproved_claims_amount: totalUnapprovedAmt,
      total_claims_approved_count: approvedClaims.length,
      total_claims_approved_amount: totalApprovedAmt,
      total_claims_approved_claimed_amount: totalDecidedClaimedAmt,
      total_claims_decided_claimed_amount: totalDecidedClaimedAmt,
      total_claims_rejected_count: rejectedClaims.length,
      total_claims_rejected_amount: totalRejectedAmt,
      total_claims_disallowed_amount: totalClaimsDisallowedAmt,
      sanction_rate: sanctionRate,
      draft_claims_amount: draftClaimsAmount,
      draft_claims_count: draftClaimsCount,
      total_settled_amount: totalSettledAmt,
      unsettled_approved_amount: unsettledApprovedAmt,
      active_advance_balance: activeAdvanceBal,
      active_payment_entry_balance: activePaymentEntriesBal,
      total_payment_entries_count: paymentEntrySettlements.length,
      total_payment_entries_amount: totalPaymentEntriesAmt,
      total_direct_payouts_amount: totalDirectPayoutsAmt,
      total_treasury_payouts: totalTreasuryPayouts,
    },
    entries: filteredEntries.reverse(), // most recent first for UI
    claims: filteredClaims.map(toPlain),
    approved_claims: filteredApprovedClaims.map(toPlain),
    advances: filteredAdvances.map(toPlain),
    settlements: filteredSettlements.map(toPlain),
  };
}

/**
 * Returns month-by-month financial metrics (claimed, authorized, approved, paid, net)
 * across 12 months for a given calendar year, strictly scoped to actor visibility.
 */
async function getMonthlyExpenseAnalytics(query = {}, actor) {
  const { WorkPlanExpense, WorkPlanTourAdvance, WorkPlanExpenseSettlement } = getModels();

  const currentYear = new Date().getFullYear();
  const year = parseInt(query.year, 10) || currentYear;

  const startOfYear = new Date(Date.UTC(year, 0, 1, 0, 0, 0));
  const endOfYear = new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999));

  const scopedUserMatch = await resolveScopedSalesUserMatch(query, actor);

  const expenseMatch = {
    deletedAt: null,
    status: { $ne: 'draft' },
    expense_date: { $gte: startOfYear, $lte: endOfYear },
  };
  const advanceMatch = {
    deletedAt: null,
    status: { $in: ['disbursed', 'recovered', 'refunded', 'settled'] },
    $or: [
      { disbursed_at: { $gte: startOfYear, $lte: endOfYear } },
      { request_date: { $gte: startOfYear, $lte: endOfYear } },
      { createdAt: { $gte: startOfYear, $lte: endOfYear } },
    ],
  };
  const settlementMatch = {
    deletedAt: null,
    $or: [
      { settlement_date: { $gte: startOfYear, $lte: endOfYear } },
      { createdAt: { $gte: startOfYear, $lte: endOfYear } },
    ],
  };

  if (scopedUserMatch !== null) {
    expenseMatch.sales_user = scopedUserMatch;
    advanceMatch.sales_user = scopedUserMatch;
    settlementMatch.sales_user = scopedUserMatch;
  }

  const [monthlyExpenses, monthlyAdvances, monthlySettlements] = await Promise.all([
    WorkPlanExpense.aggregate([
      { $match: expenseMatch },
      {
        $group: {
          _id: { $month: '$expense_date' },
          claimed_amount: { $sum: { $ifNull: ['$amount', 0] } },
          claimed_count: { $sum: 1 },
          authorized_amount: {
            $sum: {
              $cond: [
                { $in: ['$status', ['authorized', 'approved', 'settled']] },
                { $ifNull: ['$authorized_amount', { $ifNull: ['$approved_amount', '$amount'] }] },
                0,
              ],
            },
          },
          authorized_count: {
            $sum: {
              $cond: [{ $in: ['$status', ['authorized', 'approved', 'settled']] }, 1, 0],
            },
          },
          approved_amount: {
            $sum: {
              $cond: [
                { $in: ['$status', ['approved', 'settled']] },
                { $ifNull: ['$approved_amount', '$amount'] },
                0,
              ],
            },
          },
          approved_count: {
            $sum: {
              $cond: [{ $in: ['$status', ['approved', 'settled']] }, 1, 0],
            },
          },
        },
      },
    ]),

    WorkPlanTourAdvance.aggregate([
      { $match: advanceMatch },
      {
        $group: {
          _id: { $month: { $ifNull: ['$disbursed_at', { $ifNull: ['$request_date', '$createdAt'] }] } },
          disbursed_amount: {
            $sum: {
              $subtract: [
                { $ifNull: ['$disbursed_amount', '$amount'] },
                { $ifNull: ['$refunded_amount', 0] },
              ],
            },
          },
          disbursed_count: { $sum: 1 },
        },
      },
    ]),

    WorkPlanExpenseSettlement.aggregate([
      { $match: settlementMatch },
      {
        $group: {
          _id: { $month: { $ifNull: ['$settlement_date', '$createdAt'] } },
          payout_amount: { $sum: { $ifNull: ['$direct_payment_amount', 0] } },
          payout_count: { $sum: { $cond: [{ $gt: ['$direct_payment_amount', 0] }, 1, 0] } },
        },
      },
    ]),
  ]);

  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const expMap = new Map();
  monthlyExpenses.forEach((m) => expMap.set(m._id, m));

  const advMap = new Map();
  monthlyAdvances.forEach((m) => advMap.set(m._id, m));

  const setMap = new Map();
  monthlySettlements.forEach((m) => setMap.set(m._id, m));

  let annualClaimed = 0;
  let annualAuthorized = 0;
  let annualApproved = 0;
  let annualPaid = 0;
  let annualNet = 0;

  const months = monthNames.map((name, idx) => {
    const monthNum = idx + 1;
    const e = expMap.get(monthNum) || {};
    const a = advMap.get(monthNum) || {};
    const s = setMap.get(monthNum) || {};

    const claimedAmt = e.claimed_amount || 0;
    const claimedCnt = e.claimed_count || 0;
    const authAmt = e.authorized_amount || 0;
    const authCnt = e.authorized_count || 0;
    const apprAmt = e.approved_amount || 0;
    const apprCnt = e.approved_count || 0;
    const paidAmt = (a.disbursed_amount || 0) + (s.payout_amount || 0);
    const paidCnt = (a.disbursed_count || 0) + (s.payout_count || 0);
    const netAmt = apprAmt - paidAmt;

    annualClaimed += claimedAmt;
    annualAuthorized += authAmt;
    annualApproved += apprAmt;
    annualPaid += paidAmt;
    annualNet += netAmt;

    return {
      month: monthNum,
      month_name: name,
      claimed_amount: claimedAmt,
      claimed_count: claimedCnt,
      authorized_amount: authAmt,
      authorized_count: authCnt,
      approved_amount: apprAmt,
      approved_count: apprCnt,
      paid_amount: paidAmt,
      paid_count: paidCnt,
      net_amount: netAmt,
      position: netAmt > 0 ? 'company_payable' : netAmt < 0 ? 'advance_surplus' : 'balanced',
    };
  });

  return {
    year,
    months,
    summary: {
      annual_claimed_amount: annualClaimed,
      annual_authorized_amount: annualAuthorized,
      annual_approved_amount: annualApproved,
      annual_paid_amount: annualPaid,
      annual_net_amount: annualNet,
      average_monthly_claimed: Math.round(annualClaimed / 12),
      average_monthly_approved: Math.round(annualApproved / 12),
      average_monthly_paid: Math.round(annualPaid / 12),
    },
  };
}

const { getExpCache } = require('../../utils/expCache');

module.exports = {
  getExpenseKpiSummary: (...args) => {
    const cache = getExpCache();
    const uid = String(args[1]?._id || args[1]?.id || 'anon');
    return cache.getOrSet(
      `passbook:kpi:${uid}:${cache.hashQuery(args[0])}`,
      () => getExpenseKpiSummary(...args),
      60
    );
  },
  getExecutiveBalances: (...args) => {
    const cache = getExpCache();
    const uid = String(args[1]?._id || args[1]?.id || 'anon');
    return cache.getOrSet(
      `passbook:balances:${uid}:${cache.hashQuery(args[0])}`,
      () => getExecutiveBalances(...args),
      60
    );
  },
  getExecutivePassbook: (...args) => {
    const cache = getExpCache();
    const targetId = String(args[0] || 'anon');
    return cache.getOrSet(
      `passbook:ledger:${targetId}:${cache.hashQuery(args[1])}`,
      () => getExecutivePassbook(...args),
      60
    );
  },
  getMonthlyExpenseAnalytics: (...args) => {
    const cache = getExpCache();
    const uid = String(args[1]?._id || args[1]?.id || 'anon');
    return cache.getOrSet(
      `passbook:monthly:${uid}:${cache.hashQuery(args[0])}`,
      () => getMonthlyExpenseAnalytics(...args),
      60
    );
  },
};
