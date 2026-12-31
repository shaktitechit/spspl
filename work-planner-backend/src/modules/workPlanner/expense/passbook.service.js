/**
 * @fileoverview Domain service for Executive Passbook, Ledger, Net Balances and Expense KPI summaries.
 * @module modules/workPlanner/expense/passbook.service
 */

const { getModels } = require('../../../data/mongoRegistry');
const {
  isWpAdmin,
  startOfDay,
  endOfDay,
} = require('../workPlanner.constants');
const {
  userId,
  asObjectId,
  getVisibleSalesUserIds,
} = require('../teamVisibility.service');
const { toPlain, assertAuthorityOverSalesUser, resolveEffectiveSalesUser } = require('./expense.common');
const { withFreshExpenseAttachmentUrls } = require('../../../services/fileManagement');

function buildMatchUserIds(userIds = []) {
  const strIds = userIds.map((id) => String(id?._id || id)).filter(Boolean);
  const objIds = strIds.map(asObjectId).filter(Boolean);
  return Array.from(new Set([...strIds, ...objIds]));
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
 * Computes executive balances and net financial positions for visible users.
 */
async function getExecutiveBalances(query = {}, actor) {
  const { User, WorkPlanExpense, WorkPlanTourAdvance, WorkPlanExpenseSettlement } = getModels();

  let targetUserIds = [];
  const visible = await getVisibleSalesUserIds(actor);
  const requestedUser = query.sales_user || query.user_id;

  if (requestedUser && requestedUser !== 'all') {
    const requested = String(requestedUser);
    if (visible === null || visible.includes(requested)) {
      targetUserIds = [requested];
    } else {
      return { total: 0, page: 1, limit: 50, pages: 0, data: [] };
    }
  } else if (visible === null) {
    // Admin: load all work_planner portal users plus any users with financial records
    const financialUserIds = await Promise.all([
      WorkPlanExpense.distinct('sales_user', { deletedAt: null }),
      WorkPlanExpense.distinct('created_by', { deletedAt: null }),
      WorkPlanTourAdvance.distinct('sales_user', { deletedAt: null }),
      WorkPlanExpenseSettlement.distinct('sales_user', { deletedAt: null }),
    ]).then((lists) => Array.from(new Set(lists.flat())).filter(Boolean));

    const users = await User.find({
      $or: [
        {
          portals: {
            $elemMatch: {
              portal_code: 'work_planner',
              access_roles: { $in: ['executive', 'coordinator', 'manager', 'admin'] },
            },
          },
        },
        { _id: { $in: financialUserIds } },
      ],
    })
      .select('_id name email department phone is_active')
      .lean();
    targetUserIds = users.map((u) => String(u._id));
  } else {
    targetUserIds = visible;
  }

  const userOids = targetUserIds.map(asObjectId).filter(Boolean);
  if (userOids.length === 0) {
    return { total: 0, page: 1, limit: 50, pages: 0, data: [] };
  }

  const matchUserIds = buildMatchUserIds(targetUserIds);

  // 1. Fetch Users
  const userDocs = await User.find({
    _id: { $in: userOids },
  })
    .select('_id name email department phone is_active')
    .lean();

  const userMap = new Map();
  userDocs.forEach((u) => userMap.set(String(u._id), u));

  // 2. Aggregate Active Tour Advances
  const advancesAgg = await WorkPlanTourAdvance.aggregate([
    {
      $match: {
        $or: [
          { sales_user: { $in: matchUserIds } },
          { sales_user: null, created_by: { $in: matchUserIds } },
        ],
        status: { $in: ['disbursed', 'recovered', 'refunded'] },
        remaining_balance: { $gt: 0 },
        deletedAt: null,
      },
    },
    {
      $group: {
        _id: { $ifNull: ['$sales_user', '$created_by'] },
        total_remaining_balance: { $sum: '$remaining_balance' },
        total_disbursed_amount: { $sum: '$disbursed_amount' },
        active_advances_count: { $sum: 1 },
      },
    },
  ]);

  const advanceMap = new Map();
  advancesAgg.forEach((a) => advanceMap.set(String(a._id), a));

  // 3. Aggregate Unsettled Approved Claims & Settled Claims with effective_sales_user resolution
  const expensesAgg = await WorkPlanExpense.aggregate([
    {
      $match: {
        deletedAt: null,
      },
    },
    {
      $lookup: {
        from: 'workplans',
        localField: 'work_plan',
        foreignField: '_id',
        as: 'parent_plan',
      },
    },
    {
      $unwind: {
        path: '$parent_plan',
        preserveNullAndEmptyArrays: true,
      },
    },
    {
      $match: {
        $or: [
          { 'parent_plan.deletedAt': null },
          { 'parent_plan.deletedAt': { $exists: false } },
        ],
      },
    },
    {
      $addFields: {
        effective_sales_user: {
          $ifNull: ['$sales_user', '$parent_plan.sales_user'],
        },
      },
    },
    {
      $match: {
        effective_sales_user: { $in: matchUserIds },
      },
    },
    {
      $group: {
        _id: '$effective_sales_user',
        unsettled_approved_amount: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $eq: ['$status', 'approved'] },
                  { $ne: ['$settlement_status', 'settled'] },
                ],
              },
              { $subtract: ['$amount', { $ifNull: ['$settled_amount', 0] }] },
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
            $cond: [{ $eq: ['$settlement_status', 'settled'] }, '$amount', 0],
          },
        },
        total_settled_count: {
          $sum: {
            $cond: [{ $eq: ['$settlement_status', 'settled'] }, 1, 0],
          },
        },
      },
    },
  ]);

  const expenseMap = new Map();
  expensesAgg.forEach((e) => expenseMap.set(String(e._id), e));

  // 4. Aggregate Active Payment Entries
  const settlementsAgg = await WorkPlanExpenseSettlement.aggregate([
    {
      $match: {
        sales_user: { $in: matchUserIds },
        deletedAt: null,
        settlement_mode: 'payment_entry',
      },
    },
    {
      $group: {
        _id: '$sales_user',
        total_payment_entries: {
          $sum: {
            $cond: [
              { $ifNull: ['$remaining_balance', false] },
              '$remaining_balance',
              { $subtract: ['$direct_payment_amount', { $ifNull: ['$settled_amount', 0] }] },
            ],
          },
        },
        payment_entries_count: { $sum: 1 },
      },
    },
  ]);

  const settlementMap = new Map();
  settlementsAgg.forEach((s) => settlementMap.set(String(s._id), s));

  // 5. Assemble Rows
  const results = [];
  for (const u of userDocs) {
    const sId = String(u._id);
    const adv = advanceMap.get(sId) || {
      total_remaining_balance: 0,
      total_disbursed_amount: 0,
      active_advances_count: 0,
    };
    const exp = expenseMap.get(sId) || {
      unsettled_approved_amount: 0,
      unsettled_approved_count: 0,
      total_settled_amount: 0,
      total_settled_count: 0,
    };
    const set = settlementMap.get(sId) || {
      total_payment_entries: 0,
      payment_entries_count: 0,
    };

    const activeAdvanceBalance = Math.round((adv.total_remaining_balance || 0) * 100) / 100;
    const unsettledApprovedAmount = Math.round((exp.unsettled_approved_amount || 0) * 100) / 100;
    const totalPaymentEntries = Math.round((set.total_payment_entries || 0) * 100) / 100;
    const netPosition = Math.round((unsettledApprovedAmount - activeAdvanceBalance - totalPaymentEntries) * 100) / 100;

    results.push({
      sales_user: toPlain(u),
      active_advance_balance: activeAdvanceBalance,
      active_advance_count: adv.active_advances_count || 0,
      unsettled_approved_claims_amount: unsettledApprovedAmount,
      unsettled_approved_claims_count: exp.unsettled_approved_count || 0,
      total_settled_claims_amount: Math.round((exp.total_settled_amount || 0) * 100) / 100,
      total_settled_claims_count: exp.total_settled_count || 0,
      total_payment_entries: totalPaymentEntries,
      payment_entries_count: set.payment_entries_count || 0,
      net_position: netPosition,
      position_status:
        netPosition > 0
          ? 'due_to_employee'
          : netPosition < 0
          ? 'due_to_company'
          : 'balanced',
    });
  }

  let filtered = results;
  if (query.search && query.search.trim()) {
    const s = query.search.trim().toLowerCase();
    filtered = results.filter(
      (r) =>
        r.sales_user?.name?.toLowerCase().includes(s) ||
        r.sales_user?.email?.toLowerCase().includes(s) ||
        r.sales_user?.department?.toLowerCase().includes(s)
    );
  }

  // Sort by highest activity / balance
  filtered.sort((a, b) => {
    const actA = a.active_advance_balance + a.unsettled_approved_claims_amount + (a.total_payment_entries || 0) + Math.abs(a.net_position);
    const actB = b.active_advance_balance + b.unsettled_approved_claims_amount + (b.total_payment_entries || 0) + Math.abs(b.net_position);
    return actB - actA;
  });

  const limit = Math.min(parseInt(query.limit, 10) || 50, 1000);
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const skip = (page - 1) * limit;
  const paginated = filtered.slice(skip, skip + limit);

  return {
    total: filtered.length,
    page,
    limit,
    pages: Math.ceil(filtered.length / limit) || 0,
    data: paginated,
  };
}

