/**
 * @fileoverview Domain service for Expense Claims (submission, review, approvals, rejections, inspection).
 * @module modules/expense/expenseClaim.service
 */
const { getModels } = require('../../data/mongoRegistry');
const { startOfDay, endOfDay, userId } = require('./expense.constants');
const { ApiError, toPlain, assertMakerChecker } = require('./expense.common');
const {
  isExpenseAdmin,
  isExpenseFinance,
  isExpenseManager,
  isExpenseCoordinator,
} = require('../../middlewares/expenseAuth.middleware');
const { notifyExpenseApproved, notifyExpenseRejected, notifyExpenseRemarkAdded } = require('./expenseNotification.service');
const { getVisibleSalesUserIds, canAccessSalesUser } = require('./teamVisibility.service');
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
 * List expense claims with extensive filtering.
 */
async function listExpenses(query = {}, actor) {
  const { WorkPlan, WorkPlanExpense } = getModels();
  const filter = { deletedAt: null };

  // Scope visible users for managers / coordinators
  const visible = await getVisibleSalesUserIds(actor);
  if (visible !== null) {
    const visibleOids = visible.map(asObjectId).filter(Boolean);
    const targetUser = query.sales_user || query.user_id;
    if (targetUser && targetUser !== 'all') {
      if (!visible.includes(String(targetUser))) {
        return {
          total: 0,
          page: 1,
          limit: Math.min(parseInt(query.limit, 10) || 50, 1000),
          pages: 0,
          data: [],
        };
      }
    } else {
      filter.$and = filter.$and || [];
      filter.$and.push({
        $or: [
          { sales_user: { $in: visibleOids } },
          { sales_user: { $in: visible } },
        ],
      });
    }
  }

  // Filter by user
  const targetUser = query.sales_user || query.user_id;
  if (targetUser && targetUser !== 'all') {
    const uOid = asObjectId(targetUser);
    const userMatchIds = [uOid, targetUser].filter(Boolean);
    const planIds = await WorkPlan.find({
      sales_user: { $in: userMatchIds },
      deletedAt: null,
    }).distinct('_id');

    filter.$and = filter.$and || [];
    filter.$and.push({
      $or: [
        { sales_user: { $in: userMatchIds } },
        { work_plan: { $in: planIds } },
      ],
    });
  }

  // Filter by status
  const isFinanceOnly = isExpenseFinance(actor) && !isExpenseAdmin(actor);
  if (isFinanceOnly || query.role === 'finance') {
    // In finance, only approved claims shall be shown
    filter.status = 'approved';
  } else if (query.status && query.status !== 'all') {
    if (typeof query.status === 'string' && query.status.includes(',')) {
      filter.status = { $in: query.status.split(',').map((s) => s.trim()) };
    } else {
      filter.status = query.status;
    }
  } else {
    // In admin claim list and general views, no need to show draft
    filter.status = { $ne: 'draft' };
  }

  // Filter by category
  if (query.category && query.category !== 'all') {
    filter.category = query.category;
  }

  // Filter by settlement status
  if (query.settlement_status && query.settlement_status !== 'all') {
    filter.settlement_status = query.settlement_status;
  }

  // Filter by date range (matching both expense_date and linked work_plan date)
  const fromDate = query.from_date || query.from || query.start_date;
  const toDate = query.to_date || query.to || query.end_date;
  if (fromDate || toDate) {
    const dateRange = {};
    if (fromDate) dateRange.$gte = startOfDay(fromDate);
    if (toDate) dateRange.$lte = endOfDay(toDate);

    const planIdsInDate = await WorkPlan.find({
      plan_date: dateRange,
      deletedAt: null,
    }).distinct('_id');

    const dateOr = [{ expense_date: dateRange }];
    if (planIdsInDate && planIdsInDate.length > 0) {
      dateOr.push({ work_plan: { $in: planIdsInDate } });
    }

    filter.$and = filter.$and || [];
    filter.$and.push({ $or: dateOr });
  }

  // Filter by claim source (work_plan vs direct)
  const claimSource = String(query.claim_source || query.source || '').toLowerCase();
  if (claimSource === 'direct') {
    filter.work_plan = null;
  } else if (claimSource === 'work_plan') {
    filter.work_plan = { $ne: null };
  }

  // Search keyword (vendor, bill #, description)
  const search = String(query.q || query.search || '').trim();
  if (search) {
    const rgx = new RegExp(search, 'i');
    filter.$and = filter.$and || [];
    filter.$and.push({
      $or: [
        { vendor_name: rgx },
        { bill_number: rgx },
        { description: rgx },
        { category: rgx },
        { sub_category: rgx },
      ],
    });
  }

  const limit = Math.min(parseInt(query.limit, 10) || 50, 1000);
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const skip = (page - 1) * limit;

  const [total, rows] = await Promise.all([
    WorkPlanExpense.countDocuments(filter),
    WorkPlanExpense.find(filter)
      .populate('sales_user', '_id name email department phone')
      .populate({
        path: 'work_plan',
        select: '_id plan_date sales_user status plan_type location remarks',
        populate: {
          path: 'sales_user',
          select: '_id name email department phone',
        },
      })
      .populate('approved_by', '_id name email')
      .populate('authorized_by', '_id name email')
      .populate({ path: 'authorization_amendment_history.amended_by', select: '_id name email', strictPopulate: false })
      .populate({ path: 'amendment_history.amended_by', select: '_id name email', strictPopulate: false })
      .populate('receipt_attachment')
      .populate('attachments')
      .populate('start_reading_image')
      .populate('end_reading_image')
      .sort({ expense_date: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
  ]);

  const normalized = rows.map((r) => {
    const plain = toPlain(r);
    if (!plain.sales_user && plain.work_plan && typeof plain.work_plan === 'object' && plain.work_plan.sales_user) {
      plain.sales_user = plain.work_plan.sales_user;
    }
    return plain;
  });

  const enriched = await enrichExpensesWithWorkPlans(normalized);

  return {
    total,
    page,
    limit,
    pages: Math.ceil(total / limit) || 0,
    data: enriched,
  };
}

/**
 * Enriches expense records with their linked WorkPlan details (plan_type, location, visit_count, work_count/task_count).
 * Only expenses explicitly linked to a work_plan are enriched (no synthetic date-based fallback).
 */
async function enrichExpensesWithWorkPlans(expenses = []) {
  if (!Array.isArray(expenses) || expenses.length === 0) return expenses;
  const { WorkPlan, WorkPlanVisit, WorkPlanWork } = getModels();

  const directPlanIdStrings = new Set();

  for (const exp of expenses) {
    if (exp.work_plan) {
      const pId = typeof exp.work_plan === 'object' ? exp.work_plan._id || exp.work_plan.id : exp.work_plan;
      if (pId && mongoose.Types.ObjectId.isValid(pId)) {
        directPlanIdStrings.add(String(pId));
      }
    }
  }

  // 1. Fetch full details for any directPlanIdStrings if not already loaded with plan_type/location
  const planIdArray = Array.from(directPlanIdStrings).map(asObjectId).filter(Boolean);
  const planDetailsMap = new Map();

  if (planIdArray.length > 0) {
    const fetchedPlans = await WorkPlan.find({ _id: { $in: planIdArray }, deletedAt: null })
      .select('_id plan_date sales_user status plan_type location remarks')
      .populate('sales_user', '_id name email department phone')
      .lean();

    for (const fp of fetchedPlans) {
      planDetailsMap.set(String(fp._id), fp);
    }
  }

  // 2. Aggregate visit and work (task) counts for all plan IDs
  const visitCountMap = new Map();
  const workCountMap = new Map();

  if (planIdArray.length > 0) {
    const aggPromises = [];
    if (WorkPlanVisit && typeof WorkPlanVisit.aggregate === 'function') {
      aggPromises.push(
        WorkPlanVisit.aggregate([
          { $match: { work_plan: { $in: planIdArray }, deletedAt: null } },
          { $group: { _id: '$work_plan', count: { $sum: 1 } } },
        ])
          .then((visitCounts) => {
            for (const vc of visitCounts) {
              visitCountMap.set(String(vc._id), vc.count);
            }
          })
          .catch((err) => {
            logger.warn(`Failed to aggregate visit counts: ${err.message}`);
          })
      );
    }

    if (WorkPlanWork && typeof WorkPlanWork.aggregate === 'function') {
      aggPromises.push(
        WorkPlanWork.aggregate([
          { $match: { work_plan: { $in: planIdArray }, deletedAt: null } },
          { $group: { _id: '$work_plan', count: { $sum: 1 } } },
        ])
          .then((workCounts) => {
            for (const wc of workCounts) {
              workCountMap.set(String(wc._id), wc.count);
            }
          })
          .catch((err) => {
            logger.warn(`Failed to aggregate work counts: ${err.message}`);
          })
      );
    }

    if (aggPromises.length > 0) {
      await Promise.all(aggPromises);
    }
  }

  // 3. Attach enriched work plan ONLY to expenses that are linked to a work plan
  for (const exp of expenses) {
    if (exp.work_plan) {
      const planIdStr = String(typeof exp.work_plan === 'object' ? exp.work_plan._id || exp.work_plan.id : exp.work_plan);
      const basePlan = planDetailsMap.get(planIdStr) || (typeof exp.work_plan === 'object' ? exp.work_plan : null);

      if (basePlan) {
        const vCount = planIdStr ? (visitCountMap.get(planIdStr) || 0) : 0;
        const wCount = planIdStr ? (workCountMap.get(planIdStr) || 0) : 0;
        exp.work_plan = {
          ...basePlan,
          plan_type: basePlan.plan_type || 'Visits',
          location: basePlan.location || '',
          visit_count: vCount,
          work_count: wCount,
          task_count: wCount,
        };
      }
    }
  }

  return expenses;
}

/**
 * Get single expense record with full details.
 */
async function getExpenseById(id) {
  const { WorkPlanExpense } = getModels();
  const expense = await WorkPlanExpense.findOne({ _id: id, deletedAt: null })
    .populate('sales_user', '_id name email department phone')
    .populate({
      path: 'work_plan',
      select: '_id plan_date sales_user status plan_type location remarks',
      populate: {
        path: 'sales_user',
        select: '_id name email department phone',
      },
    })
    .populate('approved_by', '_id name email')
    .populate('authorized_by', '_id name email')
    .populate({ path: 'authorization_amendment_history.amended_by', select: '_id name email', strictPopulate: false })
    .populate({ path: 'amendment_history.amended_by', select: '_id name email', strictPopulate: false })
    .populate('receipt_attachment')
    .populate('attachments')
    .populate('start_reading_image')
    .populate('end_reading_image')
    .populate('settlement_id')
    .lean();

  if (!expense) throw new ApiError(404, 'Expense record not found');
  const plain = toPlain(expense);
  if (!plain.sales_user && plain.work_plan && typeof plain.work_plan === 'object' && plain.work_plan.sales_user) {
    plain.sales_user = plain.work_plan.sales_user;
  }
  const [enriched] = await enrichExpensesWithWorkPlans([plain]);
  return enriched;
}

/**
 * Authorize an expense claim (Line Manager / Coordinator role).
 */
async function authorizeExpenseClaim(expenseId, body = {}, actor) {
  const { WorkPlanExpense } = getModels();
  const expense = await WorkPlanExpense.findOne({ _id: expenseId, deletedAt: null });
  if (!expense) throw new ApiError(404, 'Expense claim not found');

  if (expense.status === 'authorized') {
    return getExpenseById(expense._id);
  }

  if (expense.status !== 'submitted') {
    throw new ApiError(400, `Cannot authorize claim with status '${expense.status}'. Only submitted claims can be authorized.`);
  }

  assertMakerChecker(expense.sales_user, actor, 'authorize');

  const hasAccess = await canAccessSalesUser(actor, expense.sales_user);
  if (!hasAccess) {
    throw new ApiError(403, 'You do not have permission to authorize expenses for this user');
  }

  const claimedAmount = Number(expense.amount);
  const authorizedAmount = body.authorized_amount !== undefined && body.authorized_amount !== null
    ? Number(body.authorized_amount)
    : claimedAmount;

  if (isNaN(authorizedAmount) || authorizedAmount < 0) {
    throw new ApiError(400, 'Invalid authorized amount');
  }
  if (authorizedAmount > claimedAmount) {
    throw new ApiError(400, 'Authorized amount cannot exceed claimed amount');
  }

  expense.status = 'authorized';
  expense.authorized_amount = authorizedAmount;
  expense.authorized_by = asObjectId(userId(actor));
  expense.authorized_at = new Date();
  expense.rejection_reason = undefined;
  expense.updated_by = asObjectId(userId(actor));

  const remarks = String(body.manager_remarks || body.remarks || '').trim();
  if (remarks) {
    expense.manager_remarks = remarks;
    if (!Array.isArray(expense.authority_remarks)) {
      expense.authority_remarks = [];
    }
    const roleName = isExpenseManager(actor) ? 'Manager' : isExpenseCoordinator(actor) ? 'Coordinator' : 'Admin';
    expense.authority_remarks.push({
      remark: `[Authorized: ₹${authorizedAmount}/${claimedAmount}] ${remarks}`,
      user: asObjectId(userId(actor)),
      user_name: actor?.name || actor?.email || 'Line Authority',
      role: roleName,
      remark_type: 'instruction',
      priority: 'medium',
      status: 'responded',
      followup_remarks: [],
      created_at: new Date(),
    });
  }

  await expense.save();
  return getExpenseById(expense._id);
}

/**
 * Amend authorization of an expense claim (Line Manager / Coordinator / Admin).
 */
async function amendExpenseAuthorization(expenseId, body = {}, actor) {
  const { WorkPlanExpense } = getModels();
  const expense = await WorkPlanExpense.findOne({ _id: expenseId, deletedAt: null });
  if (!expense) throw new ApiError(404, 'Expense claim not found');

  if (expense.settlement_status === 'settled') {
    throw new ApiError(400, 'Cannot amend an expense that has already been settled');
  }

  if (expense.status !== 'authorized' && expense.status !== 'approved') {
    throw new ApiError(400, `Cannot amend authorization for claim with status '${expense.status}'. Only authorized or approved claims can be amended.`);
  }

  assertMakerChecker(expense.sales_user, actor, 'amend-authorization');

  const hasAccess = await canAccessSalesUser(actor, expense.sales_user);
  if (!hasAccess) {
    throw new ApiError(403, 'You do not have permission to amend authorization for this user');
  }

  const actorId = asObjectId(userId(actor));
  const reason = String(body.reason || body.remarks || body.manager_remarks || 'Authorization amended').trim();
  const wasApproved = expense.status === 'approved';
  const prevApprovedAmount = expense.approved_amount;
  const prevAuthorizedAmount = expense.authorized_amount != null ? expense.authorized_amount : prevApprovedAmount;

  if (body.revert_to_submitted === true) {
    // Revert to submitted
    expense.status = 'submitted';
    expense.authorization_amendment_history = expense.authorization_amendment_history || [];
    expense.authorization_amendment_history.push({
      action: wasApproved ? 'approval_revoked' : 'authorization_revoked',
      previous_status: wasApproved ? 'approved' : 'authorized',
      previous_approved_amount: wasApproved ? prevApprovedAmount : null,
      previous_authorized_amount: prevAuthorizedAmount,
      new_authorized_amount: null,
      amended_by: actorId,
      amended_at: new Date(),
      reason: `Reverted to submitted: ${reason}`,
      revoked_admin_approval: wasApproved,
    });
    if (wasApproved) {
      expense.amendment_history = expense.amendment_history || [];
      expense.amendment_history.push({
        action: 'approval_revoked',
        previous_approved_amount: prevApprovedAmount,
        new_approved_amount: null,
        amended_by: actorId,
        amended_at: new Date(),
        reason: `Reverted to submitted by supervisory authority: ${reason}. Admin approval revoked.`,
      });
      expense.approved_amount = undefined;
      expense.approved_by = undefined;
      expense.approved_at = undefined;
    }
    expense.is_authorization_amended = true;
    expense.is_amended = true;
    expense.authorized_amount = undefined;
    expense.authorized_by = undefined;
    expense.authorized_at = undefined;
    expense.updated_by = actorId;
    await expense.save();
    return getExpenseById(expense._id);
  }

  const claimedAmount = Number(expense.amount);
  const newAuthorizedAmount = Number(body.authorized_amount);
  if (isNaN(newAuthorizedAmount) || newAuthorizedAmount < 0) {
    throw new ApiError(400, 'Invalid authorized amount');
  }
  if (newAuthorizedAmount > claimedAmount) {
    throw new ApiError(400, 'Authorized amount cannot exceed claimed amount');
  }

  // When amending an approved expense:
  // Status reverts back to 'authorized' and clears approval metadata so Admin must re-approve.
  if (wasApproved) {
    expense.status = 'authorized';
    expense.approved_amount = undefined;
    expense.approved_by = undefined;
    expense.approved_at = undefined;
    expense.amendment_history = expense.amendment_history || [];
    expense.amendment_history.push({
      action: 'approval_revoked',
      previous_approved_amount: prevApprovedAmount,
      new_approved_amount: null,
      amended_by: actorId,
      amended_at: new Date(),
      reason: `Admin approval revoked due to manager/coordinator amendment: ${reason}. Claim returned to authorized state pending admin re-approval.`,
    });
  }

  expense.authorized_amount = newAuthorizedAmount;
  expense.authorized_by = actorId;
  expense.authorized_at = new Date();
  expense.is_authorization_amended = true;
  expense.is_amended = true;
  expense.authorization_amendment_history = expense.authorization_amendment_history || [];
  expense.authorization_amendment_history.push({
    action: wasApproved ? 'approval_revoked' : 'amount_amended',
    previous_status: wasApproved ? 'approved' : 'authorized',
    previous_approved_amount: wasApproved ? prevApprovedAmount : null,
    previous_authorized_amount: prevAuthorizedAmount,
    new_authorized_amount: newAuthorizedAmount,
    amended_by: actorId,
    amended_at: new Date(),
    reason,
    revoked_admin_approval: wasApproved,
  });

  if (body.manager_remarks || body.remarks) {
    expense.manager_remarks = String(body.manager_remarks || body.remarks).trim();
  }
  expense.updated_by = actorId;
  await expense.save();

  return getExpenseById(expense._id);
}

/**
 * Approve an expense claim (Admin role only).
 */
async function approveExpense(expenseId, body = {}, actor) {
  const { WorkPlanExpense } = getModels();
  const expense = await WorkPlanExpense.findOne({ _id: expenseId, deletedAt: null });
  if (!expense) throw new ApiError(404, 'Expense claim not found');

  if (expense.status === 'approved') {
    return getExpenseById(expense._id);
  }

  assertMakerChecker(expense.sales_user, actor, 'approve');

  const claimedAmount = Number(expense.amount);
  const fallbackAmount = expense.authorized_amount !== undefined && expense.authorized_amount !== null
    ? Number(expense.authorized_amount)
    : claimedAmount;
  const approvedAmount = body.approved_amount !== undefined && body.approved_amount !== null
    ? Number(body.approved_amount)
    : fallbackAmount;

  if (isNaN(approvedAmount) || approvedAmount < 0) {
    throw new ApiError(400, 'Invalid approved amount');
  }
  if (approvedAmount > claimedAmount) {
    throw new ApiError(400, 'Approved amount cannot exceed claimed amount');
  }

  expense.status = 'approved';
  expense.approved_amount = approvedAmount;
  expense.approved_by = asObjectId(userId(actor));
  expense.approved_at = new Date();
  expense.rejection_reason = undefined;

  const adminRemarks = String(body.admin_remarks || body.remarks || '').trim();
  if (adminRemarks) {
    expense.admin_remarks = adminRemarks;
    if (!Array.isArray(expense.authority_remarks)) {
      expense.authority_remarks = [];
    }
    expense.authority_remarks.push({
      remark: `[Approved: ₹${approvedAmount}/${claimedAmount}] ${adminRemarks}`,
      user: asObjectId(userId(actor)),
      user_name: actor?.name || actor?.email || 'Expense Admin',
      role: 'Admin',
      remark_type: 'appreciation',
      priority: 'medium',
      status: 'responded',
      followup_remarks: [],
      created_at: new Date(),
    });
  }
  expense.updated_by = asObjectId(userId(actor));
  await expense.save();

  notifyExpenseApproved({ expense, actorUser: actor }).catch(() => { });

  return getExpenseById(expense._id);
}

/**
 * Amend approval of an expense claim (Admin role only).
 */
async function amendExpenseApproval(expenseId, body = {}, actor) {
  const { WorkPlanExpense } = getModels();
  const expense = await WorkPlanExpense.findOne({ _id: expenseId, deletedAt: null });
  if (!expense) throw new ApiError(404, 'Expense claim not found');

  if (expense.status !== 'approved') {
    throw new ApiError(400, `Cannot amend approval for claim with status '${expense.status}'. Only approved claims can be amended.`);
  }

  if (expense.settlement_status === 'settled') {
    throw new ApiError(400, 'Cannot amend an expense that has already been settled');
  }

  assertMakerChecker(expense.sales_user, actor, 'amend-approval');

  const actorId = asObjectId(userId(actor));
  const reason = String(body.reason || body.remarks || body.admin_remarks || 'Approval amended').trim();

  if (body.revert_to_authorized === true) {
    expense.status = 'authorized';
    expense.amendment_history = expense.amendment_history || [];
    expense.amendment_history.push({
      previous_approved_amount: expense.approved_amount,
      new_approved_amount: null,
      amended_by: actorId,
      amended_at: new Date(),
      reason: `Reverted to authorized: ${reason}`,
    });
    expense.is_amended = true;
    expense.approved_amount = undefined;
    expense.approved_by = undefined;
    expense.approved_at = undefined;
    expense.updated_by = actorId;
    await expense.save();
    return getExpenseById(expense._id);
  }

  if (body.revert_to_submitted === true) {
    expense.status = 'submitted';
    expense.amendment_history = expense.amendment_history || [];
    expense.amendment_history.push({
      previous_approved_amount: expense.approved_amount,
      new_approved_amount: null,
      amended_by: actorId,
      amended_at: new Date(),
      reason: `Reverted to submitted: ${reason}`,
    });
    expense.is_amended = true;
    expense.approved_amount = undefined;
    expense.approved_by = undefined;
    expense.approved_at = undefined;
    expense.authorized_amount = undefined;
    expense.authorized_by = undefined;
    expense.authorized_at = undefined;
    expense.updated_by = actorId;
    await expense.save();
    return getExpenseById(expense._id);
  }

  const claimedAmount = Number(expense.amount);
  const newApprovedAmount = Number(body.approved_amount);
  if (isNaN(newApprovedAmount) || newApprovedAmount < 0) {
    throw new ApiError(400, 'Invalid approved amount');
  }
  if (newApprovedAmount > claimedAmount) {
    throw new ApiError(400, 'Approved amount cannot exceed claimed amount');
  }

  const prevAmount = expense.approved_amount;
  expense.approved_amount = newApprovedAmount;
  expense.is_amended = true;
  expense.amendment_history = expense.amendment_history || [];
  expense.amendment_history.push({
    previous_approved_amount: prevAmount,
    new_approved_amount: newApprovedAmount,
    amended_by: actorId,
    amended_at: new Date(),
    reason,
  });

  if (body.admin_remarks || body.remarks) {
    expense.admin_remarks = String(body.admin_remarks || body.remarks).trim();
  }
  expense.updated_by = actorId;
  await expense.save();

  return getExpenseById(expense._id);
}

function resolveBulkAmountOverrides(body = {}, fieldName) {
  const map = new Map();
  if (body && typeof body.amounts === 'object' && body.amounts !== null) {
    for (const [k, v] of Object.entries(body.amounts)) {
      if (v !== undefined && v !== null && v !== '') {
        map.set(String(k), Number(v));
      }
    }
  }
  if (Array.isArray(body?.items)) {
    for (const item of body.items) {
      const id = String(item?.expense_id || item?.id || item?._id || '');
      const val = item?.[fieldName];
      if (id && val !== undefined && val !== null && val !== '') {
        map.set(id, Number(val));
      }
    }
  }
  return map;
}

/**
 * Bulk approve multiple expenses (Admin role only).
 */
async function bulkApproveExpenses(expenseIds = [], body = {}, actor) {
  if (!Array.isArray(expenseIds) || expenseIds.length === 0) {
    throw new ApiError(400, 'expense_ids must be a non-empty array');
  }

  const amountOverrides = resolveBulkAmountOverrides(body, 'approved_amount');
  const results = [];
  for (const id of expenseIds) {
    try {
      const override = amountOverrides.get(String(id));
      const itemBody = override !== undefined && !isNaN(override)
        ? { ...body, approved_amount: override }
        : body;
      const approved = await approveExpense(id, itemBody, actor);
      results.push({ id, success: true, data: approved });
    } catch (err) {
      results.push({ id, success: false, error: err.message });
    }
  }

  return {
    total: expenseIds.length,
    approved_count: results.filter((r) => r.success).length,
    results,
  };
}

/**
 * Bulk authorize multiple expenses (Manager/Coordinator/Admin role).
 */
async function bulkAuthorizeExpenses(expenseIds = [], body = {}, actor) {
  if (!Array.isArray(expenseIds) || expenseIds.length === 0) {
    throw new ApiError(400, 'expense_ids must be a non-empty array');
  }

  const amountOverrides = resolveBulkAmountOverrides(body, 'authorized_amount');
  const results = [];
  for (const id of expenseIds) {
    try {
      const override = amountOverrides.get(String(id));
      const itemBody = override !== undefined && !isNaN(override)
        ? { ...body, authorized_amount: override }
        : body;
      const authorized = await authorizeExpenseClaim(id, itemBody, actor);
      results.push({ id, success: true, data: authorized });
    } catch (err) {
      results.push({ id, success: false, error: err.message });
    }
  }

  return {
    total: expenseIds.length,
    authorized_count: results.filter((r) => r.success).length,
    results,
  };
}

/**
 * Bulk reject multiple expenses (Manager/Coordinator/Admin role).
 */
async function bulkRejectExpenses(expenseIds = [], body = {}, actor) {
  if (!Array.isArray(expenseIds) || expenseIds.length === 0) {
    throw new ApiError(400, 'expense_ids must be a non-empty array');
  }
  const reason = String(body.rejection_reason || body.reason || '').trim();
  if (!reason) {
    throw new ApiError(400, 'rejection_reason is required to reject expense claims');
  }

  const results = [];
  for (const id of expenseIds) {
    try {
      const rejected = await rejectExpense(id, { ...body, rejection_reason: reason }, actor);
      results.push({ id, success: true, data: rejected });
    } catch (err) {
      results.push({ id, success: false, error: err.message });
    }
  }

  return {
    total: expenseIds.length,
    rejected_count: results.filter((r) => r.success).length,
    results,
  };
}

/**
 * Bulk revert multiple rejected expenses back to submitted (Manager/Coordinator/Admin role).
 */
async function bulkRevertRejectedExpenses(expenseIds = [], body = {}, actor) {
  if (!Array.isArray(expenseIds) || expenseIds.length === 0) {
    throw new ApiError(400, 'expense_ids must be a non-empty array');
  }

  const results = [];
  for (const id of expenseIds) {
    try {
      const reverted = await revertRejectedExpense(id, body, actor);
      results.push({ id, success: true, data: reverted });
    } catch (err) {
      results.push({ id, success: false, error: err.message });
    }
  }

  return {
    total: expenseIds.length,
    reverted_count: results.filter((r) => r.success).length,
    results,
  };
}

/**
 * Reject an expense claim (Admin or Manager/Coordinator role).
 */
async function rejectExpense(expenseId, body = {}, actor) {
  const reason = String(body.rejection_reason || body.reason || '').trim();
  if (!reason) {
    throw new ApiError(400, 'rejection_reason is required to reject an expense claim');
  }

  const { WorkPlanExpense } = getModels();
  const expense = await WorkPlanExpense.findOne({ _id: expenseId, deletedAt: null });
  if (!expense) throw new ApiError(404, 'Expense claim not found');

  if (expense.settlement_status === 'settled') {
    throw new ApiError(400, 'Cannot reject an expense that has already been settled');
  }

  assertMakerChecker(expense.sales_user, actor, 'reject');

  const hasAccess = await canAccessSalesUser(actor, expense.sales_user);
  if (!hasAccess) {
    throw new ApiError(403, 'You do not have permission to reject expenses for this user');
  }

  const actorId = asObjectId(userId(actor));
  const actorName = actor?.name || actor?.email || 'Expense Authority';
  const roleName = isExpenseAdmin(actor) ? 'Admin' : isExpenseManager(actor) ? 'Manager' : 'Coordinator';

  expense.status = 'rejected';
  expense.rejection_reason = reason;
  expense.manager_remarks = reason;
  expense.approved_by = undefined;
  expense.approved_at = undefined;
  expense.authorized_by = undefined;
  expense.authorized_at = undefined;
  expense.updated_by = actorId;

  if (!Array.isArray(expense.authority_remarks)) {
    expense.authority_remarks = [];
  }
  expense.authority_remarks.push({
    remark: reason,
    user: actorId,
    user_name: actorName,
    role: roleName,
    remark_type: 'objection',
    priority: 'high',
    status: 'pending_response',
    followup_remarks: [],
    created_at: new Date(),
  });
  await expense.save();

  notifyExpenseRejected({ expense, rejectionReason: reason, actorUser: actor }).catch(() => { });

  return getExpenseById(expense._id);
}

/**
 * Revert a rejected expense claim back to submitted (Admin or Manager/Coordinator role).
 */
async function revertRejectedExpense(expenseId, body = {}, actor) {
  const { WorkPlanExpense } = getModels();
  const expense = await WorkPlanExpense.findOne({ _id: expenseId, deletedAt: null });
  if (!expense) throw new ApiError(404, 'Expense claim not found');

  if (expense.status !== 'rejected') {
    throw new ApiError(400, 'Only rejected expense claims can be reverted');
  }

  assertMakerChecker(expense.sales_user, actor, 'revert');

  const hasAccess = await canAccessSalesUser(actor, expense.sales_user);
  if (!hasAccess) {
    throw new ApiError(403, 'You do not have permission to revert expenses for this user');
  }

  const actorId = asObjectId(userId(actor));
  const reason = String(body.reason || body.remarks || '').trim();
  const prevRejectionReason = expense.rejection_reason;

  expense.status = 'submitted';
  expense.rejection_reason = undefined;
  expense.approved_amount = undefined;
  expense.approved_by = undefined;
  expense.approved_at = undefined;
  expense.authorized_amount = undefined;
  expense.authorized_by = undefined;
  expense.authorized_at = undefined;
  expense.is_amended = true;
  expense.updated_by = actorId;

  expense.amendment_history = expense.amendment_history || [];
  expense.amendment_history.push({
    action: 'status_reverted',
    previous_approved_amount: null,
    new_approved_amount: null,
    amended_by: actorId,
    amended_at: new Date(),
    reason: reason
      ? `Reverted from rejected to submitted: ${reason}`
      : `Reverted from rejected to submitted${prevRejectionReason ? ` (previous rejection: ${prevRejectionReason})` : ''}`,
  });

  await expense.save();

  return getExpenseById(expense._id);
}

/**
 * Create an expense directly.
 */
async function createExpense(data = {}, actor) {
  const { WorkPlanExpense } = getModels();

  const targetSalesUser = data.sales_user || data.user_id || userId(actor);
  if (!targetSalesUser) {
    throw new ApiError(400, 'sales_user is required');
  }

  const expenseDate = data.expense_date ? new Date(data.expense_date) : new Date();
  const amount = Number(data.amount);
  if (Number.isNaN(amount) || amount <= 0) {
    throw new ApiError(400, 'Valid amount is required (greater than 0)');
  }

  const category = data.category;
  if (!category) {
    throw new ApiError(400, 'category is required');
  }

  const newDoc = await WorkPlanExpense.create({
    work_plan: data.work_plan ? asObjectId(data.work_plan) : null,
    sales_user: asObjectId(targetSalesUser),
    expense_date: expenseDate,
    expense_type: data.expense_type ? String(data.expense_type).trim() : undefined,
    category,
    sub_category: data.sub_category || '',
    custom_field_values: Array.isArray(data.custom_field_values) ? data.custom_field_values : [],
    amount,
    quantity: data.quantity != null && data.quantity !== '' ? Number(data.quantity) : undefined,
    unit_rate: data.unit_rate != null && data.unit_rate !== '' ? Number(data.unit_rate) : undefined,
    payment_mode: data.payment_mode || 'Cash',
    vendor_name: data.vendor_name || '',
    bill_number: data.bill_number || '',
    bill_date: data.bill_date ? new Date(data.bill_date) : undefined,
    description: data.description || '',
    receipt_attachment: asObjectId(data.receipt_attachment),
    attachments: Array.isArray(data.attachments) ? data.attachments.map(asObjectId).filter(Boolean) : [],
    start_reading: data.start_reading,
    closing_reading: data.closing_reading,
    total_km: data.total_km,
    rate_per_km: data.rate_per_km || 3.5,
    start_reading_image: asObjectId(data.start_reading_image),
    end_reading_image: asObjectId(data.end_reading_image),
    status: data.status === 'draft' ? 'draft' : 'submitted',
    submitted_at: data.status === 'draft' ? undefined : new Date(),
    created_by: asObjectId(userId(actor)),
  });

  return getExpenseById(newDoc._id);
}

/**
 * Adds an authority directive / remark to an expense claim.
 */
async function addExpenseAuthorityRemark(expenseId, body = {}, actor) {
  const { WorkPlanExpense } = getModels();
  const expense = await WorkPlanExpense.findOne({ _id: expenseId, deletedAt: null });
  if (!expense) throw new ApiError(404, 'Expense claim not found');

  const hasAccess = await canAccessSalesUser(actor, expense.sales_user);
  if (!hasAccess) {
    throw new ApiError(403, 'You do not have permission to add remarks for this user');
  }

  const remarkText =
    (typeof body.manager_remarks === 'string' && body.manager_remarks.trim()) ||
    (typeof body.authority_remark === 'string' && body.authority_remark.trim()) ||
    (typeof body.authority_remarks === 'string' && body.authority_remarks.trim()) ||
    (typeof body.remark === 'string' && body.remark.trim());

  if (!remarkText) {
    throw new ApiError(400, 'Remark text is required');
  }

  expense.manager_remarks = remarkText;
  if (!Array.isArray(expense.authority_remarks)) {
    expense.authority_remarks = [];
  }

  const actorId = asObjectId(userId(actor));
  const actorName = actor?.name || actor?.email || 'Senior Authority';
  const actorRole = isExpenseAdmin(actor)
    ? 'Admin'
    : isExpenseManager(actor)
    ? 'Manager'
    : isExpenseCoordinator(actor)
    ? 'Coordinator'
    : isExpenseFinance(actor)
    ? 'Finance'
    : 'Senior Authority';

  const remarkType = ['instruction', 'appreciation', 'objection'].includes(body.remark_type)
    ? body.remark_type
    : 'instruction';
  const priority = ['low', 'medium', 'high', 'urgent'].includes(body.priority)
    ? body.priority
    : 'medium';
  const expectedFollowupDate = body.expected_followup_date ? new Date(body.expected_followup_date) : undefined;
  const initialStatus = remarkType === 'appreciation' ? 'responded' : 'pending_response';

  expense.authority_remarks.push({
    remark: remarkText,
    user: actorId,
    user_name: actorName,
    role: actorRole,
    remark_type: remarkType,
    priority,
    expected_followup_date: expectedFollowupDate,
    status: initialStatus,
    followup_remarks: [],
    created_at: new Date(),
  });

  expense.updated_by = actorId;
  await expense.save();

  notifyExpenseRemarkAdded({ expense, remarkText, actorUser: actor }).catch(() => { });

  return getExpenseById(expense._id);
}

/**
 * Update the closed-loop status of an authority remark / objection on an expense claim.
 * e.g. Resolve an objection/directive with resolution remarks.
 */
async function updateExpenseRemarkStatus(expenseId, body = {}, actor) {
  const { WorkPlanExpense } = getModels();
  const expense = await WorkPlanExpense.findOne({ _id: expenseId, deletedAt: null });
  if (!expense) throw new ApiError(404, 'Expense claim not found');

  const hasAccess = await canAccessSalesUser(actor, expense.sales_user);
  if (!hasAccess) {
    throw new ApiError(403, 'You do not have permission to update remarks for this user');
  }

  if (!Array.isArray(expense.authority_remarks)) {
    expense.authority_remarks = [];
  }

  const remarkId = body.remark_id || body.remarkId;
  let remark = null;
  if (remarkId && String(remarkId) !== 'latest' && String(remarkId) !== 'legacy') {
    remark = expense.authority_remarks.find((r) => String(r._id) === String(remarkId));
  }
  if (!remark && expense.authority_remarks.length > 0) {
    remark = expense.authority_remarks[expense.authority_remarks.length - 1];
  }

  const actorId = asObjectId(userId(actor));
  const actorName = actor?.name || actor?.email || 'Expense Admin';
  const actorRole = isExpenseAdmin(actor)
    ? 'Admin'
    : isExpenseManager(actor)
    ? 'Manager'
    : isExpenseCoordinator(actor)
    ? 'Coordinator'
    : isExpenseFinance(actor)
    ? 'Finance'
    : 'Senior Authority';
  const targetStatus = body.status || 'resolved';

  // If no remark exists yet (e.g. legacy manager_remarks or rejection_reason), initialize one
  if (!remark) {
    const text =
      (expense.manager_remarks && expense.manager_remarks.trim()) ||
      (expense.rejection_reason && expense.rejection_reason.trim()) ||
      'Audit Objection Note';
    remark = {
      remark: text,
      user: actorId,
      user_name: actorName,
      role: actorRole,
      remark_type: 'objection',
      priority: 'high',
      status: targetStatus,
      followup_remarks: [],
      created_at: expense.updatedAt || expense.createdAt || new Date(),
    };
    expense.authority_remarks.push(remark);
  } else {
    remark.status = targetStatus;
  }

  if (targetStatus === 'resolved') {
    remark.resolution_remarks = (body.resolution_remarks && String(body.resolution_remarks).trim()) || undefined;
    remark.resolved_at = new Date();
    remark.resolved_by = actorId;
    remark.resolved_by_name = actorName;
  } else if (targetStatus === 'pending_response') {
    remark.resolved_at = undefined;
    remark.resolved_by = undefined;
    remark.resolved_by_name = undefined;
  }

  expense.updated_by = actorId;
  await expense.save();

  return getExpenseById(expense._id);
}

const { getExpCache, withInvalidation } = require('../../utils/expCache');

const invClaim = (fn) =>
  withInvalidation(
    fn,
    {
      prefixes: ['claim:', 'passbook:', 'dir:users:'],
      cross: [{ namespace: 'wp', prefixes: ['plan:item:', 'plan:list:', 'plan:stats:', 'analytics:'] }],
    },
    { event: 'expense:sync' }
  );

module.exports = {
  listExpenses: (...args) => {
    const [query, actor] = args;
    const cache = getExpCache();
    const uid = String(actor?._id || actor?.id || 'anon');
    return cache.getOrSet(
      `claim:list:${uid}:${cache.hashQuery(query)}`,
      () => listExpenses(...args),
      45
    );
  },
  getExpenseById: (...args) => {
    const [id, actor] = args;
    const uid = String(actor?._id || actor?.id || 'anon');
    return getExpCache().getOrSet(
      `claim:item:${id}:${uid}`,
      () => getExpenseById(...args),
      120
    );
  },
  authorizeExpenseClaim: invClaim(authorizeExpenseClaim),
  amendExpenseAuthorization: invClaim(amendExpenseAuthorization),
  approveExpense: invClaim(approveExpense),
  amendExpenseApproval: invClaim(amendExpenseApproval),
  bulkApproveExpenses: invClaim(bulkApproveExpenses),
  bulkAuthorizeExpenses: invClaim(bulkAuthorizeExpenses),
  bulkRejectExpenses: invClaim(bulkRejectExpenses),
  bulkRevertRejectedExpenses: invClaim(bulkRevertRejectedExpenses),
  rejectExpense: invClaim(rejectExpense),
  revertRejectedExpense: invClaim(revertRejectedExpense),
  createExpense: invClaim(createExpense),
  addExpenseAuthorityRemark: invClaim(addExpenseAuthorityRemark),
  updateExpenseRemarkStatus: invClaim(updateExpenseRemarkStatus),
};