/**
 * Returns unified chronological financial ledger / passbook for a given executive.
 */
async function getExecutivePassbook(targetUserId, query = {}, actor) {
  const { User, WorkPlan, WorkPlanExpense, WorkPlanTourAdvance, WorkPlanExpenseSettlement } = getModels();
  const rawTarget =
    targetUserId && targetUserId !== 'me' && targetUserId !== 'null' && targetUserId !== 'undefined'
      ? String(targetUserId)
      : String(userId(actor) || '');

  const actorId = String(userId(actor) || '');
  if (rawTarget && rawTarget !== actorId) {
    await assertAuthorityOverSalesUser(rawTarget, actor, 'view financial passbook for');
  }

  const userDoc = await User.findOne({
    $or: [{ _id: asObjectId(rawTarget) }, { id: rawTarget }].filter(Boolean),
  })
    .select('_id name email department phone')
    .lean();

  const finalTargetId = userDoc ? String(userDoc._id) : rawTarget;
  const userMatchIds = buildMatchUserIds([finalTargetId, rawTarget]);
  const userPlanIds = await WorkPlan.find({
    sales_user: { $in: userMatchIds },
    deletedAt: null,
  }).distinct('_id');

  const [advances, expenses, settlements] = await Promise.all([
    WorkPlanTourAdvance.find({
      sales_user: { $in: userMatchIds },
      deletedAt: null,
    })
      .populate('approved_by', 'name email')
      .populate('disbursed_by', 'name email')
      .populate('attachments')
      .populate('disbursement_attachments')
      .lean(),
    WorkPlanExpense.find({
      deletedAt: null,
      $or: [
        { sales_user: { $in: userMatchIds } },
        { work_plan: { $in: userPlanIds } },
      ],
    })
      .populate('work_plan', 'plan_date title sales_user plan_type location')
      .populate({ path: 'approved_by', select: 'name email', strictPopulate: false })
      .populate({ path: 'authorized_by', select: 'name email', strictPopulate: false })
      .populate('receipt_attachment')
      .populate('attachments')
      .lean(),
    WorkPlanExpenseSettlement.find({
      deletedAt: null,
      $or: [
        { sales_user: { $in: userMatchIds } },
      ],
    })
      .populate('settled_by', 'name email')
      .lean(),
  ]);

  const rawLedger = [];

  // 1. Tour Advances: Requested, Approved, Disbursed, Refunds, Rejected
  for (const adv of advances) {
    const advRef = adv.advance_number || `ADV-${String(adv._id).slice(-6).toUpperCase()}`;

    // A. Pending Requisition
    if (adv.status === 'pending') {
      const reqDate = resolveEventDate(adv.request_date, adv.createdAt);
      const reqAmount = Number(adv.amount || 0);
      rawLedger.push({
        id: `ADV-REQ-${adv._id}`,
        advance_id: String(adv._id),
        entry_type: 'advance_requested',
        advance_status: 'pending',
        date: reqDate,
        reference: advRef,
        title: `Tour Advance Requested (${adv.purpose || 'Tour'})`,
        amount: reqAmount,
        requested_amount: reqAmount,
        approved_amount: adv.approved_amount != null ? Number(adv.approved_amount) : reqAmount,
        impact_advance_balance: 0,
        impact_payment_entry: 0,
        impact_claim_receivable: 0,
        payment_method: 'Advance Request',
        actor_name: userDoc?.name || 'Self',
        details: adv.purpose || 'Tour advance request pending approval',
        attachments: adv.attachments || [],
        attachment_details: adv.attachment_details || (Array.isArray(adv.attachments) ? adv.attachments : []),
      });
    }

    // B. Approved Awaiting Disbursement
    if (adv.status === 'approved' && !adv.disbursed_at) {
      const appDate = resolveEventDate(adv.approved_at, adv.updatedAt || adv.createdAt);
      const reqAmount = Number(adv.amount || 0);
      const appAmount = adv.approved_amount != null ? Number(adv.approved_amount) : reqAmount;
      rawLedger.push({
        id: `ADV-APP-${adv._id}`,
        advance_id: String(adv._id),
        entry_type: 'advance_approved',
        advance_status: 'approved',
        date: appDate,
        reference: advRef,
        title: `Tour Advance Approved (${adv.purpose || 'Tour'})`,
        amount: appAmount,
        requested_amount: reqAmount,
        approved_amount: appAmount,
        impact_advance_balance: 0,
        impact_payment_entry: 0,
        impact_claim_receivable: 0,
        payment_method: 'Approved (Pending Payout)',
        actor_name: adv.approved_by?.name || 'Manager',
        approved_by: adv.approved_by,
        details: 'Tour advance approved — awaiting disbursement by treasury / finance',
        attachments: adv.attachments || [],
        attachment_details: adv.attachment_details || (Array.isArray(adv.attachments) ? adv.attachments : []),
      });
    }

    // C. Disbursed Advance
    if (adv.disbursed_at || ['disbursed', 'settled', 'recovered', 'refunded'].includes(adv.status)) {
      const disbDate = resolveEventDate(adv.disbursed_at, adv.updatedAt || adv.createdAt);
      const reqAmount = Number(adv.amount || 0);
      const appAmount = adv.approved_amount != null ? Number(adv.approved_amount) : reqAmount;
      const disbAmount = adv.disbursed_amount != null ? Number(adv.disbursed_amount) : appAmount;
      if (disbAmount > 0) {
        rawLedger.push({
          id: `ADV-DISB-${adv._id}`,
          advance_id: String(adv._id),
          entry_type: 'advance_disbursement',
          advance_status: adv.status,
          date: disbDate,
          reference: advRef,
          title: `Tour Advance Disbursed (${adv.purpose || 'Tour'})`,
          amount: disbAmount,
          requested_amount: reqAmount,
          approved_amount: appAmount,
          disbursed_amount: disbAmount,
          impact_advance_balance: +disbAmount,
          impact_payment_entry: 0,
          impact_claim_receivable: 0,
          payment_method: adv.payment_method || 'Bank Transfer',
          transaction_reference: adv.transaction_reference,
          actor_name: adv.disbursed_by?.name || 'Finance Authority',
          approved_by: adv.approved_by,
          disbursed_by: adv.disbursed_by,
          details: adv.disbursement_notes || adv.purpose || 'Tour advance funds disbursed',
          attachments: adv.disbursement_attachments || adv.attachments || [],
          attachment_details: adv.disbursement_attachments || adv.attachment_details || [],
        });
      }
    }

    // D. Refunds
    if (Array.isArray(adv.refunds) && adv.refunds.length > 0) {
      for (const ref of adv.refunds) {
        const refAmount = ref.amount || 0;
        if (refAmount > 0) {
          const refDate = resolveEventDate(ref.accepted_at || ref.refund_date, adv.refunded_at || adv.updatedAt || adv.createdAt);
          rawLedger.push({
            id: `ADV-REF-${adv._id}-${ref._id || ref.refund_date}`,
            advance_id: String(adv._id),
            entry_type: 'advance_refund',
            advance_status: 'refunded',
            date: refDate,
            reference: advRef,
            title: `Tour Advance Refund (${adv.advance_number || 'Advance'})`,
            amount: refAmount,
            impact_advance_balance: -refAmount,
            impact_payment_entry: 0,
            impact_claim_receivable: 0,
            payment_method: ref.payment_method || 'Bank Transfer',
            transaction_reference: ref.transaction_reference,
            actor_name: ref.accepted_by ? (ref.accepted_by?.name || 'Manager / Finance') : 'Company',
            refunded_by: adv.refunded_by || (typeof ref.accepted_by === 'object' ? ref.accepted_by : undefined),
            details: ref.notes || 'Unspent advance refunded back to company',
            attachments: ref.attachments || [],
            attachment_details: ref.attachment_details || [],
          });
        }
      }
    } else if (Number(adv.refunded_amount || 0) > 0) {
      const refAmount = Number(adv.refunded_amount);
      const refDate = resolveEventDate(adv.refunded_at, adv.updatedAt || adv.createdAt);
      rawLedger.push({
        id: `ADV-REF-${adv._id}`,
        advance_id: String(adv._id),
        entry_type: 'advance_refund',
        advance_status: 'refunded',
        date: refDate,
        reference: advRef,
        title: `Tour Advance Refund (${adv.advance_number || 'Advance'})`,
        amount: refAmount,
        impact_advance_balance: -refAmount,
        impact_payment_entry: 0,
        impact_claim_receivable: 0,
        payment_method: adv.refund_reference ? 'Bank / UPI' : 'Refund',
        transaction_reference: adv.refund_reference,
        actor_name: adv.refunded_by?.name || 'Finance Authority',
        refunded_by: adv.refunded_by,
        details: adv.refund_notes || 'Unspent advance refunded back to company',
      });
    }

    // E. Rejected Advance
    if (adv.status === 'rejected') {
      const rejDate = resolveEventDate(adv.approved_at, adv.updatedAt || adv.createdAt);
      const rejAmount = Number(adv.amount || 0);
      rawLedger.push({
        id: `ADV-REJ-${adv._id}`,
        advance_id: String(adv._id),
        entry_type: 'advance_rejected',
        advance_status: 'rejected',
        date: rejDate,
        reference: advRef,
        title: `Rejected Tour Advance (${adv.purpose || 'Advance'})`,
        amount: rejAmount,
        impact_advance_balance: 0,
        impact_payment_entry: 0,
        impact_claim_receivable: 0,
        payment_method: 'Advance Request',
        actor_name: adv.approved_by?.name || 'Manager / Authority',
        approved_by: adv.approved_by,
        details: adv.rejection_reason ? `Rejected: ${adv.rejection_reason}` : (adv.purpose || 'Tour advance request rejected'),
        rejection_reason: adv.rejection_reason || 'Advance request rejected',
        remarks: adv.rejection_reason || 'Advance request rejected',
        attachments: adv.attachments || [],
        attachment_details: adv.attachment_details || (Array.isArray(adv.attachments) ? adv.attachments : []),
      });
    }
  }

  // 2. Expense Claims (Approved, Submitted, Rejected, Draft)
  let draftClaimsAmount = 0;
  let draftClaimsCount = 0;
  let submittedClaimsAmount = 0;
  let submittedClaimsCount = 0;
  let approvedClaimsAmount = 0;
  let approvedClaimsCount = 0;

  for (const rawExp of expenses) {
    const exp = (await withFreshExpenseAttachmentUrls(rawExp).catch(() => rawExp)) || rawExp;
    const effectiveOwner = resolveEffectiveSalesUser(exp, exp.work_plan);
    if (effectiveOwner && !userMatchIds.map(String).includes(String(effectiveOwner))) continue;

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

    if (exp.status === 'draft' && (exp.amount || 0) > 0) {
      draftClaimsAmount += Number(exp.amount) || 0;
      draftClaimsCount += 1;
      const expDate = resolveEventDate(exp.expense_date, exp.createdAt);
      rawLedger.push({
        id: `EXP-DRAFT-${exp._id}`,
        expense_id: String(exp._id),
        claim_source: exp.work_plan ? 'work_plan' : 'direct',
        work_plan: exp.work_plan || null,
        entry_type: 'expense_draft',
        claim_status: 'draft',
        date: expDate,
        reference: exp.bill_number || `EXP-${String(exp._id).slice(-6).toUpperCase()}`,
        title: `Draft Expense Claim (${exp.category || 'General'})`,
        amount: exp.amount,
        claimed_amount: Number(exp.amount || 0),
        approved_amount: null,
        impact_advance_balance: 0,
        impact_payment_entry: 0,
        impact_claim_receivable: 0,
        actor_name: userDoc?.name || 'Self',
        details: exp.description || exp.category || 'Draft field expense claim (Unsubmitted)',
        category: exp.category,
        sub_category: exp.sub_category,
        vendor_name: exp.vendor_name,
        attachments: exp.attachments || [],
        attachment_details: allAtts,
      });
    } else if (exp.status === 'submitted' && (exp.amount || 0) > 0) {
      submittedClaimsAmount += Number(exp.amount) || 0;
      submittedClaimsCount += 1;
      const expDate = resolveEventDate(exp.submitted_at || exp.expense_date, exp.createdAt);
      rawLedger.push({
        id: `EXP-SUB-${exp._id}`,
        expense_id: String(exp._id),
        claim_source: exp.work_plan ? 'work_plan' : 'direct',
        work_plan: exp.work_plan || null,
        entry_type: 'expense_submitted',
        claim_status: 'submitted',
        date: expDate,
        reference: exp.bill_number || `EXP-${String(exp._id).slice(-6).toUpperCase()}`,
        title: `Submitted Expense Claim (${exp.category || 'General'})`,
        amount: exp.amount,
        claimed_amount: Number(exp.amount || 0),
        authorized_amount: exp.authorized_amount != null ? Number(exp.authorized_amount) : null,
        authorized_by: exp.authorized_by,
        authorized_at: exp.authorized_at,
        is_authorization_amended: Boolean(exp.is_authorization_amended),
        approved_amount: null,
        impact_advance_balance: 0,
        impact_payment_entry: 0,
        impact_claim_receivable: 0,
        actor_name: userDoc?.name || 'Self',
        details: exp.description || exp.category || 'Field expense claim submitted for approval',
        category: exp.category,
        sub_category: exp.sub_category,
        vendor_name: exp.vendor_name,
        attachments: exp.attachments || [],
        attachment_details: allAtts,
      });
    } else if (exp.status === 'authorized' && (exp.amount || 0) > 0) {
      const expAuthAmt = exp.authorized_amount != null ? Number(exp.authorized_amount) : Number(exp.amount || 0);
      const expDate = resolveEventDate(exp.authorized_at || exp.submitted_at || exp.expense_date, exp.createdAt);
      rawLedger.push({
        id: `EXP-AUTH-${exp._id}`,
        expense_id: String(exp._id),
        claim_source: exp.work_plan ? 'work_plan' : 'direct',
        work_plan: exp.work_plan || null,
        entry_type: 'expense_authorized',
        claim_status: 'authorized',
        date: expDate,
        reference: exp.bill_number || `EXP-${String(exp._id).slice(-6).toUpperCase()}`,
        title: `Authorized Expense Claim (${exp.category || 'General'})`,
        amount: expAuthAmt,
        claimed_amount: Number(exp.amount || 0),
        authorized_amount: expAuthAmt,
        authorized_by: exp.authorized_by,
        authorized_at: exp.authorized_at,
        is_authorization_amended: Boolean(exp.is_authorization_amended),
        approved_amount: null,
        impact_advance_balance: 0,
        impact_payment_entry: 0,
        impact_claim_receivable: 0,
        actor_name: exp.authorized_by?.name || 'Manager',
        authorized_by: exp.authorized_by,
        details: exp.description || exp.category || 'Field expense claim authorized by Manager',
        category: exp.category,
        sub_category: exp.sub_category,
        vendor_name: exp.vendor_name,
        attachments: exp.attachments || [],
        attachment_details: allAtts,
      });
    } else if (['approved', 'settled'].includes(exp.status) && (exp.amount || 0) > 0) {
      const expApprovedAmt = exp.approved_amount != null ? Number(exp.approved_amount) : Number(exp.amount || 0);
      approvedClaimsAmount += expApprovedAmt;
      approvedClaimsCount += 1;
      const expDate = resolveEventDate(exp.approved_at, exp.updatedAt || exp.createdAt || exp.expense_date);
      rawLedger.push({
        id: `EXP-APP-${exp._id}`,
        expense_id: String(exp._id),
        claim_source: exp.work_plan ? 'work_plan' : 'direct',
        work_plan: exp.work_plan || null,
        entry_type: 'expense_approved',
        claim_status: 'approved',
        date: expDate,
        reference: exp.bill_number || `EXP-${String(exp._id).slice(-6).toUpperCase()}`,
        title: `Approved Expense Claim (${exp.category || 'General'})`,
        amount: expApprovedAmt,
        claimed_amount: Number(exp.amount || 0),
        authorized_amount: exp.authorized_amount != null ? Number(exp.authorized_amount) : null,
        authorized_by: exp.authorized_by,
        authorized_at: exp.authorized_at,
        is_authorization_amended: Boolean(exp.is_authorization_amended),
        approved_amount: expApprovedAmt,
        is_amended: Boolean(exp.is_amended),
        impact_advance_balance: 0,
        impact_payment_entry: 0,
        impact_claim_receivable: +expApprovedAmt,
        actor_name: exp.approved_by?.name || 'Manager',
        approved_by: exp.approved_by,
        details: exp.description || exp.category || 'Verified field expense claim',
        category: exp.category,
        sub_category: exp.sub_category,
        vendor_name: exp.vendor_name,
        settlement_status: exp.settlement_status || 'unsettled',
        attachments: exp.attachments || [],
        attachment_details: allAtts,
      });
    } else if (exp.status === 'rejected' && (exp.amount || 0) > 0) {
      const expDate = resolveEventDate(exp.rejected_at || exp.updatedAt, exp.createdAt || exp.expense_date);
      rawLedger.push({
        id: `EXP-REJ-${exp._id}`,
        expense_id: String(exp._id),
        claim_source: exp.work_plan ? 'work_plan' : 'direct',
        work_plan: exp.work_plan || null,
        entry_type: 'expense_rejected',
        claim_status: 'rejected',
        date: expDate,
        reference: exp.bill_number || `EXP-${String(exp._id).slice(-6).toUpperCase()}`,
        title: `Rejected Expense Claim (${exp.category || 'General'})`,
        amount: exp.amount,
        claimed_amount: Number(exp.amount || 0),
        authorized_amount: exp.authorized_amount != null ? Number(exp.authorized_amount) : null,
        authorized_by: exp.authorized_by,
        authorized_at: exp.authorized_at,
        is_authorization_amended: Boolean(exp.is_authorization_amended),
        approved_amount: 0,
        impact_advance_balance: 0,
        impact_payment_entry: 0,
        impact_claim_receivable: 0,
        actor_name: exp.approved_by?.name || 'Manager',
        approved_by: exp.approved_by,
        details: exp.rejection_reason ? `Rejected: ${exp.rejection_reason}` : (exp.description || 'Expense claim rejected'),
        category: exp.category,
        sub_category: exp.sub_category,
        vendor_name: exp.vendor_name,
        attachments: exp.attachments || [],
        attachment_details: allAtts,
      });
    }
  }

  // 3. Settlements & Direct Payment Entries
  // As per ledger standards: tracks Approved Claims, Payments, and Advance Disbursements/Refunds.
  for (const set of settlements) {
    const setDate = resolveEventDate(set.settled_at || set.settlement_date, set.createdAt || set.updatedAt);

    if (set.settlement_mode === 'payment_entry') {
      const payAmount = Number(set.direct_payment_amount || set.amount || 0);
      rawLedger.push({
        id: `PAY-ENTRY-${set._id}`,
        settlement_id: String(set._id),
        entry_type: 'payment_entry',
        date: setDate,
        reference: set.settlement_number || `PAY-${String(set._id).slice(-6).toUpperCase()}`,
        title: set.settlement_notes || `Direct Treasury Payment Entry`,
        amount: payAmount,
        advance_deduction_amount: 0,
        payment_entry_deduction_amount: 0,
        direct_payment_amount: payAmount,
        impact_advance_balance: 0,
        impact_payment_entry: +payAmount,
        impact_claim_receivable: 0,
        payment_method: set.payment_method || 'Bank Transfer',
        transaction_reference: set.transaction_reference,
        actor_name: set.settled_by?.name || 'Finance Authority',
        settled_by: set.settled_by,
        details: set.settlement_notes || `Direct Treasury payment of ₹${Number(payAmount).toLocaleString('en-IN')}`,
      });
      continue;
    }

    if (Number(set.direct_payment_amount || 0) > 0) {
      const payAmount = Number(set.direct_payment_amount);
      rawLedger.push({
        id: `SETTLE-PAY-${set._id}`,
        settlement_id: String(set._id),
        entry_type: 'payment_entry',
        date: setDate,
        reference: set.settlement_number || `SETTLE-${String(set._id).slice(-6).toUpperCase()}`,
        title: `Reimbursement Payout (${set.settlement_number || 'Settlement'})`,
        amount: payAmount,
        advance_deduction_amount: 0,
        payment_entry_deduction_amount: 0,
        direct_payment_amount: payAmount,
        impact_advance_balance: 0,
        impact_payment_entry: +payAmount,
        impact_claim_receivable: 0,
        payment_method: set.payment_method || 'Bank Transfer',
        transaction_reference: set.transaction_reference,
        actor_name: set.settled_by?.name || 'Finance Authority',
        settled_by: set.settled_by,
        details: set.settlement_notes || `Reimbursement Direct Payout of ₹${Number(payAmount).toLocaleString('en-IN')}`,
      });
    }
  }

  // Chronological sort with type priority so on matching dates/timestamps:
  // Expenses approved first, then payments/settlements applied, then advances disbursed, then refunds
  const typePriority = {
    expense_draft: 1,
    expense_submitted: 2,
    expense_approved: 3,
    payment_entry: 4,
    settlement_voucher: 5,
    advance_requested: 6,
    advance_approved: 7,
    advance_disbursement: 8,
    advance_refund: 9,
    advance_rejected: 10,
    expense_rejected: 11,
  };
  rawLedger.sort((a, b) => {
    const diff = new Date(a.date).getTime() - new Date(b.date).getTime();
    if (diff !== 0) return diff;
    return (typePriority[a.entry_type] || 50) - (typePriority[b.entry_type] || 50);
  });

  // Calculate Lifetime Balances across entire history
  let lifetimeAdvance = 0;
  let lifetimePaymentEntry = 0;
  let lifetimeReceivable = 0;
  for (const item of rawLedger) {
    lifetimeAdvance += item.impact_advance_balance || 0;
    lifetimePaymentEntry += item.impact_payment_entry || 0;
    lifetimeReceivable += item.impact_claim_receivable || 0;
  }

  // Handle Date Filtering with Opening Balance
  const fromDate = query.from_date || query.from ? startOfDay(query.from_date || query.from) : null;
  const toDate = query.to_date || query.to ? endOfDay(query.to_date || query.to) : null;

  let runningAdvance = 0;
  let runningPaymentEntry = 0;
  let runningReceivable = 0;

  let openingAdvance = 0;
  let openingPaymentEntry = 0;
  let openingReceivable = 0;

  const entries = [];

  for (const item of rawLedger) {
    const itemDate = new Date(item.date);

    if (fromDate && itemDate < fromDate) {
      openingAdvance += item.impact_advance_balance || 0;
      openingPaymentEntry += item.impact_payment_entry || 0;
      openingReceivable += item.impact_claim_receivable || 0;
      runningAdvance += item.impact_advance_balance || 0;
      runningPaymentEntry += item.impact_payment_entry || 0;
      runningReceivable += item.impact_claim_receivable || 0;
      continue;
    }

    if (toDate && itemDate > toDate) {
      // Future item beyond date filter: does not affect filtered period balance or entries
      continue;
    }

    runningAdvance += item.impact_advance_balance || 0;
    runningPaymentEntry += item.impact_payment_entry || 0;
    runningReceivable += item.impact_claim_receivable || 0;

    const runningNet = Math.round((runningReceivable - runningAdvance - runningPaymentEntry) * 100) / 100;

    entries.push({
      ...item,
      running_advance_balance: Math.round(runningAdvance * 100) / 100,
      running_payment_entry: Math.round(runningPaymentEntry * 100) / 100,
      running_claim_receivable: Math.round(runningReceivable * 100) / 100,
      running_net_position: runningNet,
    });
  }

  // Metrics computation for unified dossier summary
  const totalAdvancesRequested = advances.reduce((acc, adv) => acc + Number(adv.amount || 0), 0);
  const totalAdvancesApproved = advances.reduce(
    (acc, adv) => acc + (adv.status !== 'rejected' && adv.status !== 'pending' ? Number(adv.approved_amount != null ? adv.approved_amount : adv.amount || 0) : 0),
    0
  );
  const totalAdvancesReceived = advances.reduce(
    (acc, adv) => acc + (adv.disbursed_at || ['disbursed', 'settled', 'recovered', 'refunded'].includes(adv.status)
      ? (adv.disbursed_amount != null ? Number(adv.disbursed_amount) : Number(adv.approved_amount != null ? adv.approved_amount : adv.amount || 0))
      : 0),
    0
  );
  const totalAdvancesRefunded = advances.reduce((acc, adv) => {
    const fromRefunds = Array.isArray(adv.refunds) ? adv.refunds.reduce((sum, r) => sum + Number(r.amount || 0), 0) : 0;
    return acc + (fromRefunds || Number(adv.refunded_amount || 0));
  }, 0);
  const activeAdvanceBal = advances
    .filter((a) => ['disbursed', 'recovered', 'refunded'].includes(a.status))
    .reduce((acc, a) => acc + Number(a.remaining_balance || 0), 0);
  const totalAdvancesAdjusted = Math.max(0, (totalAdvancesReceived - totalAdvancesRefunded) - activeAdvanceBal);

  const allNonDraftClaims = expenses.filter((c) => c.status !== 'draft');
  const totalSubmittedAmt = allNonDraftClaims.reduce((acc, c) => acc + Number(c.amount || 0), 0);
  const unapprovedClaims = expenses.filter((c) => ['submitted', 'authorized'].includes(c.status));
  const totalUnapprovedAmt = unapprovedClaims.reduce((acc, c) => acc + Number(c.amount || 0), 0);
  const approvedClaims = expenses.filter((c) => ['approved', 'settled'].includes(c.status));
  const totalApprovedAmt = approvedClaims.reduce((acc, c) => acc + Number(c.approved_amount != null ? c.approved_amount : (c.amount || 0)), 0);
  const rejectedClaims = expenses.filter((c) => c.status === 'rejected');
  const totalRejectedAmt = rejectedClaims.reduce((acc, c) => acc + Number(c.amount || 0), 0);
  const totalApprovedCuts = approvedClaims.reduce(
    (acc, c) => acc + Math.max(0, Number(c.amount || 0) - Number(c.approved_amount != null ? c.approved_amount : c.amount || 0)),
    0
  );
  const totalClaimsDisallowedAmt = totalRejectedAmt + totalApprovedCuts;
  const decidedClaims = expenses.filter((c) => ['approved', 'settled', 'rejected'].includes(c.status));
  const totalDecidedClaimedAmt = decidedClaims.reduce((acc, c) => acc + Number(c.amount || 0), 0);
  const sanctionRate = totalDecidedClaimedAmt > 0
    ? Math.round((totalApprovedAmt / totalDecidedClaimedAmt) * 100)
    : 100;
  const totalSettledAmt = expenses.reduce((acc, c) => acc + Number(c.settled_amount || 0), 0);
  const unsettledApprovedAmt = approvedClaims.reduce(
    (acc, c) => acc + Math.max(0, Number(c.approved_amount != null ? c.approved_amount : (c.amount || 0)) - Number(c.settled_amount || 0)),
    0
  );

  const paymentEntrySettlements = settlements.filter((s) => s.settlement_mode === 'payment_entry');
  const totalPaymentEntriesAmt = paymentEntrySettlements.reduce(
    (acc, s) => acc + Number(s.direct_payment_amount || s.amount || 0),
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
  const netRunning = Math.round((runningReceivable - runningAdvance - runningPaymentEntry) * 100) / 100;

  return {
    sales_user: toPlain(userDoc) || { _id: finalTargetId, name: 'Executive' },
    opening_advance_balance: Math.round(openingAdvance * 100) / 100,
    opening_payment_entry: Math.round(openingPaymentEntry * 100) / 100,
    opening_claim_receivable: Math.round(openingReceivable * 100) / 100,
    opening_net_position: Math.round((openingReceivable - openingAdvance - openingPaymentEntry) * 100) / 100,
    current_advance_balance: Math.round(runningAdvance * 100) / 100,
    current_payment_entry: Math.round(runningPaymentEntry * 100) / 100,
    total_payment_entries: Math.round(runningPaymentEntry * 100) / 100,
    current_claim_receivable: Math.round(runningReceivable * 100) / 100,
    current_net_position: netRunning,
    lifetime_advance_balance: Math.round(lifetimeAdvance * 100) / 100,
    lifetime_payment_entry: Math.round(lifetimePaymentEntry * 100) / 100,
    lifetime_claim_receivable: Math.round(lifetimeReceivable * 100) / 100,
    lifetime_net_position: Math.round((lifetimeReceivable - lifetimeAdvance - lifetimePaymentEntry) * 100) / 100,
    draft_claim_amount: Math.round(draftClaimsAmount * 100) / 100,
    draft_claim_count: draftClaimsCount,
    submitted_claim_amount: Math.round(submittedClaimsAmount * 100) / 100,
    submitted_claim_count: submittedClaimsCount,
    approved_claim_amount: Math.round(approvedClaimsAmount * 100) / 100,
    approved_claim_count: approvedClaimsCount,
    summary: {
      total_entries: entries.length,
      current_running_balance: netRunning,
      net_balance: netRunning,
      position: netRunning > 0 ? 'Company Payable' : netRunning < 0 ? 'User Owes Company' : 'Settled',
      total_advances_received: totalAdvancesReceived,
      total_advances_requested: totalAdvancesRequested,
      total_advances_approved: totalAdvancesApproved,
      total_advances_refunded: totalAdvancesRefunded,
      total_advances_adjusted: totalAdvancesAdjusted,
      net_advances_disbursed: totalAdvancesReceived - totalAdvancesRefunded,
      total_claims_submitted_count: allNonDraftClaims.length,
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
      draft_claims_amount: Math.round(draftClaimsAmount * 100) / 100,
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
    entries: entries.reverse(), // most recent first for UI
  };
}

/**
 * Returns overall high-level KPI metrics for the expense domain dashboard.
 */
async function getExpenseKpiSummary(query = {}, actor) {
  const { WorkPlanExpense, WorkPlanTourAdvance, WorkPlanExpenseSettlement } = getModels();

  let targetUserIds = null;
  const visible = await getVisibleSalesUserIds(actor);
  const requestedUser = query.sales_user || query.user_id;

  if (query.scope === 'mine') {
    targetUserIds = [String(userId(actor))];
  } else if (requestedUser && requestedUser !== 'all') {
    targetUserIds = [String(requestedUser)];
  } else if (visible !== null) {
    targetUserIds = visible;
  }

  const matchUserIds = targetUserIds ? buildMatchUserIds(targetUserIds) : null;

  const fromDate = query.from_date || query.from;
  const toDate = query.to_date || query.to;

  // Expense Aggregation Pipeline
  const expensePipeline = [
    {
      $match: {
        deletedAt: null,
      },
    },
    {
      $lookup: {
        from: 'workplans',
        localField: 'work_plan',
        foreignField: '_id',
        as: 'parent_plan',
      },
    },
    {
      $unwind: {
        path: '$parent_plan',
        preserveNullAndEmptyArrays: true,
      },
    },
    {
      $match: {
        $or: [
          { 'parent_plan.deletedAt': null },
          { 'parent_plan.deletedAt': { $exists: false } },
        ],
      },
    },
    {
      $addFields: {
        effective_sales_user: {
          $ifNull: ['$sales_user', '$parent_plan.sales_user'],
        },
      },
    },
  ];

  const selfId = String(userId(actor) || '');
  const isMineScope = query.scope === 'mine' || (requestedUser && String(requestedUser) === selfId);

  // Drafts of subordinates are private and must not be populated in team metrics
  if (!isMineScope) {
    if (selfId) {
      expensePipeline.push({
        $match: {
          $or: [
            { sales_user: asObjectId(selfId), status: 'draft' },
            { status: { $ne: 'draft' } },
          ],
        },
      });
    } else {
      expensePipeline.push({
        $match: {
          status: { $ne: 'draft' },
        },
      });
    }
  }

  const expenseMatch = {};
  if (matchUserIds && matchUserIds.length > 0) {
    expenseMatch.effective_sales_user = { $in: matchUserIds };
  }
  if (fromDate || toDate) {
    expenseMatch.expense_date = {};
    if (fromDate) expenseMatch.expense_date.$gte = startOfDay(fromDate);
    if (toDate) expenseMatch.expense_date.$lte = endOfDay(toDate);
  }

  if (Object.keys(expenseMatch).length > 0) {
    expensePipeline.push({ $match: expenseMatch });
  }

  expensePipeline.push({
    $group: {
      _id: null,
      total_logged_amount: { $sum: '$amount' },
      total_logged_count: { $sum: 1 },
      pending_approval_amount: {
        $sum: {
          $cond: [{ $eq: ['$status', 'submitted'] }, '$amount', 0],
        },
      },
      pending_approval_count: {
        $sum: {
          $cond: [{ $eq: ['$status', 'submitted'] }, 1, 0],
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
            { $subtract: ['$amount', { $ifNull: ['$settled_amount', 0] }] },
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
    },
  });

  // Advance filter
  const advanceFilter = {
    status: { $in: ['disbursed', 'recovered', 'refunded'] },
    remaining_balance: { $gt: 0 },
    deletedAt: null,
  };
  if (matchUserIds && matchUserIds.length > 0) {
    advanceFilter.sales_user = { $in: matchUserIds };
  }
  if (fromDate || toDate) {
    advanceFilter.request_date = {};
    if (fromDate) advanceFilter.request_date.$gte = startOfDay(fromDate);
    if (toDate) advanceFilter.request_date.$lte = endOfDay(toDate);
  }

  // Settlement filter
  const startOfMonth = new Date();
  startOfMonth.setDate(1);
  startOfMonth.setHours(0, 0, 0, 0);

  const settlementFilter = {
    deletedAt: null,
    settlement_date: { $gte: startOfMonth },
  };
  if (matchUserIds && matchUserIds.length > 0) {
    settlementFilter.sales_user = { $in: matchUserIds };
  }

  const [claimsAgg, advancesAgg, settlementsAgg] = await Promise.all([
    WorkPlanExpense.aggregate(expensePipeline),
    WorkPlanTourAdvance.aggregate([
      { $match: advanceFilter },
      {
        $group: {
          _id: null,
          active_advances_amount: { $sum: '$remaining_balance' },
          active_advances_count: { $sum: 1 },
        },
      },
    ]),
    WorkPlanExpenseSettlement.aggregate([
      { $match: settlementFilter },
      {
        $group: {
          _id: null,
          settled_this_month_amount: { $sum: '$total_claim_amount' },
          settled_this_month_count: { $sum: 1 },
        },
      },
    ]),
  ]);

  const claims = claimsAgg[0] || {};
  const advances = advancesAgg[0] || {};
  const settlements = settlementsAgg[0] || {};

  return {
    total_claims_logged: {
      amount: claims.total_logged_amount || 0,
      count: claims.total_logged_count || 0,
    },
    pending_approval: {
      amount: claims.pending_approval_amount || 0,
      count: claims.pending_approval_count || 0,
    },
    approved_unsettled: {
      amount: claims.approved_unsettled_amount || 0,
      count: claims.approved_unsettled_count || 0,
    },
    active_tour_advances: {
      amount: advances.active_advances_amount || 0,
      count: advances.active_advances_count || 0,
    },
    settled_this_month: {
      amount: settlements.settled_this_month_amount || 0,
      count: settlements.settled_this_month_count || 0,
    },
  };
}

module.exports = {
  getExecutiveBalances,
  getExecutivePassbook,
  getExpenseKpiSummary,
};
