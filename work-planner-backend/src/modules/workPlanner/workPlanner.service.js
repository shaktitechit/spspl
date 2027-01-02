/**
 * @fileoverview Work Planner: business rules and mongoose persistence with portal role support.
 * @module modules/workPlanner/workPlanner.service
 */
const mongoose = require('mongoose');
const { getModels } = require('../../data/mongoRegistry');
const { toPlain } = require('../../utils/mongoJson');
const { ApiError } = require('../../utils/ApiError');
const { logger } = require('../../utils/logger');
const activityService = require('../activity/activity.service');
const portalSettingsService = require('./portalSettings.service');
const notificationService = require('../notifications/notification.service');
const {
  sendWorkPlanCompletedEmail,
  sendCustomDayEndEmail,
  sendCustomWorkPlanCreationEmail,
  getWorkPlannerManagers,
  renderVisitsTable,
  renderTasksTable,
} = require('./workPlanNotification.service');
const {
  notifyWorkPlanCreated,
  notifyWorkPlanSubmitted,
  notifyWorkPlanApproved,
  notifyWorkPlanRejected,
  notifyVisitCreated,
  notifyTaskCreated,
  notifyAuthorityRemarkAdded,
  notifyJuniorFollowupAdded,
  notifyDirectiveResolved,
  notifyExpenseSubmitted,
  notifyExpenseApproved,
  notifyExpenseRejected,
  notifyDayEndCompleted,
} = require('./workPlannerAutoNotification.service');
const { resolveReportingStakeholderEmails } = require('./workPlannerTeamReporting.service');
const { syncPartyMasterForVisit } = require('./partySync.service');
const {
  EDITABLE_PLAN_STATUSES,
  EDITABLE_EXPENSE_STATUSES,
  TERMINAL_VISIT_STATUSES,
  TRAVEL_SUB_CATEGORIES,
  startOfDay,
  endOfDay,
  isAdminDept,
  isWpAdmin,
  isWpManager,
  isWpCoordinator,
  isWpElevated,
  isExecutive,
  isExpenseAddWindowOpen,
  isExpenseAddWindowEnded,
  isExpenseReceiptRequired,
} = require('./workPlanner.constants');
const {
  canAccessSalesUser,
  applySalesUserFilter,
  getVisibleSalesUserIds,
} = require('./teamVisibility.service');

function userId(user) {
  return user?._id || user?.id;
}

function getUserRole(user) {
  if (!user) return 'Executive';
  if (isWpAdmin(user)) return 'Portal Admin';
  if (isWpManager(user)) return 'Senior Manager';
  if (isWpCoordinator(user)) return 'Coordinator';
  if (isExecutive(user)) return 'Executive';

  const rawRole =
    user.role ||
    user.user_role ||
    (Array.isArray(user.roles) ? user.roles[0] : null) ||
    (Array.isArray(user.role_codes) ? user.role_codes[0] : null) ||
    user.department;

  if (rawRole) {
    const r = String(rawRole).toLowerCase();
    if (r.includes('admin') || r.includes('root') || r.includes('director')) return 'Portal Admin';
    if (r.includes('coord')) return 'Coordinator';
    if (r.includes('manager') || r.includes('mgmt') || r.includes('lead') || r.includes('head')) return 'Senior Manager';
    if (r.includes('sales') || r.includes('exec') || r.includes('officer') || r.includes('rep') || r.includes('user')) return 'Executive';
  }

  return 'Executive';
}

function applyAuthorityRemarks(doc, body, user) {
  if (!doc || !body) return null;
  const remarkText =
    (typeof body.manager_remarks === 'string' && body.manager_remarks.trim()) ||
    (typeof body.authority_remark === 'string' && body.authority_remark.trim()) ||
    (typeof body.authority_remarks === 'string' && body.authority_remarks.trim()) ||
    (typeof body.remark === 'string' && body.remark.trim());

  if (remarkText) {
    doc.manager_remarks = remarkText;
    if (!Array.isArray(doc.authority_remarks)) {
      doc.authority_remarks = [];
    }
    const uid = userId(user);
    const uName = user?.name || user?.email || 'Senior Authority';
    let uRole = getUserRole(user);
    if (uRole === 'Executive' && isWpElevated(user)) {
      uRole = 'Senior Authority';
    }

    const remarkType = ['instruction', 'appreciation', 'objection'].includes(body.remark_type)
      ? body.remark_type
      : 'instruction';
    const priority = ['low', 'medium', 'high', 'urgent'].includes(body.priority)
      ? body.priority
      : 'medium';
    const expectedFollowupDate = body.expected_followup_date ? new Date(body.expected_followup_date) : undefined;
    const initialStatus = remarkType === 'objection' ? 'pending_response' : 'responded';

    doc.authority_remarks.push({
      remark: remarkText,
      user: uid,
      user_name: uName,
      role: uRole,
      remark_type: remarkType,
      priority,
      expected_followup_date: expectedFollowupDate,
      status: initialStatus,
      followup_remarks: [],
      created_at: new Date(),
    });
    return remarkText;
  }
  return null;
}

/** Aggregate $match needs ObjectId; req.user ids are strings (see toReqUser). */
function asObjectId(id) {
  if (!id) return null;
  if (id instanceof mongoose.Types.ObjectId) return id;
  try {
    return new mongoose.Types.ObjectId(String(id));
  } catch {
    return null;
  }
}

function parseCsvInts(value) {
  if (value == null || value === '') return [];
  const parts = Array.isArray(value) ? value : String(value).split(',');
  return parts
    .map((part) => parseInt(String(part).trim(), 10))
    .filter((n) => Number.isFinite(n));
}

function toValidDate(val, baseDate) {
  if (val == null || val === '') return undefined;
  if (val instanceof Date) return isNaN(val.getTime()) ? undefined : val;
  const d = new Date(val);
  if (!isNaN(d.getTime())) return d;

  if (typeof val === 'string') {
    const trimmed = val.trim();
    const timeMatch = trimmed.match(/^([01]?\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?\s*([AP]M)?$/i);
    if (timeMatch) {
      let hours = parseInt(timeMatch[1], 10);
      const minutes = parseInt(timeMatch[2], 10);
      const seconds = timeMatch[3] ? parseInt(timeMatch[3], 10) : 0;
      const ampm = timeMatch[4] ? timeMatch[4].toUpperCase() : null;

      if (ampm === 'PM' && hours < 12) hours += 12;
      if (ampm === 'AM' && hours === 12) hours = 0;

      const base = baseDate ? new Date(baseDate) : new Date();
      if (isNaN(base.getTime())) return undefined;
      base.setHours(hours, minutes, seconds, 0);
      return base;
    }
  }
  return undefined;
}

/** Date-range (`from`/`to`) or year+month (`years`, `months` 1–12) match on a date field. */
function planDatePeriodMatch(query = {}, datePath = 'plan_date') {
  if (query.from || query.to) {
    const range = {};
    if (query.from) range.$gte = startOfDay(query.from);
    if (query.to) range.$lte = endOfDay(query.to);
    return { [datePath]: range };
  }

  if (query.years == null && query.months == null) return {};

  const years = parseCsvInts(query.years);
  const months = parseCsvInts(query.months);
  if (years.length === 0 || months.length === 0) {
    return { $expr: { $eq: [0, 1] } };
  }

  const clauses = [
    { $in: [{ $year: `$${datePath}` }, years] },
    { $in: [{ $month: `$${datePath}` }, months] },
  ];
  return { $expr: { $and: clauses } };
}

function sameId(a, b) {
  if (!a || !b) return false;
  return String(a).toLowerCase().trim() === String(b).toLowerCase().trim();
}

function isOwner(plan, user) {
  if (!plan || !user) return false;
  const currentUid = userId(user) || user.sub;
  const planSalesUserId = plan.sales_user?._id || plan.sales_user?.id || plan.sales_user;
  if (sameId(planSalesUserId, currentUid)) return true;

  const planSalesEmail = plan.sales_user?.email || plan.sales_user_email;
  const currentUserEmail = user.email;
  if (planSalesEmail && currentUserEmail && String(planSalesEmail).toLowerCase().trim() === String(currentUserEmail).toLowerCase().trim()) {
    return true;
  }

  return false;
}

async function assertCanView(plan, user) {
  if (await canAccessSalesUser(user, plan.sales_user)) return;
  throw new ApiError(403, 'You do not have access to this work plan');
}

async function assertCanEditStructure(plan, user) {
  if (!(await canAccessSalesUser(user, plan.sales_user))) {
    throw new ApiError(403, 'Only the plan owner or their manager can edit this work plan');
  }
  // Admin / manager (within team scope) may keep editing after submit/approve/completed.
  if (isWpElevated(user)) {
    return;
  }
  // Executive owners may edit planned, draft, or rejected plans (and Leave plans).
  if (!EDITABLE_PLAN_STATUSES.includes(plan.status) && !(plan.plan_type === 'Leave' && (plan.status === 'completed' || plan.status === 'planned'))) {
    throw new ApiError(400, `Cannot edit a work plan in status "${plan.status}"`);
  }
}

async function assertCanEditVisits(plan, user) {
  if (!(await canAccessSalesUser(user, plan.sales_user))) {
    throw new ApiError(403, 'Only the plan owner or their manager can edit this work plan');
  }
  if (isWpElevated(user)) {
    return;
  }
  // Executive owners may edit visits/tasks on planned, draft, rejected, approved, submitted, or completed plans.
  if (!['planned', 'draft', 'rejected', 'approved', 'submitted', 'completed'].includes(plan.status)) {
    throw new ApiError(400, `Cannot edit visits for a work plan in status "${plan.status}"`);
  }
}

async function assertValidPlanDateForUser(planDateInput, user) {
  if (isWpElevated(user)) return;
  const settings = await portalSettingsService.getEffectiveSettingsForUser(userId(user));
  const pDate = startOfDay(planDateInput);

  // 1.b Check advance planning days limit
  const maxAdvance = Number(settings.maxAdvancePlanningDays || 14);
  const maxAllowed = startOfDay(new Date());
  maxAllowed.setUTCDate(maxAllowed.getUTCDate() + maxAdvance);

  if (pDate.getTime() > maxAllowed.getTime()) {
    throw new ApiError(
      400,
      `Work plans can only be planned up to ${maxAdvance} days in advance.`,
    );
  }

  // 1.c Check backdated plans limit
  const allowBackdated = Boolean(settings.allowBackdatedPlans);
  const maxBackDays = allowBackdated ? Number(settings.maxAllowedBackdatedDays ?? 2) : 0;
  const minAllowed = startOfDay(new Date());
  if (maxBackDays > 0) {
    minAllowed.setUTCDate(minAllowed.getUTCDate() - maxBackDays);
  }

  if (pDate.getTime() < minAllowed.getTime()) {
    if (!allowBackdated) {
      throw new ApiError(400, 'Backdated work plans are not permitted by portal governance rules.');
    }
    throw new ApiError(
      400,
      `Executives cannot create or edit work plans for dates earlier than ${maxBackDays} days before today.`,
    );
  }
}

async function assertPlanningRestrictions(salesUserId, planDateInput, user) {
  if (
    isWpAdmin(user) ||
    (isWpElevated(user) && String(salesUserId || '') !== String(userId(user) || ''))
  ) {
    return;
  }
  const settings = await portalSettingsService.getEffectiveSettingsForUser(salesUserId || userId(user));
  const { WorkPlan, WorkPlanVisit, WorkPlanWork, WorkPlanExpense } = getModels();

  // 3. Other Restrictions: Block planning if objections by senior have not been replied to
  if (settings.blockPlanningIfSeniorObjectionsUnresolved) {
    const pendingObjectionMatch = {
      sales_user: salesUserId,
      deletedAt: null,
      authority_remarks: {
        $elemMatch: {
          remark_type: 'objection',
          status: 'pending_response',
        },
      },
    };

    const [objPlan, objVisit, objWork, objExpense] = await Promise.all([
      WorkPlan.findOne(pendingObjectionMatch).select('plan_date authority_remarks').lean(),
      WorkPlanVisit ? WorkPlanVisit.findOne(pendingObjectionMatch).select('plan_date authority_remarks').lean() : null,
      WorkPlanWork ? WorkPlanWork.findOne(pendingObjectionMatch).select('plan_date authority_remarks').lean() : null,
      WorkPlanExpense ? WorkPlanExpense.findOne(pendingObjectionMatch).select('expense_date authority_remarks').lean() : null,
    ]);

    const firstBlocking = objPlan || objVisit || objWork || objExpense;
    if (firstBlocking) {
      const objection = (firstBlocking.authority_remarks || []).find(
        (r) => r.remark_type === 'objection' && r.status === 'pending_response'
      );
      const rawDate = firstBlocking.plan_date || firstBlocking.expense_date;
      const formattedDate = rawDate ? new Date(rawDate).toISOString().slice(0, 10) : 'a previous record';
      throw new ApiError(
        400,
        `Cannot create/submit plan: You have a pending senior objection for ${formattedDate}: "${objection?.remark || 'Senior objection pending'}". Please reply to this objection first.`,
      );
    }
  }

  // 2.c Day End: Block next day plan if Day-End is pending for previous workday
  if (settings.blockNextDayPlanIfDayEndPending) {
    const pDate = startOfDay(planDateInput);
    const priorPlan = await WorkPlan.findOne({
      sales_user: salesUserId,
      plan_date: { $lt: pDate },
      deletedAt: null,
      plan_type: { $ne: 'Leave' },
    })
      .sort({ plan_date: -1 })
      .select('plan_date status plan_type')
      .lean();

    if (priorPlan && priorPlan.status !== 'completed') {
      const priorDateStr = new Date(priorPlan.plan_date).toISOString().slice(0, 10);
      throw new ApiError(
        400,
        `Cannot create/submit plan: Day-End debrief report for previous workday (${priorDateStr}) has not been submitted yet.`,
      );
    }
  }
}

async function logActivity(user, planId, action, message, extra = {}) {
  await activityService.create({
    actor: userId(user),
    entity_type: 'work_plan',
    entity_id: planId,
    action,
    message,
    ...extra,
  });
}

function parseStandaloneId(id) {
  if (typeof id !== 'string' || !id.startsWith('standalone_')) return null;
  const parts = id.split('_');
  // standalone_<userId>_<YYYY-MM-DD>
  const salesUserId = parts[1];
  const dateStr = parts.slice(2).join('_');
  return { salesUserId, dateStr };
}

async function loadPlanOrThrow(id) {
  const parsed = parseStandaloneId(id);
  if (parsed) {
    const { User, WorkPlanVisit, WorkPlanWork } = getModels();
    const userDoc =
      parsed.salesUserId && mongoose.Types.ObjectId.isValid(parsed.salesUserId)
        ? await User.findById(parsed.salesUserId).select('name email department').lean()
        : null;
    const planDate =
      parsed.dateStr && parsed.dateStr !== 'nodate' ? startOfDay(parsed.dateStr) : new Date();

    const [visitCount, workCount] = await Promise.all([
      parsed.salesUserId
        ? WorkPlanVisit.countDocuments({
          sales_user: parsed.salesUserId,
          work_plan: null,
          deletedAt: null,
          ...(parsed.dateStr && parsed.dateStr !== 'nodate'
            ? { plan_date: { $gte: startOfDay(parsed.dateStr), $lte: endOfDay(parsed.dateStr) } }
            : {}),
        })
        : 0,
      parsed.salesUserId
        ? WorkPlanWork.countDocuments({
          sales_user: parsed.salesUserId,
          work_plan: null,
          deletedAt: null,
          ...(parsed.dateStr && parsed.dateStr !== 'nodate'
            ? { plan_date: { $gte: startOfDay(parsed.dateStr), $lte: endOfDay(parsed.dateStr) } }
            : {}),
        })
        : 0,
    ]);

    const planType =
      visitCount > 0 && workCount > 0
        ? 'Tasks & Visits'
        : visitCount > 0
          ? 'Visits'
          : 'Work From Office';

    return {
      _id: id,
      id: id,
      is_standalone: true,
      plan_date: planDate,
      sales_user: userDoc || parsed.salesUserId,
      status: 'planned',
      plan_type: planType,
      location: 'HQ / Territory',
      remarks: '',
      is_discussed_with_manager: false,
      visit_count: visitCount,
      work_count: workCount,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  }

  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(404, 'Work plan not found');
  }

  const { WorkPlan } = getModels();
  const plan = await WorkPlan.findOne({ _id: id, deletedAt: null })
    .populate('sales_user', 'name email department')
    .populate('approved_by', 'name email')
    .populate('discussed_manager_id', 'name email department')
    .populate('day_end.attachments')
    .lean();
  if (!plan) throw new ApiError(404, 'Work plan not found');
  return plan;
}

async function loadVisits(planId) {
  const { WorkPlanVisit } = getModels();
  const parsed = parseStandaloneId(planId);
  let filter;
  if (parsed) {
    const planDate = parsed.dateStr && parsed.dateStr !== 'nodate' ? startOfDay(parsed.dateStr) : null;
    filter = {
      sales_user: parsed.salesUserId,
      work_plan: null,
      deletedAt: null,
      ...(planDate ? { plan_date: { $gte: startOfDay(planDate), $lte: endOfDay(planDate) } } : {}),
    };
  } else if (!mongoose.Types.ObjectId.isValid(planId)) {
    return [];
  } else {
    filter = { work_plan: planId, deletedAt: null };
  }

  const rows = await WorkPlanVisit.find(filter)
    .populate('party', 'party_name mobile email contact_person contacts billing_address shipping_address')
    .populate('created_by', 'name email')
    .populate('updated_by', 'name email')
    .sort({ sequence: 1 })
    .lean();
  const { withFreshVisitSelfieUrls } = require('../../services/fileManagement');
  return Promise.all(
    rows.map(async (v) => {
      const plain = toPlain(v);
      if (!plain.check_in_address && typeof plain.check_in_lat === 'number' && typeof plain.check_in_lng === 'number') {
        plain.check_in_address = `Lat: ${plain.check_in_lat.toFixed(4)}, Lng: ${plain.check_in_lng.toFixed(4)}`;
      }
      if (!plain.check_out_address && typeof plain.check_out_lat === 'number' && typeof plain.check_out_lng === 'number') {
        plain.check_out_address = `Lat: ${plain.check_out_lat.toFixed(4)}, Lng: ${plain.check_out_lng.toFixed(4)}`;
      }
      return withFreshVisitSelfieUrls(plain);
    })
  );
}

async function loadExpenses(planId) {
  if (parseStandaloneId(planId) || !mongoose.Types.ObjectId.isValid(planId)) {
    return [];
  }
  const { WorkPlanExpense } = getModels();
  const { withFreshExpenseAttachmentUrls } = require('../../services/fileManagement');
  const rows = await WorkPlanExpense.find({ work_plan: planId, deletedAt: null })
    .populate('sales_user', 'name email department')
    .populate('receipt_attachment')
    .populate('attachments')
    .populate('start_reading_image')
    .populate('end_reading_image')
    .populate('authorized_by', 'name email')
    .populate('approved_by', 'name email')
    .populate('created_by', 'name email')
    .sort({ expense_date: 1, createdAt: 1 })
    .lean();
  return Promise.all(rows.map((row) => withFreshExpenseAttachmentUrls(toPlain(row))));
}

function buildExpenseTotals(expenses) {
  let expense_total = 0;
  let expense_approved_total = 0;
  const visit_expense_totals = {};

  for (const exp of expenses) {
    const amount = Number(exp.amount) || 0;
    expense_total += amount;
    if (exp.status === 'approved') {
      const approvedAmount = exp.approved_amount != null ? Number(exp.approved_amount) : amount;
      expense_approved_total += approvedAmount;
    }
    const visitKey = exp.work_plan_visit
      ? String(exp.work_plan_visit._id || exp.work_plan_visit)
      : null;
    if (visitKey) {
      visit_expense_totals[visitKey] = (visit_expense_totals[visitKey] || 0) + amount;
    }
  }

  return { expense_total, expense_approved_total, visit_expense_totals };
}

async function getWithVisits(id) {
  const plan = await loadPlanOrThrow(id);
  const { withFreshViewUrl } = require('../../services/fileManagement');
  if (plan.day_end && Array.isArray(plan.day_end.attachments)) {
    plan.day_end.attachments = await Promise.all(
      plan.day_end.attachments.map((att) => withFreshViewUrl(att))
    );
  }
  const [visits, works, expenses] = await Promise.all([loadVisits(id), loadWorks(id), loadExpenses(id)]);
  const totals = buildExpenseTotals(expenses);
  return { ...toPlain(plan), visits, works, expenses, ...totals };
}

async function renumberVisits(planId) {
  if (parseStandaloneId(planId) || !mongoose.Types.ObjectId.isValid(planId)) return;
  const { WorkPlanVisit } = getModels();
  const visits = await WorkPlanVisit.find({ work_plan: planId, deletedAt: null })
    .sort({ sequence: 1 })
    .lean();
  for (let i = 0; i < visits.length; i += 1) {
    await WorkPlanVisit.updateOne(
      { _id: visits[i]._id },
      { $set: { sequence: (i + 1) * 1000 } }
    );
  }
  for (let i = 0; i < visits.length; i += 1) {
    await WorkPlanVisit.updateOne({ _id: visits[i]._id }, { $set: { sequence: i + 1 } });
  }
}

async function maybeCompletePlan(planId, user) {
  // Plan completion is manual via Complete Work Plan button
  return;
}

async function maybeCompleteWorkPlan(planId, user) {
  // Plan completion is manual via Complete Work Plan button
  return;
}

async function completePlan(id, user, dayEndData = null) {
  const { WorkPlan } = getModels();
  const plan = await WorkPlan.findOne({ _id: id, deletedAt: null });
  if (!plan) throw new ApiError(404, 'Work plan not found');
  await assertCanView(plan, user);
  if (!isOwner(plan, user)) {
    if (!isWpElevated(user) && !isAdminDept(user)) {
      throw new ApiError(403, 'Only the plan owner or authorized manager can complete this work plan');
    }
    if (!(await canAccessSalesUser(user, plan.sales_user))) {
      throw new ApiError(403, 'You do not have permission to complete this work plan');
    }
  }
  if (!['planned', 'approved', 'submitted', 'completed'].includes(plan.status)) {
    throw new ApiError(400, `Only active planned work plans can be completed (current status: "${plan.status}")`);
  }

  plan.status = 'completed';
  plan.updated_by = userId(user);

  const userSettings = await portalSettingsService.getEffectiveSettingsForUser(
    plan.sales_user || userId(user)
  );
  let isLateDayEnd = false;
  if (userSettings?.dayEndCutoffTime) {
    const [cutoffH, cutoffM] = String(userSettings.dayEndCutoffTime).split(':').map(Number);
    if (!isNaN(cutoffH)) {
      const nowIST = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
      const planIST = new Date(new Date(plan.plan_date).getTime() + 5.5 * 60 * 60 * 1000);
      const nowDayKey = nowIST.toISOString().slice(0, 10);
      const planDayKey = planIST.toISOString().slice(0, 10);
      if (nowDayKey > planDayKey) {
        isLateDayEnd = true;
      } else if (nowDayKey === planDayKey) {
        const nowMinutes = nowIST.getUTCHours() * 60 + nowIST.getUTCMinutes();
        const cutoffMinutes = cutoffH * 60 + (cutoffM || 0);
        if (nowMinutes > cutoffMinutes) {
          isLateDayEnd = true;
        }
      }
    }
  }

  if (dayEndData && typeof dayEndData === 'object') {
    const rawAtts = dayEndData.attachment_ids || dayEndData.attachmentIds || dayEndData.attachments;
    const validAttachmentIds = Array.isArray(rawAtts)
      ? rawAtts
        .map((aid) => (typeof aid === 'object' && aid ? aid._id || aid.id : aid))
        .filter((aid) => aid && mongoose.Types.ObjectId.isValid(aid))
      : [];

    plan.day_end = {
      completed_at: new Date(),
      is_late_day_end: isLateDayEnd,
      from_email: dayEndData.from_email || user.email,
      from_name: dayEndData.from_name || user.name || '',
      to_email: dayEndData.to_email || '',
      cc_emails: Array.isArray(dayEndData.cc_emails)
        ? dayEndData.cc_emails.map((e) => String(e).trim()).filter(Boolean)
        : Array.isArray(dayEndData.ccEmails)
          ? dayEndData.ccEmails.map((e) => String(e).trim()).filter(Boolean)
          : [],
      subject: dayEndData.subject || `Day End Report — ${user.name || user.email}`,
      body_html: dayEndData.body_html || '',
      attachments: validAttachmentIds,
    };
  }

  await plan.save();
  await logActivity(user, id, 'status_changed', 'Work plan marked completed via Day End');

  // Trigger completion auto notification (in-app + emails to stakeholders)
  notifyDayEndCompleted({ planId: id, actorUser: user, dayEndData }).catch((err) =>
    console.error('[workPlanner.service] Day End auto-notification error:', err?.message || err)
  );

  return get(id, user);
}

async function getDayEndDraft(id, user) {
  const plan = await loadPlanOrThrow(id);
  await assertCanView(plan, user);

  const [visits, works, expenses] = await Promise.all([
    loadVisits(id),
    loadWorks(id),
    loadExpenses(id),
  ]);

  const planType = plan.plan_type || 'Visits';
  const targetUserId = plan.sales_user?._id || plan.sales_user || user._id;
  const planLean = typeof plan.toObject === 'function' ? plan.toObject() : plan;

  const {
    directManager,
    uplineManagers,
    primaryRecipientEmail,
    ccList: reportingCcList,
  } = await resolveReportingStakeholderEmails(targetUserId, planLean);

  const managers = await getWorkPlannerManagers();
  const reportingChain = [directManager, ...(uplineManagers || [])].filter(Boolean);
  const reportingIds = new Set(reportingChain.map((m) => String(m._id)));
  const managerList = [
    ...reportingChain.map((m) => ({
      _id: String(m._id),
      name: m.name || m.email.split('@')[0],
      email: m.email,
      department: m.department || '',
      isReportingManager: true,
    })),
    ...managers
      .filter((m) => m.email && !reportingIds.has(String(m._id)))
      .map((m) => ({
        _id: String(m._id),
        name: m.name || m.email.split('@')[0],
        email: m.email,
        department: m.department || '',
        isReportingManager: false,
      })),
  ];

  let userSettings = null;
  try {
    userSettings = await getUserSettings(targetUserId, user);
  } catch (e) {
    // fallback if user settings not found
  }

  const pts = userSettings?.planTypeSettings?.[planType];
  const ptsManagerEmail = pts?.assignedManagerEmail;
  const globalManagerEmail = userSettings?.assignedManagerEmail;

  let firstManagerEmail =
    primaryRecipientEmail ||
    ptsManagerEmail ||
    globalManagerEmail ||
    (plan.discussed_manager_id && plan.discussed_manager_id.email ? plan.discussed_manager_id.email : '') ||
    (managerList.length > 0 ? managerList[0].email : '');

  const ptsCc = pts?.ccEmails || [];
  const globalCc = userSettings?.ccEmails || [];
  const configuredCc = ptsCc.length > 0 ? ptsCc : globalCc;

  const ccEmails = [...new Set([...configuredCc, ...(reportingCcList || [])])].filter(
    (email) => email && email.toLowerCase() !== String(firstManagerEmail || '').toLowerCase()
  );

  const salesUserObj = typeof plan.sales_user === 'object' && plan.sales_user ? plan.sales_user : null;
  const executiveName = salesUserObj?.name || user.name || user.email?.split('@')[0] || 'Executive';
  const executiveEmail = salesUserObj?.email || user.email || '';
  const submitterName = user.name || user.email?.split('@')[0] || executiveName;
  const submitterEmail = user.email || executiveEmail;
  const fromAddress = `${submitterName} <${submitterEmail}>`;

  const planDateStr = plan.plan_date
    ? new Date(plan.plan_date).toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })
    : new Date().toLocaleDateString('en-GB');

  const subject = `Day End Report — ${executiveName} (${planDateStr})`;
  const expensesTotal = expenses.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);

  const visitsTableHtml = renderVisitsTable(visits);
  const tasksTableHtml = renderTasksTable(works);

  const defaultHtmlBody = `
<div style="font-family: Arial, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #1e293b;">
  <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; margin-bottom: 20px;">
    <h2 style="margin: 0 0 12px 0; color: #0f172a; font-size: 18px;">Day End Report — Summary</h2>
    <p style="margin: 4px 0; font-size: 14px;"><strong>Executive:</strong> ${executiveName} (${executiveEmail})</p>
    ${submitterEmail && executiveEmail && submitterEmail.toLowerCase() !== executiveEmail.toLowerCase() ? `<p style="margin: 4px 0; font-size: 14px;"><strong>Submitted By:</strong> ${submitterName} (${submitterEmail})</p>` : ''}
    <p style="margin: 4px 0; font-size: 14px;"><strong>Plan Date:</strong> ${planDateStr}</p>
    <p style="margin: 4px 0; font-size: 14px;"><strong>Plan Type:</strong> ${plan.plan_type || 'Visits'} | <strong>Location:</strong> ${plan.location || 'N/A'}</p>
    <p style="margin: 4px 0; font-size: 14px;"><strong>Total Expenses Logged:</strong> ₹${expensesTotal.toLocaleString('en-IN')}</p>
  </div>

  <h3 style="color: #0f172a; font-size: 16px; border-bottom: 2px solid #0284c7; padding-bottom: 6px; margin-top: 24px;">Field Visits (${visits.length})</h3>
  ${visitsTableHtml}

  <h3 style="color: #0f172a; font-size: 16px; border-bottom: 2px solid #059669; padding-bottom: 6px; margin-top: 24px;">Tasks / Work Items (${works.length})</h3>
  ${tasksTableHtml}

  <h3 style="color: #0f172a; font-size: 16px; border-bottom: 2px solid #475569; padding-bottom: 6px; margin-top: 24px;">Key Highlights & Day End Remarks</h3>
  <p style="font-size: 14px; color: #334155; padding: 12px; background: #f1f5f9; border-radius: 6px;">
    ${plan.remarks ? plan.remarks : 'Please add any specific highlights, order wins, follow-ups, or escalations here...'}
  </p>
</div>
  `.trim();

  return {
    plan_id: String(plan._id),
    plan_date: plan.plan_date,
    from: fromAddress,
    from_name: submitterName,
    from_email: submitterEmail,
    to: firstManagerEmail,
    cc: ccEmails,
    subject,
    body_html: defaultHtmlBody,
    managers: managerList,
    attachments: plan.day_end?.attachments || [],
  };
}

async function list(query = {}, user) {
  const { WorkPlan, WorkPlanVisit, WorkPlanWork, WorkPlanExpense } = getModels();
  const filter = { deletedAt: null };

  await applySalesUserFilter(filter, user, query);

  if (query.status) filter.status = query.status;
  if (query.plan_type && query.plan_type !== 'all') {
    if (query.plan_type === 'Visits') {
      filter.$or = [
        { plan_type: 'Visits' },
        { plan_type: { $exists: false } },
        { plan_type: null },
        { plan_type: '' },
      ];
    } else {
      filter.plan_type = query.plan_type;
    }
  }

  if (query.date) {
    filter.plan_date = {
      $gte: startOfDay(query.date),
      $lte: endOfDay(query.date),
    };
  } else if (query.from || query.to) {
    filter.plan_date = {};
    if (query.from) filter.plan_date.$gte = startOfDay(query.from);
    if (query.to) filter.plan_date.$lte = endOfDay(query.to);
  }

  if (query.party) {
    const planIds = await WorkPlanVisit.distinct('work_plan', {
      party: query.party,
      deletedAt: null,
    });
    filter._id = { $in: planIds };
  }

  const limit = Math.min(parseInt(query.limit, 10) || 50, 1000);
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const skip = (page - 1) * limit;

  const [total, rows] = await Promise.all([
    WorkPlan.countDocuments(filter),
    WorkPlan.find(filter)
      .populate('sales_user', 'name email department')
      .populate('approved_by', 'name email')
      .populate('discussed_manager_id', 'name email department')
      .sort({ plan_date: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
  ]);

  const planIds = rows.map((r) => r._id);
  const [visitCounts, workCounts, expenseCounts] = await Promise.all([
    WorkPlanVisit.aggregate([
      { $match: { work_plan: { $in: planIds }, deletedAt: null } },
      { $group: { _id: '$work_plan', count: { $sum: 1 } } },
    ]),
    WorkPlanWork.aggregate([
      { $match: { work_plan: { $in: planIds }, deletedAt: null } },
      { $group: { _id: '$work_plan', count: { $sum: 1 } } },
    ]),
    WorkPlanExpense
      ? WorkPlanExpense.aggregate([
          { $match: { work_plan: { $in: planIds }, deletedAt: null } },
          { $group: { _id: '$work_plan', count: { $sum: 1 } } },
        ])
      : [],
  ]);
  const countMap = new Map(visitCounts.map((c) => [String(c._id), c.count]));
  const workCountMap = new Map(workCounts.map((c) => [String(c._id), c.count]));
  const expenseCountMap = new Map(expenseCounts.map((c) => [String(c._id), c.count]));

  const includeVisits =
    query.include_visits === '1' ||
    query.include_visits === 1 ||
    query.include_visits === true ||
    query.include_visits === 'true';
  const includeWorks =
    query.include_works === '1' ||
    query.include_works === 1 ||
    query.include_works === true ||
    query.include_works === 'true';
  const includeExpenses =
    query.include_expenses === '1' ||
    query.include_expenses === 1 ||
    query.include_expenses === true ||
    query.include_expenses === 'true';

  const visitsByPlan = new Map();
  if (includeVisits && planIds.length) {
    const allVisits = await WorkPlanVisit.find({
      work_plan: { $in: planIds },
      deletedAt: null,
    })
      .populate(
        'party',
        'party_name mobile email contact_person contacts billing_address shipping_address',
      )
      .sort({ sequence: 1 })
      .lean();
    for (const visit of allVisits) {
      const key = String(visit.work_plan);
      if (!visitsByPlan.has(key)) visitsByPlan.set(key, []);
      visitsByPlan.get(key).push(toPlain(visit));
    }
  }

  const worksByPlan = new Map();
  if (includeWorks && planIds.length) {
    const allWorks = await WorkPlanWork.find({
      work_plan: { $in: planIds },
      deletedAt: null,
    })
      .sort({ sequence: 1 })
      .lean();
    for (const work of allWorks) {
      const key = String(work.work_plan);
      if (!worksByPlan.has(key)) worksByPlan.set(key, []);
      worksByPlan.get(key).push(toPlain(work));
    }
  }

  const expensesByPlan = new Map();
  if (includeExpenses && WorkPlanExpense && planIds.length) {
    const allExpenses = await WorkPlanExpense.find({
      work_plan: { $in: planIds },
      deletedAt: null,
    })
      .sort({ expense_date: 1, createdAt: 1 })
      .lean();
    for (const expense of allExpenses) {
      const key = String(expense.work_plan);
      if (!expensesByPlan.has(key)) expensesByPlan.set(key, []);
      expensesByPlan.get(key).push(toPlain(expense));
    }
  }

  let standaloneRows = [];
  if (includeVisits || includeWorks || query.include_standalone) {
    const standaloneFilter = { work_plan: null, deletedAt: null };
    await applySalesUserFilter(standaloneFilter, user, query);

    if (query.date) {
      standaloneFilter.plan_date = {
        $gte: startOfDay(query.date),
        $lte: endOfDay(query.date),
      };
    } else if (query.from || query.to) {
      standaloneFilter.plan_date = {};
      if (query.from) standaloneFilter.plan_date.$gte = startOfDay(query.from);
      if (query.to) standaloneFilter.plan_date.$lte = endOfDay(query.to);
    }

    let standaloneVisits = [];
    let standaloneWorks = [];
    if (includeVisits || query.include_standalone) {
      standaloneVisits = await WorkPlanVisit.find(standaloneFilter)
        .populate('sales_user', 'name email department')
        .populate(
          'party',
          'party_name mobile email contact_person contacts billing_address shipping_address',
        )
        .sort({ sequence: 1 })
        .lean();
    }
    if (includeWorks || query.include_standalone) {
      standaloneWorks = await WorkPlanWork.find(standaloneFilter)
        .populate('sales_user', 'name email department')
        .sort({ sequence: 1 })
        .lean();
    }

    const standaloneGroups = new Map();
    for (const v of standaloneVisits) {
      const sUserId = String(v.sales_user?._id || v.sales_user || '');
      const dateStr = v.plan_date ? new Date(v.plan_date).toISOString().slice(0, 10) : 'nodate';
      const groupKey = `${sUserId}_${dateStr}`;
      if (!standaloneGroups.has(groupKey)) {
        standaloneGroups.set(groupKey, {
          sales_user: v.sales_user,
          plan_date: v.plan_date,
          visits: [],
          works: [],
        });
      }
      standaloneGroups.get(groupKey).visits.push(toPlain(v));
    }
    for (const w of standaloneWorks) {
      const sUserId = String(w.sales_user?._id || w.sales_user || '');
      const dateStr = w.plan_date ? new Date(w.plan_date).toISOString().slice(0, 10) : 'nodate';
      const groupKey = `${sUserId}_${dateStr}`;
      if (!standaloneGroups.has(groupKey)) {
        standaloneGroups.set(groupKey, {
          sales_user: w.sales_user,
          plan_date: w.plan_date,
          visits: [],
          works: [],
        });
      }
      standaloneGroups.get(groupKey).works.push(toPlain(w));
    }

    for (const [, group] of standaloneGroups.entries()) {
      const dateStr = group.plan_date ? new Date(group.plan_date).toISOString().slice(0, 10) : 'nodate';
      const sUserId = String(group.sales_user?._id || group.sales_user || '');
      const virtualId = `standalone_${sUserId}_${dateStr}`;
      standaloneRows.push({
        _id: virtualId,
        id: virtualId,
        is_standalone: true,
        plan_date: group.plan_date,
        sales_user: group.sales_user,
        status: 'planned',
        plan_type: group.visits.length > 0 ? 'Visits' : 'Tasks',
        location: 'HQ / Territory',
        visit_count: group.visits.length,
        work_count: group.works.length,
        expense_count: 0,
        ...(includeVisits ? { visits: group.visits } : {}),
        ...(includeWorks ? { works: group.works } : {}),
        ...(includeExpenses ? { expenses: [] } : {}),
        createdAt: group.visits[0]?.createdAt || group.works[0]?.createdAt || new Date(),
        updatedAt: group.visits[0]?.updatedAt || group.works[0]?.updatedAt || new Date(),
      });
    }
  }

  const combinedData = [
    ...rows.map((r) => {
      const id = String(r._id);
      const visits = includeVisits ? visitsByPlan.get(id) || [] : undefined;
      const works = includeWorks ? worksByPlan.get(id) || [] : undefined;
      const expenses = includeExpenses ? expensesByPlan.get(id) || [] : undefined;
      return {
        ...toPlain(r),
        visit_count: countMap.get(id) || (visits ? visits.length : 0),
        work_count: workCountMap.get(id) || (works ? works.length : 0),
        expense_count: expenseCountMap.get(id) || (expenses ? expenses.length : 0),
        ...(includeVisits ? { visits } : {}),
        ...(includeWorks ? { works } : {}),
        ...(includeExpenses ? { expenses } : {}),
      };
    }),
    ...standaloneRows,
  ];

  return {
    total: total + standaloneRows.length,
    page,
    limit,
    pages: Math.ceil((total + standaloneRows.length) / limit) || 0,
    data: combinedData,
  };
}

async function get(id, user) {
  const plan = await loadPlanOrThrow(id);
  await assertCanView(plan, user);
  const { withFreshViewUrl } = require('../../services/fileManagement');
  if (plan.day_end && Array.isArray(plan.day_end.attachments)) {
    plan.day_end.attachments = await Promise.all(
      plan.day_end.attachments.map((att) => withFreshViewUrl(att))
    );
  }
  const [visits, works, expenses] = await Promise.all([loadVisits(id), loadWorks(id), loadExpenses(id)]);
  const totals = buildExpenseTotals(expenses);
  return { ...toPlain(plan), visits, works, expenses, ...totals };
}

async function create(body, user) {
  const { WorkPlan, WorkPlanVisit, WorkPlanWork } = getModels();
  await assertValidPlanDateForUser(body.plan_date, user);
  let salesUserId = userId(user);
  if (body.sales_user && String(body.sales_user) !== String(userId(user))) {
    if (!isWpElevated(user)) {
      throw new ApiError(403, 'Only managers or admins can create plans for other users');
    }
    if (!(await canAccessSalesUser(user, body.sales_user))) {
      throw new ApiError(403, 'You can only create plans for yourself or your team members');
    }
    salesUserId = body.sales_user;
  }
  await assertPlanningRestrictions(salesUserId, body.plan_date, user);
  const planDate = startOfDay(body.plan_date);

  try {
    const isLeave = (body.plan_type?.trim() || 'Visits') === 'Leave';
    const doc = await WorkPlan.create({
      plan_date: planDate,
      sales_user: salesUserId,
      status: isLeave ? 'completed' : 'planned',
      remarks: body.remarks?.trim() || undefined,
      location: body.location?.trim() || undefined,
      country_id: (body.country_id && mongoose.Types.ObjectId.isValid(body.country_id)) ? body.country_id : undefined,
      state_id: (body.state_id && mongoose.Types.ObjectId.isValid(body.state_id)) ? body.state_id : undefined,
      district_id: (body.district_id && mongoose.Types.ObjectId.isValid(body.district_id))
        ? body.district_id
        : (Array.isArray(body.district_ids) && body.district_ids[0] && mongoose.Types.ObjectId.isValid(body.district_ids[0]))
          ? body.district_ids[0]
          : undefined,
      district_ids: Array.isArray(body.district_ids) ? body.district_ids.filter((id) => mongoose.Types.ObjectId.isValid(id)) : undefined,
      city_id: (body.city_id && mongoose.Types.ObjectId.isValid(body.city_id))
        ? body.city_id
        : (Array.isArray(body.city_ids) && body.city_ids[0] && mongoose.Types.ObjectId.isValid(body.city_ids[0]))
          ? body.city_ids[0]
          : undefined,
      city_ids: Array.isArray(body.city_ids) ? body.city_ids.filter((id) => mongoose.Types.ObjectId.isValid(id)) : undefined,
      country: body.country?.trim() || undefined,
      state: body.state?.trim() || undefined,
      district: body.district?.trim() || (Array.isArray(body.districts) && body.districts.length > 0 ? body.districts.join(', ') : undefined),
      districts: Array.isArray(body.districts) ? body.districts.map((s) => String(s).trim()).filter(Boolean) : undefined,
      city: body.city?.trim() || (Array.isArray(body.cities) && body.cities.length > 0 ? body.cities.join(', ') : undefined),
      cities: Array.isArray(body.cities) ? body.cities.map((s) => String(s).trim()).filter(Boolean) : undefined,
      plan_type: body.plan_type?.trim() || 'Visits',
      is_discussed_with_manager: Boolean(body.is_discussed_with_manager),
      discussed_manager_id: body.discussed_manager_id || undefined,
      discussed_manager_name: body.discussed_manager_name?.trim() || undefined,
      discussion_method: body.discussion_method?.trim() || undefined,
      created_by: userId(user),
      updated_by: userId(user),
    });

    // Automatically link any pre-existing standalone visits and works for this date to the new plan (only if not Leave)
    if (doc.plan_type !== 'Leave') {
      await WorkPlanVisit.updateMany(
        { sales_user: salesUserId, plan_date: { $gte: planDate, $lte: endOfDay(body.plan_date) }, work_plan: null, deletedAt: null },
        { $set: { work_plan: doc._id } }
      );
      await WorkPlanWork.updateMany(
        { sales_user: salesUserId, plan_date: { $gte: planDate, $lte: endOfDay(body.plan_date) }, work_plan: null, deletedAt: null },
        { $set: { work_plan: doc._id } }
      );
      await renumberVisits(doc._id);
      await renumberWorks(doc._id);
    }

    await logActivity(user, doc._id, 'created', `Work plan created for ${planDate.toISOString().slice(0, 10)}`);

    // Clean up any cloud running draft for this user & plan date
    const { WorkPlanDraft } = getModels();
    if (WorkPlanDraft) {
      await WorkPlanDraft.deleteMany({
        sales_user: salesUserId,
        plan_date: { $gte: planDate, $lte: endOfDay(body.plan_date) },
      }).catch(() => { });
    }

    // Plan mail is sent only from submit(), after visits and tasks have been saved.

    return get(doc._id, user);
  } catch (err) {
    if (err && err.code === 11000) {
      throw new ApiError(409, 'A work plan already exists for this sales user on the selected date');
    }
    throw err;
  }
}

async function update(id, body, user) {
  const { WorkPlan, WorkPlanVisit } = getModels();
  const plan = await WorkPlan.findOne({ _id: id, deletedAt: null });
  if (!plan) throw new ApiError(404, 'Work plan not found');

  await assertCanEditStructure(plan, user);
  if (!isAdminDept(user) && !isWpElevated(user)) {
    const hasCheckedOut = await WorkPlanVisit.exists({
      work_plan: id,
      deletedAt: null,
      status: { $in: ['checked_out', 'completed'] },
    });
    if (hasCheckedOut) {
      throw new ApiError(400, 'Work plan cannot be edited after visit check-out');
    }
  }

  if (body.plan_date !== undefined) {
    await assertValidPlanDateForUser(body.plan_date, user);
    plan.plan_date = startOfDay(body.plan_date);
  }
  if (body.remarks !== undefined) {
    plan.remarks = typeof body.remarks === 'string' ? body.remarks.trim() : body.remarks;
  }
  if (body.location !== undefined) {
    plan.location =
      typeof body.location === 'string' ? body.location.trim() : body.location;
  }
  if (body.country_id !== undefined) {
    plan.country_id = (body.country_id && mongoose.Types.ObjectId.isValid(body.country_id)) ? body.country_id : null;
  }
  if (body.state_id !== undefined) {
    plan.state_id = (body.state_id && mongoose.Types.ObjectId.isValid(body.state_id)) ? body.state_id : null;
  }
  if (body.district_id !== undefined || body.district_ids !== undefined) {
    if (body.district_id !== undefined) {
      plan.district_id = (body.district_id && mongoose.Types.ObjectId.isValid(body.district_id)) ? body.district_id : null;
    } else if (Array.isArray(body.district_ids) && body.district_ids.length > 0 && mongoose.Types.ObjectId.isValid(body.district_ids[0])) {
      plan.district_id = body.district_ids[0];
    }
    if (Array.isArray(body.district_ids)) {
      plan.district_ids = body.district_ids.filter((id) => mongoose.Types.ObjectId.isValid(id));
    }
  }
  if (body.city_id !== undefined || body.city_ids !== undefined) {
    if (body.city_id !== undefined) {
      plan.city_id = (body.city_id && mongoose.Types.ObjectId.isValid(body.city_id)) ? body.city_id : null;
    } else if (Array.isArray(body.city_ids) && body.city_ids.length > 0 && mongoose.Types.ObjectId.isValid(body.city_ids[0])) {
      plan.city_id = body.city_ids[0];
    }
    if (Array.isArray(body.city_ids)) {
      plan.city_ids = body.city_ids.filter((id) => mongoose.Types.ObjectId.isValid(id));
    }
  }
  if (body.country !== undefined) {
    plan.country = typeof body.country === 'string' ? body.country.trim() : body.country;
  }
  if (body.state !== undefined) {
    plan.state = typeof body.state === 'string' ? body.state.trim() : body.state;
  }
  if (body.district !== undefined || body.districts !== undefined) {
    if (body.district !== undefined) {
      plan.district = typeof body.district === 'string' ? body.district.trim() : body.district;
    } else if (Array.isArray(body.districts) && body.districts.length > 0) {
      plan.district = body.districts.join(', ');
    }
    if (Array.isArray(body.districts)) {
      plan.districts = body.districts.map((s) => String(s).trim()).filter(Boolean);
    }
  }
  if (body.city !== undefined || body.cities !== undefined) {
    if (body.city !== undefined) {
      plan.city = typeof body.city === 'string' ? body.city.trim() : body.city;
    } else if (Array.isArray(body.cities) && body.cities.length > 0) {
      plan.city = body.cities.join(', ');
    }
    if (Array.isArray(body.cities)) {
      plan.cities = body.cities.map((s) => String(s).trim()).filter(Boolean);
    }
  }
  if (body.plan_type !== undefined) {
    plan.plan_type =
      typeof body.plan_type === 'string' ? body.plan_type.trim() : body.plan_type;
    if (plan.plan_type === 'Leave') {
      plan.status = 'completed';
      const { WorkPlanVisit, WorkPlanWork } = getModels();
      const now = new Date();
      await WorkPlanVisit.updateMany({ work_plan: plan._id, deletedAt: null }, { $set: { deletedAt: now } });
      await WorkPlanWork.updateMany({ work_plan: plan._id, deletedAt: null }, { $set: { deletedAt: now } });
    }
  }
  if (body.is_discussed_with_manager !== undefined) {
    plan.is_discussed_with_manager = Boolean(body.is_discussed_with_manager);
  }
  if (body.discussed_manager_id !== undefined) {
    plan.discussed_manager_id = body.discussed_manager_id || undefined;
  }
  if (body.discussed_manager_name !== undefined) {
    plan.discussed_manager_name =
      typeof body.discussed_manager_name === 'string'
        ? body.discussed_manager_name.trim()
        : body.discussed_manager_name;
  }
  if (body.discussion_method !== undefined) {
    plan.discussion_method =
      typeof body.discussion_method === 'string'
        ? body.discussion_method.trim()
        : body.discussion_method;
  }
  if (body.status !== undefined && isWpElevated(user)) {
    plan.status = body.status;
  }

  const appliedRemark = applyAuthorityRemarks(plan, body, user);

  // Rejected plans return to draft when edited
  if (plan.status === 'rejected' && body.status === undefined) {
    plan.status = 'draft';
    plan.rejection_reason = undefined;
    plan.approved_by = undefined;
    plan.approved_at = undefined;
    plan.submitted_at = undefined;
  }

  plan.updated_by = userId(user);

  try {
    await plan.save();
  } catch (err) {
    if (err && err.code === 11000) {
      throw new ApiError(409, 'A work plan already exists for this sales user on the selected date');
    }
    throw err;
  }

  if (appliedRemark) {
    notifyAuthorityRemarkAdded({ planId: plan._id, remarkText: appliedRemark, actorUser: user }).catch((err) => {
      console.error('[WorkPlanner] Error notifying authority remark added:', err);
    });
  }

  await logActivity(user, plan._id, 'updated', 'Work plan updated');
  return get(plan._id, user);
}

async function remove(id, user) {
  if (parseStandaloneId(id) || !mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(404, 'Work plan not found');
  }
  const { WorkPlan, WorkPlanVisit, WorkPlanWork, WorkPlanExpense } = getModels();
  const plan = await WorkPlan.findOne({ _id: id, deletedAt: null });
  if (!plan) throw new ApiError(404, 'Work plan not found');

  if (!isOwner(plan, user)) {
    if (!isAdminDept(user) && !isWpElevated(user)) {
      throw new ApiError(403, 'Only the plan owner or authorized manager can delete this work plan');
    }
    if (!(await canAccessSalesUser(user, plan.sales_user))) {
      throw new ApiError(403, 'You do not have permission to delete this work plan');
    }
  }
  if (plan.status === 'completed' && plan.plan_type !== 'Leave' && !isAdminDept(user) && !isWpElevated(user)) {
    throw new ApiError(400, 'Completed work plans cannot be deleted');
  }
  if (!isAdminDept(user) && !isWpElevated(user)) {
    const hasCheckedOut = await WorkPlanVisit.exists({
      work_plan: id,
      deletedAt: null,
      status: { $in: ['checked_out', 'completed'] },
    });
    if (hasCheckedOut) {
      throw new ApiError(400, 'Work plan cannot be deleted after visit check-out');
    }
  }

  const now = new Date();
  plan.deletedAt = now;
  plan.updated_by = userId(user);
  await plan.save();
  await WorkPlanVisit.updateMany({ work_plan: id, deletedAt: null }, { $set: { deletedAt: now } });
  await WorkPlanWork.updateMany({ work_plan: id, deletedAt: null }, { $set: { deletedAt: now } });
  await WorkPlanExpense.updateMany({ work_plan: id, deletedAt: null }, { $set: { deletedAt: now } });

  // Restore all notes linked to this deleted work plan back to active scratchpad notes
  try {
    const { UserNote } = getModels();
    if (UserNote) {
      await UserNote.updateMany(
        { work_plan: id, is_converted_to_work_plan: true },
        {
          $set: {
            is_converted_to_work_plan: false,
            work_plan: null,
            work_plan_item_id: null,
            work_plan_date: null,
            converted_at: null,
          },
        }
      );
    }
  } catch (err) {
    logger.warn(`[workPlanner.service] Failed to restore notes for removed work plan ${id}:`, err);
  }

  await logActivity(user, plan._id, 'deleted', 'Work plan deleted');
  return toPlain(plan.toObject());
}

async function submit(id, user, body = {}) {
  if (parseStandaloneId(id) || !mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, 'Cannot submit a virtual work plan directly; please save it as a work plan first');
  }
  const { WorkPlan, WorkPlanVisit, WorkPlanWork } = getModels();
  const plan = await WorkPlan.findOne({ _id: id, deletedAt: null });
  if (!plan) throw new ApiError(404, 'Work plan not found');
  if (!isOwner(plan, user)) {
    if (!isWpElevated(user) && !isAdminDept(user)) {
      throw new ApiError(403, 'Only the plan owner or authorized manager can submit this work plan');
    }
    if (!(await canAccessSalesUser(user, plan.sales_user))) {
      throw new ApiError(403, 'You do not have permission to submit this work plan');
    }
  }
  if (!EDITABLE_PLAN_STATUSES.includes(plan.status) && !(plan.plan_type === 'Leave' && (plan.status === 'completed' || plan.status === 'planned'))) {
    throw new ApiError(400, `Cannot submit a work plan in status "${plan.status}"`);
  }

  await assertPlanningRestrictions(plan.sales_user, plan.plan_date, user);

  // 1.a Check morning plan cutoff time
  const portalSettings = await portalSettingsService.getEffectiveSettingsForUser(plan.sales_user || userId(user));
  if (portalSettings.planSubmissionCutoffTime) {
    const [cutoffH, cutoffM] = portalSettings.planSubmissionCutoffTime.split(':').map(Number);
    if (!isNaN(cutoffH)) {
      const nowIST = new Date(Date.now() + 5.5 * 60 * 60 * 1000);
      const planIST = new Date(new Date(plan.plan_date).getTime() + 5.5 * 60 * 60 * 1000);
      if (
        nowIST.getUTCFullYear() === planIST.getUTCFullYear() &&
        nowIST.getUTCMonth() === planIST.getUTCMonth() &&
        nowIST.getUTCDate() === planIST.getUTCDate()
      ) {
        const nowMinutes = nowIST.getUTCHours() * 60 + nowIST.getUTCMinutes();
        const cutoffMinutes = cutoffH * 60 + (cutoffM || 0);
        if (nowMinutes > cutoffMinutes) {
          plan.is_late_submission = true;
        }
      }
    }
  }

  const planType = plan.plan_type || 'Visits';
  if (planType === 'Visits') {
    const visitCount = await WorkPlanVisit.countDocuments({ work_plan: id, deletedAt: null });
    if (visitCount < 1) {
      throw new ApiError(400, 'Work plan cannot be submitted without at least one visit');
    }
  } else if (planType === 'Work From Home' || planType === 'Work From Office') {
    const workCount = await WorkPlanWork.countDocuments({ work_plan: id, deletedAt: null });
    if (workCount < 1) {
      throw new ApiError(400, 'Work plan cannot be submitted without at least one work task');
    }
  } else if (planType === 'Tasks & Visits') {
    const visitCount = await WorkPlanVisit.countDocuments({ work_plan: id, deletedAt: null });
    const workCount = await WorkPlanWork.countDocuments({ work_plan: id, deletedAt: null });
    if (visitCount < 1 && workCount < 1) {
      throw new ApiError(400, 'Work plan cannot be submitted without at least one visit or work task');
    }
  }

  if (plan.plan_type === 'Leave') {
    const { WorkPlanVisit, WorkPlanWork } = getModels();
    const now = new Date();
    await WorkPlanVisit.updateMany({ work_plan: id, deletedAt: null }, { $set: { deletedAt: now } });
    await WorkPlanWork.updateMany({ work_plan: id, deletedAt: null }, { $set: { deletedAt: now } });
  }

  const rawAtts = body.attachment_ids || body.attachmentIds || body.attachments;
  const validAttachmentIds = Array.isArray(rawAtts)
    ? rawAtts
      .map((aid) => (typeof aid === 'object' && aid ? aid._id || aid.id : aid))
      .filter((aid) => aid && mongoose.Types.ObjectId.isValid(aid))
    : [];

  if (validAttachmentIds.length > 0) {
    plan.attachments = validAttachmentIds;
  }
  if (body.from_email || body.from_name || body.to_email) {
    plan.creation_mail = {
      from_email: body.from_email || user.email,
      from_name: body.from_name || user.name || '',
      to_email: body.to_email || '',
      cc_emails: Array.isArray(body.cc_emails)
        ? body.cc_emails.map((e) => String(e).trim()).filter(Boolean)
        : [],
      subject: body.subject || '',
      attachments: validAttachmentIds,
    };
  }

  plan.status = plan.plan_type === 'Leave' ? 'completed' : 'planned';
  plan.submitted_at = new Date();
  plan.rejection_reason = undefined;
  plan.updated_by = userId(user);
  await plan.save();

  await logActivity(user, plan._id, 'submitted', plan.plan_type === 'Leave' ? 'Leave work plan submitted and completed' : 'Work plan saved as planned');

  // In-app notice only after visits and tasks are saved. Mail is sent only when the client includes a recipient.
  notifyWorkPlanCreated({ planId: plan._id, actorUser: user, creationMailData: body }).catch((err) => {
    logger.error(`[WorkPlanService] Failed to send creation notification for plan ${id}: ${err.message}`);
  });

  return get(plan._id, user);
}

async function approve(id, user) {
  if (parseStandaloneId(id) || !mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(404, 'Work plan not found');
  }
  if (!isWpElevated(user)) {
    throw new ApiError(403, 'Only manager or admin can approve work plans');
  }
  const { WorkPlan } = getModels();
  const plan = await WorkPlan.findOne({ _id: id, deletedAt: null });
  if (!plan) throw new ApiError(404, 'Work plan not found');
  await assertCanView(plan, user);
  if (plan.status !== 'submitted') {
    throw new ApiError(400, 'Only submitted work plans can be approved');
  }

  plan.status = 'approved';
  plan.approved_by = userId(user);
  plan.approved_at = new Date();
  plan.rejection_reason = undefined;
  plan.updated_by = userId(user);
  await plan.save();

  await logActivity(user, plan._id, 'approved', 'Work plan approved');
  notifyWorkPlanApproved({ planId: plan._id, actorUser: user }).catch((err) => {
    console.error('[WorkPlanner] Error notifying plan approved:', err);
  });

  return get(plan._id, user);
}

async function reject(id, body, user) {
  if (parseStandaloneId(id) || !mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(404, 'Work plan not found');
  }
  if (!isWpElevated(user)) {
    throw new ApiError(403, 'Only manager or admin can reject work plans');
  }
  const { WorkPlan } = getModels();
  const plan = await WorkPlan.findOne({ _id: id, deletedAt: null });
  if (!plan) throw new ApiError(404, 'Work plan not found');
  await assertCanView(plan, user);
  if (plan.status !== 'submitted') {
    throw new ApiError(400, 'Only submitted work plans can be rejected');
  }

  plan.status = 'rejected';
  plan.rejection_reason = body.rejection_reason.trim();
  plan.approved_by = undefined;
  plan.approved_at = undefined;
  plan.updated_by = userId(user);
  await plan.save();

  await logActivity(user, plan._id, 'rejected', `Work plan rejected: ${plan.rejection_reason}`);
  notifyWorkPlanRejected({ planId: plan._id, actorUser: user, reason: plan.rejection_reason }).catch((err) => {
    console.error('[WorkPlanner] Error notifying plan rejected:', err);
  });

  return get(plan._id, user);
}

async function addStandaloneVisit(body, user) {
  const { WorkPlan, WorkPlanVisit, Party } = getModels();

  let salesUserId = userId(user);
  if (body.sales_user || body.salesUserId) {
    const requestedUser = String(body.sales_user || body.salesUserId);
    if (requestedUser !== String(userId(user))) {
      if (!isWpElevated(user)) {
        throw new ApiError(403, 'Only managers or admins can plan visits for other users');
      }
      if (!(await canAccessSalesUser(user, requestedUser))) {
        throw new ApiError(403, 'You can only plan visits for yourself or your team members');
      }
      salesUserId = requestedUser;
    }
  }

  const rawDate = body.plan_date || body.planDate || new Date();
  const planDate = startOfDay(rawDate);
  const userRole = getUserRole(user);

  // Sync Party Master (check party master with name, contact, email, gst; create with party_type 'visits' if not exist, or update)
  const partySyncResult = await syncPartyMasterForVisit(body, user);
  const resolvedPartyId =
    partySyncResult?._id ||
    (body.party && mongoose.Types.ObjectId.isValid(body.party) ? body.party : undefined);

  const partyType = body.party_type || (resolvedPartyId ? 'existing' : 'new_party');
  let partyDoc = null;
  if (resolvedPartyId) {
    partyDoc = partySyncResult || (await Party.findOne({ _id: resolvedPartyId, deletedAt: null }).lean());
  }

  const partyName =
    body.party_name?.trim() ||
    partyDoc?.party_name ||
    undefined;

  // Check if a work plan already exists for this sales user on that date
  const existingPlan = await WorkPlan.findOne({
    sales_user: salesUserId,
    plan_date: { $gte: planDate, $lte: endOfDay(rawDate) },
    deletedAt: null,
  });

  if (existingPlan) {
    const maxSeq = await WorkPlanVisit.findOne({
      work_plan: existingPlan._id,
      deletedAt: null,
    })
      .sort({ sequence: -1 })
      .select('sequence')
      .lean();

    const sequence = body.sequence ? Number(body.sequence) : (maxSeq?.sequence || 0) + 1;

    const visit = await WorkPlanVisit.create({
      work_plan: existingPlan._id,
      sales_user: salesUserId,
      plan_date: planDate,
      sequence,
      party_type: partyType,
      party: resolvedPartyId,
      party_name: partyName,
      contact_person: body.contact_person?.trim() || undefined,
      contact_number: body.contact_number?.trim() || undefined,
      contact_email: body.contact_email?.trim()?.toLowerCase() || undefined,
      contacts: body.contacts,
      address: body.address?.trim() || undefined,
      country: body.country?.trim() || undefined,
      state: body.state?.trim() || undefined,
      district: body.district?.trim() || undefined,
      city: body.city?.trim() || undefined,
      country_id: (body.country_id && mongoose.Types.ObjectId.isValid(body.country_id)) ? body.country_id : undefined,
      state_id: (body.state_id && mongoose.Types.ObjectId.isValid(body.state_id)) ? body.state_id : undefined,
      district_id: (body.district_id && mongoose.Types.ObjectId.isValid(body.district_id)) ? body.district_id : undefined,
      city_id: (body.city_id && mongoose.Types.ObjectId.isValid(body.city_id)) ? body.city_id : undefined,
      gst_no: body.gst_no?.trim()?.toUpperCase() || undefined,
      planned_start_time: toValidDate(body.planned_start_time, planDate),
      planned_end_time: toValidDate(body.planned_end_time, planDate),
      purpose: body.purpose?.trim() || undefined,
      notes: body.notes?.trim() || undefined,
      status: body.status || 'created',
      pending_remarks: body.pending_remarks?.trim() || undefined,
      in_progress_remarks: body.in_progress_remarks?.trim() || undefined,
      created_by: userId(user),
      created_by_role: userRole,
      updated_by: userId(user),
      updated_by_role: userRole,
    });

    if (existingPlan.status === 'rejected') {
      existingPlan.status = 'draft';
      existingPlan.rejection_reason = undefined;
      existingPlan.submitted_at = undefined;
      existingPlan.updated_by = userId(user);
      await existingPlan.save();
    }

    await renumberVisits(existingPlan._id);
    await logActivity(user, existingPlan._id, 'created', `Visit added to work plan for ${planDate.toISOString().slice(0, 10)}`);

    return toPlain(visit);
  }

  const maxSeq = await WorkPlanVisit.findOne({
    sales_user: salesUserId,
    plan_date: { $gte: planDate, $lte: endOfDay(rawDate) },
    work_plan: null,
    deletedAt: null,
  })
    .sort({ sequence: -1 })
    .select('sequence')
    .lean();

  const sequence = body.sequence ? Number(body.sequence) : (maxSeq?.sequence || 0) + 1;

  const visit = await WorkPlanVisit.create({
    work_plan: null,
    sales_user: salesUserId,
    plan_date: planDate,
    sequence,
    party_type: partyType,
    party: resolvedPartyId,
    party_name: partyName,
    contact_person: body.contact_person?.trim() || undefined,
    contact_number: body.contact_number?.trim() || undefined,
    contact_email: body.contact_email?.trim()?.toLowerCase() || undefined,
    contacts: body.contacts,
    address: body.address?.trim() || undefined,
    country: body.country?.trim() || undefined,
    state: body.state?.trim() || undefined,
    district: body.district?.trim() || undefined,
    city: body.city?.trim() || undefined,
    country_id: (body.country_id && mongoose.Types.ObjectId.isValid(body.country_id)) ? body.country_id : undefined,
    state_id: (body.state_id && mongoose.Types.ObjectId.isValid(body.state_id)) ? body.state_id : undefined,
    district_id: (body.district_id && mongoose.Types.ObjectId.isValid(body.district_id)) ? body.district_id : undefined,
    city_id: (body.city_id && mongoose.Types.ObjectId.isValid(body.city_id)) ? body.city_id : undefined,
    gst_no: body.gst_no?.trim()?.toUpperCase() || undefined,
    planned_start_time: toValidDate(body.planned_start_time, planDate),
    planned_end_time: toValidDate(body.planned_end_time, planDate),
    purpose: body.purpose?.trim() || undefined,
    notes: body.notes?.trim() || undefined,
    status: body.status || 'created',
    pending_remarks: body.pending_remarks?.trim() || undefined,
    in_progress_remarks: body.in_progress_remarks?.trim() || undefined,
    created_by: userId(user),
    created_by_role: userRole,
    updated_by: userId(user),
    updated_by_role: userRole,
  });

  await logActivity(user, salesUserId, 'created', `Standalone visit created for ${planDate.toISOString().slice(0, 10)}`);

  return toPlain(visit);
}

async function updateStandaloneVisit(visitId, body, user) {
  const { WorkPlanVisit, Party } = getModels();
  const visit = await WorkPlanVisit.findOne({ _id: visitId, deletedAt: null });
  if (!visit) throw new ApiError(404, 'Visit not found');

  const admin = isAdminDept(user);
  if (!admin && visit.sales_user && String(visit.sales_user) !== String(userId(user))) {
    if (!(await canAccessSalesUser(user, visit.sales_user))) {
      throw new ApiError(403, 'You do not have permission to edit this visit');
    }
  }

  if (body.party_type !== undefined || body.party !== undefined) {
    const nextPartyType =
      body.party_type !== undefined
        ? String(body.party_type)
        : visit.party_type || (visit.party ? 'existing' : 'new_party');

    visit.party_type = nextPartyType;

    if (nextPartyType === 'existing') {
      const partyId = body.party !== undefined ? body.party : visit.party;
      if (partyId) {
        const partyDoc = await Party.findOne({ _id: partyId, deletedAt: null }).lean();
        if (partyDoc) {
          visit.party = partyId;
          if (body.party_name === undefined && !visit.party_name) {
            visit.party_name = partyDoc.party_name;
          }
        }
      }
    } else {
      visit.party = undefined;
    }
  }

  const baseDate = visit.plan_date || new Date();
  if (body.party_name !== undefined) visit.party_name = body.party_name?.trim() || undefined;
  if (body.contact_person !== undefined) visit.contact_person = body.contact_person?.trim() || undefined;
  if (body.contact_number !== undefined) visit.contact_number = body.contact_number?.trim() || undefined;
  if (body.contact_email !== undefined) {
    visit.contact_email = body.contact_email?.trim()?.toLowerCase() || undefined;
  }
  if (body.contacts !== undefined) visit.contacts = body.contacts;
  if (body.address !== undefined) visit.address = body.address?.trim() || undefined;
  if (body.country !== undefined) visit.country = body.country?.trim() || undefined;
  if (body.state !== undefined) visit.state = body.state?.trim() || undefined;
  if (body.district !== undefined) visit.district = body.district?.trim() || undefined;
  if (body.city !== undefined) visit.city = body.city?.trim() || undefined;
  if (body.country_id !== undefined) {
    visit.country_id = (body.country_id && mongoose.Types.ObjectId.isValid(body.country_id)) ? body.country_id : undefined;
  }
  if (body.state_id !== undefined) {
    visit.state_id = (body.state_id && mongoose.Types.ObjectId.isValid(body.state_id)) ? body.state_id : undefined;
  }
  if (body.district_id !== undefined) {
    visit.district_id = (body.district_id && mongoose.Types.ObjectId.isValid(body.district_id)) ? body.district_id : undefined;
  }
  if (body.city_id !== undefined) {
    visit.city_id = (body.city_id && mongoose.Types.ObjectId.isValid(body.city_id)) ? body.city_id : undefined;
  }
  if (body.gst_no !== undefined) visit.gst_no = body.gst_no?.trim()?.toUpperCase() || undefined;

  // If party details were provided, check/sync Party Master
  if (body.party || body.party_name || body.contact_person || body.contact_number || body.contact_email || body.gst_no || body.address || body.contacts || body.country || body.state || body.district || body.city || body.country_id || body.state_id || body.district_id || body.city_id) {
    const partySyncResult = await syncPartyMasterForVisit({
      ...visit.toObject(),
      ...body,
    }, user);
    if (partySyncResult?._id) {
      visit.party = partySyncResult._id;
    }
  }
  if (body.sequence !== undefined) visit.sequence = Number(body.sequence);
  if (body.planned_start_time !== undefined) {
    visit.planned_start_time = toValidDate(body.planned_start_time, baseDate);
  }
  if (body.planned_end_time !== undefined) {
    visit.planned_end_time = toValidDate(body.planned_end_time, baseDate);
  }
  if (body.purpose !== undefined) visit.purpose = body.purpose?.trim() || undefined;
  if (body.notes !== undefined) visit.notes = body.notes?.trim() || undefined;
  if (body.status !== undefined) visit.status = body.status;
  if (body.pending_remarks !== undefined) visit.pending_remarks = body.pending_remarks?.trim() || undefined;
  if (body.in_progress_remarks !== undefined) visit.in_progress_remarks = body.in_progress_remarks?.trim() || undefined;
  if (body.outcome !== undefined) visit.outcome = body.outcome?.trim() || undefined;
  if (body.meeting_with_doctor !== undefined) visit.meeting_with_doctor = Boolean(body.meeting_with_doctor);
  if (body.meeting_with_purchase !== undefined) visit.meeting_with_purchase = Boolean(body.meeting_with_purchase);
  if (body.meeting_with_finance !== undefined) visit.meeting_with_finance = Boolean(body.meeting_with_finance);
  if (body.meeting_with_engineer !== undefined) visit.meeting_with_engineer = Boolean(body.meeting_with_engineer);
  if (body.new_product_introduced !== undefined) visit.new_product_introduced = Boolean(body.new_product_introduced);
  if (body.order_received !== undefined) visit.order_received = Boolean(body.order_received);

  if (body.check_in_selfie_url !== undefined) visit.check_in_selfie_url = body.check_in_selfie_url;
  if (body.check_out_selfie_url !== undefined) visit.check_out_selfie_url = body.check_out_selfie_url;
  if (body.outcome_selfie_url !== undefined) visit.outcome_selfie_url = body.outcome_selfie_url;

  if (body.check_in_lat !== undefined) visit.check_in_lat = body.check_in_lat;
  if (body.check_in_lng !== undefined) visit.check_in_lng = body.check_in_lng;
  if (body.check_in_address !== undefined) visit.check_in_address = body.check_in_address;

  if (body.check_out_lat !== undefined) visit.check_out_lat = body.check_out_lat;
  if (body.check_out_lng !== undefined) visit.check_out_lng = body.check_out_lng;
  if (body.check_out_address !== undefined) visit.check_out_address = body.check_out_address;

  const rescheduleDateStr = body.rescheduled_date || body.rescheduledDate;
  if (rescheduleDateStr !== undefined) {
    visit.rescheduled_date = rescheduleDateStr ? toValidDate(rescheduleDateStr, rescheduleDateStr) : undefined;
  }

  const appliedRemark = applyAuthorityRemarks(visit, body, user);

  visit.updated_by = userId(user);
  visit.updated_by_role = getUserRole(user);

  await visit.save();

  if (appliedRemark) {
    notifyAuthorityRemarkAdded({ planId: visit.work_plan, visitId: visit._id, remarkText: appliedRemark, actorUser: user }).catch((err) => {
      console.error('[WorkPlanner] Error notifying authority remark added:', err);
    });
  }

  if (body.status === 'rescheduled' && rescheduleDateStr && body.auto_schedule !== false) {
    try {
      await addStandaloneVisit({
        sales_user: visit.sales_user,
        plan_date: rescheduleDateStr,
        party_type: visit.party_type,
        party: visit.party,
        party_name: visit.party_name,
        contact_person: visit.contact_person,
        contact_number: visit.contact_number,
        contact_email: visit.contact_email,
        contacts: visit.contacts,
        address: visit.address,
        country: visit.country,
        state: visit.state,
        district: visit.district,
        city: visit.city,
        country_id: visit.country_id,
        state_id: visit.state_id,
        district_id: visit.district_id,
        city_id: visit.city_id,
        gst_no: visit.gst_no,
        purpose: visit.purpose,
        notes: body.remarks || body.pending_remarks || visit.notes,
        manager_remarks: body.manager_remarks || visit.manager_remarks,
        status: 'created',
      }, user);
    } catch (err) {
      console.error('Failed to auto-schedule standalone visit to target date:', err);
    }
  }

  const { withFreshVisitSelfieUrls } = require('../../services/fileManagement');
  return withFreshVisitSelfieUrls(toPlain(visit));
}

async function removeStandaloneVisit(visitId, user) {
  const { WorkPlanVisit } = getModels();
  const visit = await WorkPlanVisit.findOne({ _id: visitId, deletedAt: null });
  if (!visit) throw new ApiError(404, 'Visit not found');

  const admin = isAdminDept(user);
  const elevated = isWpElevated(user);
  const isManagerCreated = ['Manager', 'Admin', 'Super Admin', 'manager', 'admin', 'super_admin'].includes(
    String(visit.created_by_role || '').trim()
  );
  if (!admin && !elevated && isManagerCreated) {
    throw new ApiError(403, 'Visits created by a Manager cannot be removed by an Executive');
  }

  if (!admin && !elevated && !['created', 'pending', 'rescheduled', 'skipped', 'cancelled'].includes(visit.status)) {
    throw new ApiError(400, `Cannot delete a visit in status "${visit.status}"`);
  }

  visit.deletedAt = new Date();
  await visit.save();
  return { success: true };
}

async function addVisit(planId, body, user) {
  if (String(planId).startsWith('standalone_') || planId === 'standalone') {
    const parsed = parseStandaloneId(planId);
    const salesUserId = parsed?.salesUserId || body.sales_user || userId(user);
    const planDate = parsed?.dateStr && parsed.dateStr !== 'nodate' ? parsed.dateStr : body.plan_date;
    return addStandaloneVisit({ ...body, sales_user: salesUserId, plan_date: planDate }, user);
  }

  const { WorkPlan, WorkPlanVisit, Party } = getModels();
  const plan = await WorkPlan.findOne({ _id: planId, deletedAt: null });
  if (!plan) throw new ApiError(404, 'Work plan not found');
  await assertCanEditVisits(plan, user);

  // Sync Party Master
  const partySyncResult = await syncPartyMasterForVisit(body, user);
  const resolvedPartyId =
    partySyncResult?._id ||
    (body.party && mongoose.Types.ObjectId.isValid(body.party) ? body.party : undefined);

  const partyType = body.party_type || (resolvedPartyId ? 'existing' : '');
  let partyDoc = null;
  if (resolvedPartyId) {
    partyDoc = partySyncResult || (await Party.findOne({ _id: resolvedPartyId, deletedAt: null }).lean());
  }

  const maxSeq = await WorkPlanVisit.findOne({ work_plan: planId, deletedAt: null })
    .sort({ sequence: -1 })
    .select('sequence')
    .lean();
  const sequence = body.sequence ? Number(body.sequence) : (maxSeq?.sequence || 0) + 1;

  const partyName =
    body.party_name?.trim() ||
    partyDoc?.party_name ||
    undefined;

  const userRole = getUserRole(user);

  const existingVisitId = body._id || body.visit_id || body.id;
  if (existingVisitId) {
    const existingVisit = await WorkPlanVisit.findOne({ _id: existingVisitId, deletedAt: null });
    if (existingVisit) {
      existingVisit.work_plan = planId;
      existingVisit.sales_user = plan.sales_user;
      existingVisit.plan_date = plan.plan_date;
      existingVisit.sequence = sequence;
      if (body.planned_start_time !== undefined) {
        existingVisit.planned_start_time = toValidDate(body.planned_start_time, plan.plan_date);
      }
      if (body.planned_end_time !== undefined) {
        existingVisit.planned_end_time = toValidDate(body.planned_end_time, plan.plan_date);
      }
      if (resolvedPartyId) {
        existingVisit.party = resolvedPartyId;
      }
      existingVisit.updated_by = userId(user);
      existingVisit.updated_by_role = userRole;
      await existingVisit.save();

      if (plan.status === 'rejected') {
        plan.status = 'draft';
        plan.rejection_reason = undefined;
        plan.submitted_at = undefined;
        plan.updated_by = userId(user);
        await plan.save();
      }

      await renumberVisits(planId);
      await logActivity(user, planId, 'updated', `Visit reassigned (sequence ${sequence})`);
      return getWithVisits(planId);
    }
  }

  const visit = await WorkPlanVisit.create({
    work_plan: planId,
    sales_user: plan.sales_user,
    plan_date: plan.plan_date,
    sequence,
    party_type: partyType,
    party: resolvedPartyId,
    party_name: partyName,
    contact_person: body.contact_person?.trim() || undefined,
    contact_number: body.contact_number?.trim() || undefined,
    contact_email: body.contact_email?.trim()?.toLowerCase() || undefined,
    contacts: body.contacts,
    address: body.address?.trim() || undefined,
    country: body.country?.trim() || undefined,
    state: body.state?.trim() || undefined,
    district: body.district?.trim() || undefined,
    city: body.city?.trim() || undefined,
    country_id: (body.country_id && mongoose.Types.ObjectId.isValid(body.country_id)) ? body.country_id : undefined,
    state_id: (body.state_id && mongoose.Types.ObjectId.isValid(body.state_id)) ? body.state_id : undefined,
    district_id: (body.district_id && mongoose.Types.ObjectId.isValid(body.district_id)) ? body.district_id : undefined,
    city_id: (body.city_id && mongoose.Types.ObjectId.isValid(body.city_id)) ? body.city_id : undefined,
    gst_no: body.gst_no?.trim()?.toUpperCase() || undefined,
    planned_start_time: toValidDate(body.planned_start_time, plan.plan_date),
    planned_end_time: toValidDate(body.planned_end_time, plan.plan_date),
    purpose: body.purpose?.trim() || undefined,
    notes: body.notes?.trim() || undefined,
    status: body.status || 'created',
    pending_remarks: body.pending_remarks?.trim() || undefined,
    in_progress_remarks: body.in_progress_remarks?.trim() || undefined,
    created_by: userId(user),
    created_by_role: userRole,
    updated_by: userId(user),
    updated_by_role: userRole,
  });

  if (plan.status === 'rejected') {
    plan.status = 'draft';
    plan.rejection_reason = undefined;
    plan.submitted_at = undefined;
    plan.updated_by = userId(user);
    await plan.save();
  }

  await renumberVisits(planId);
  await logActivity(user, planId, 'updated', `Visit added (sequence ${sequence})`);

  return getWithVisits(planId);
}

async function updateVisit(planId, visitId, body, user) {
  if (String(planId).startsWith('standalone_') || planId === 'standalone') {
    return updateStandaloneVisit(visitId, body, user);
  }

  const { WorkPlan, WorkPlanVisit, Party } = getModels();
  const plan = await WorkPlan.findOne({ _id: planId, deletedAt: null });
  if (!plan) throw new ApiError(404, 'Work plan not found');

  await assertCanEditVisits(plan, user);

  const visit = await WorkPlanVisit.findOne({ _id: visitId, work_plan: planId, deletedAt: null });
  if (!visit) throw new ApiError(404, 'Visit not found');

  const admin = isAdminDept(user);
  if (!admin && !isWpElevated(user) && ['checked_out', 'completed'].includes(visit.status)) {
    throw new ApiError(400, 'Checked-out or completed visits cannot be edited');
  }
  if (!admin && !isWpElevated(user) && !['created', 'pending', 'in_progress', 'rescheduled', 'checked_in', 'skipped', 'cancelled'].includes(visit.status)) {
    throw new ApiError(400, `Cannot edit a visit in status "${visit.status}"`);
  }

  if (body.party_type !== undefined || body.party !== undefined) {
    const nextPartyType =
      body.party_type !== undefined
        ? String(body.party_type)
        : visit.party_type || (visit.party ? 'existing' : 'new_party');

    visit.party_type = nextPartyType;

    if (nextPartyType === 'existing') {
      const partyId = body.party !== undefined ? body.party : visit.party;
      if (partyId) {
        const partyDoc = await Party.findOne({ _id: partyId, deletedAt: null }).lean();
        if (partyDoc) {
          visit.party = partyId;
          if (body.party_name === undefined && !visit.party_name) {
            visit.party_name = partyDoc.party_name;
          }
        }
      }
    } else {
      visit.party = undefined;
    }
  }

  if (body.party_name !== undefined) visit.party_name = body.party_name?.trim() || undefined;
  if (body.contact_person !== undefined) visit.contact_person = body.contact_person?.trim() || undefined;
  if (body.contact_number !== undefined) visit.contact_number = body.contact_number?.trim() || undefined;
  if (body.contact_email !== undefined) {
    visit.contact_email = body.contact_email?.trim()?.toLowerCase() || undefined;
  }
  if (body.contacts !== undefined) visit.contacts = body.contacts;
  if (body.address !== undefined) visit.address = body.address?.trim() || undefined;
  if (body.country !== undefined) visit.country = body.country?.trim() || undefined;
  if (body.state !== undefined) visit.state = body.state?.trim() || undefined;
  if (body.district !== undefined) visit.district = body.district?.trim() || undefined;
  if (body.city !== undefined) visit.city = body.city?.trim() || undefined;
  if (body.country_id !== undefined) {
    visit.country_id = (body.country_id && mongoose.Types.ObjectId.isValid(body.country_id)) ? body.country_id : undefined;
  }
  if (body.state_id !== undefined) {
    visit.state_id = (body.state_id && mongoose.Types.ObjectId.isValid(body.state_id)) ? body.state_id : undefined;
  }
  if (body.district_id !== undefined) {
    visit.district_id = (body.district_id && mongoose.Types.ObjectId.isValid(body.district_id)) ? body.district_id : undefined;
  }
  if (body.city_id !== undefined) {
    visit.city_id = (body.city_id && mongoose.Types.ObjectId.isValid(body.city_id)) ? body.city_id : undefined;
  }
  if (body.gst_no !== undefined) visit.gst_no = body.gst_no?.trim()?.toUpperCase() || undefined;

  // If party/geo details were provided, check/sync Party Master
  if (body.party || body.party_name || body.contact_person || body.contact_number || body.contact_email || body.gst_no || body.address || body.contacts || body.country || body.state || body.district || body.city || body.country_id || body.state_id || body.district_id || body.city_id) {
    const partySyncResult = await syncPartyMasterForVisit({
      ...visit.toObject(),
      ...body,
    }, user);
    if (partySyncResult?._id) {
      visit.party = partySyncResult._id;
    }
  }
  if (body.sequence !== undefined) visit.sequence = Number(body.sequence);
  if (body.planned_start_time !== undefined) {
    visit.planned_start_time = toValidDate(body.planned_start_time, plan.plan_date);
  }
  if (body.planned_end_time !== undefined) {
    visit.planned_end_time = toValidDate(body.planned_end_time, plan.plan_date);
  }
  if (body.purpose !== undefined) visit.purpose = body.purpose?.trim() || undefined;
  if (body.notes !== undefined) visit.notes = body.notes?.trim() || undefined;
  if (body.status !== undefined) visit.status = body.status;
  if (body.pending_remarks !== undefined) visit.pending_remarks = body.pending_remarks?.trim() || undefined;
  if (body.in_progress_remarks !== undefined) visit.in_progress_remarks = body.in_progress_remarks?.trim() || undefined;
  if (body.outcome !== undefined) visit.outcome = body.outcome?.trim() || undefined;
  if (body.meeting_with_doctor !== undefined) visit.meeting_with_doctor = Boolean(body.meeting_with_doctor);
  if (body.meeting_with_purchase !== undefined) visit.meeting_with_purchase = Boolean(body.meeting_with_purchase);
  if (body.meeting_with_finance !== undefined) visit.meeting_with_finance = Boolean(body.meeting_with_finance);
  if (body.meeting_with_engineer !== undefined) visit.meeting_with_engineer = Boolean(body.meeting_with_engineer);
  if (body.new_product_introduced !== undefined) visit.new_product_introduced = Boolean(body.new_product_introduced);
  if (body.order_received !== undefined) visit.order_received = Boolean(body.order_received);

  if (body.check_in_selfie_url !== undefined) visit.check_in_selfie_url = body.check_in_selfie_url;
  if (body.check_out_selfie_url !== undefined) visit.check_out_selfie_url = body.check_out_selfie_url;
  if (body.outcome_selfie_url !== undefined) visit.outcome_selfie_url = body.outcome_selfie_url;

  if (body.check_in_lat !== undefined) visit.check_in_lat = body.check_in_lat;
  if (body.check_in_lng !== undefined) visit.check_in_lng = body.check_in_lng;
  if (body.check_in_address !== undefined) visit.check_in_address = body.check_in_address;

  if (body.check_out_lat !== undefined) visit.check_out_lat = body.check_out_lat;
  if (body.check_out_lng !== undefined) visit.check_out_lng = body.check_out_lng;
  if (body.check_out_address !== undefined) visit.check_out_address = body.check_out_address;

  const rescheduleDateStr = body.rescheduled_date || body.rescheduledDate;
  if (rescheduleDateStr !== undefined) {
    visit.rescheduled_date = rescheduleDateStr ? toValidDate(rescheduleDateStr, rescheduleDateStr) : undefined;
  }

  const appliedRemark = applyAuthorityRemarks(visit, body, user);

  visit.updated_by = userId(user);
  visit.updated_by_role = getUserRole(user);

  await visit.save();

  if (appliedRemark) {
    notifyAuthorityRemarkAdded({ planId: visit.work_plan, visitId: visit._id, remarkText: appliedRemark, actorUser: user }).catch((err) => {
      console.error('[WorkPlanner] Error notifying authority remark added:', err);
    });
  }

  if (body.status === 'rescheduled' && rescheduleDateStr && body.auto_schedule !== false) {
    try {
      await addStandaloneVisit({
        sales_user: visit.sales_user || plan.sales_user,
        plan_date: rescheduleDateStr,
        party_type: visit.party_type,
        party: visit.party,
        party_name: visit.party_name,
        contact_person: visit.contact_person,
        contact_number: visit.contact_number,
        contact_email: visit.contact_email,
        contacts: visit.contacts,
        address: visit.address,
        country: visit.country,
        state: visit.state,
        district: visit.district,
        city: visit.city,
        country_id: visit.country_id,
        state_id: visit.state_id,
        district_id: visit.district_id,
        city_id: visit.city_id,
        gst_no: visit.gst_no,
        purpose: visit.purpose,
        notes: body.remarks || body.pending_remarks || visit.notes,
        manager_remarks: body.manager_remarks || visit.manager_remarks,
        status: 'created',
      }, user);
    } catch (err) {
      console.error('Failed to auto-schedule visit to target date:', err);
    }
  }

  if (plan.status === 'rejected') {
    plan.status = 'draft';
    plan.rejection_reason = undefined;
    plan.submitted_at = undefined;
    plan.updated_by = userId(user);
    await plan.save();
  }

  await renumberVisits(planId);
  await logActivity(user, planId, 'updated', `Visit updated (${visitId})`);
  return getWithVisits(planId);
}

async function removeVisit(planId, visitId, user) {
  if (String(planId).startsWith('standalone_') || planId === 'standalone') {
    return removeStandaloneVisit(visitId, user);
  }

  const { WorkPlan, WorkPlanVisit } = getModels();
  const plan = await WorkPlan.findOne({ _id: planId, deletedAt: null });
  if (!plan) throw new ApiError(404, 'Work plan not found');
  await assertCanEditVisits(plan, user);

  const visit = await WorkPlanVisit.findOne({ _id: visitId, work_plan: planId, deletedAt: null });
  if (!visit) throw new ApiError(404, 'Visit not found');

  const admin = isAdminDept(user);
  const elevated = isWpElevated(user);
  const isManagerCreated = ['Manager', 'Admin', 'Super Admin', 'manager', 'admin', 'super_admin'].includes(
    String(visit.created_by_role || '').trim()
  );
  if (!admin && !elevated && isManagerCreated) {
    throw new ApiError(403, 'Visits created by a Manager cannot be removed by an Executive');
  }

  if (!admin && !elevated && !['created', 'pending', 'rescheduled', 'skipped', 'cancelled'].includes(visit.status)) {
    throw new ApiError(400, `Cannot delete a visit in status "${visit.status}"`);
  }

  visit.deletedAt = new Date();
  await visit.save();
  await renumberVisits(planId);

  // Restore linked Scratchpad notes back to active pending status
  try {
    const { UserNote } = getModels();
    if (UserNote) {
      await UserNote.updateMany(
        {
          $or: [
            { work_plan_item_id: visit._id || visitId },
            { work_plan: planId, type: 'visit', party_name: visit.party_name },
          ],
          is_converted_to_work_plan: true,
        },
        {
          $set: {
            is_converted_to_work_plan: false,
            work_plan: null,
            work_plan_item_id: null,
            work_plan_date: null,
            converted_at: null,
          },
        }
      );
    }
  } catch (err) {
    logger.warn(`[workPlanner.service] Failed to restore notes for removed visit ${visitId}:`, err);
  }

  if (plan.status === 'rejected') {
    plan.status = 'draft';
    plan.rejection_reason = undefined;
    plan.submitted_at = undefined;
    plan.updated_by = userId(user);
    await plan.save();
  }

  await logActivity(user, planId, 'updated', `Visit deleted (${visitId})`);
  return getWithVisits(planId);
}

async function reverseGeocodeAddress(lat, lng) {
  if (typeof lat !== 'number' || typeof lng !== 'number') return null;
  try {
    const axios = require('axios');
    const response = await axios.get(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`,
      {
        headers: { 'User-Agent': 'OPMS-WorkPlanner-Backend/1.0' },
        timeout: 4000,
      }
    );
    if (response.data && response.data.display_name) {
      return response.data.display_name;
    }
  } catch (_err) { }
  return null;
}

async function checkIn(planId, visitId, body = {}, user) {
  const selfieUrl = body.selfie_url || body.check_in_selfie_url || null;
  const lat = typeof body.lat === 'number' ? body.lat : (body.check_in_lat || null);
  const lng = typeof body.lng === 'number' ? body.lng : (body.check_in_lng || null);
  let address = body.address || body.check_in_address || null;
  if (!address && lat !== null && lng !== null) {
    address = await reverseGeocodeAddress(lat, lng);
    if (!address && typeof lat === 'number' && typeof lng === 'number') {
      address = `Lat: ${lat.toFixed(4)}, Lng: ${lng.toFixed(4)}`;
    }
  }

  if (String(planId).startsWith('standalone_') || planId === 'standalone') {
    const visit = await updateStandaloneVisit(visitId, {
      status: 'checked_in',
      actual_check_in: new Date(),
      ...(selfieUrl ? { check_in_selfie_url: selfieUrl } : {}),
      ...(lat !== null ? { check_in_lat: lat } : {}),
      ...(lng !== null ? { check_in_lng: lng } : {}),
      ...(address ? { check_in_address: address } : {}),
    }, user);
    await logActivity(user, visit.sales_user || userId(user), 'status_changed', `Checked in to visit ${visit.sequence}`);
    return visit;
  }

  const { WorkPlan, WorkPlanVisit } = getModels();
  const plan = await WorkPlan.findOne({ _id: planId, deletedAt: null });
  if (!plan) throw new ApiError(404, 'Work plan not found');
  await assertCanView(plan, user);
  const ownerActing = isOwner(plan, user);
  const isManualOverride = body.location_source === 'manual_override' && !ownerActing;
  if (!ownerActing && !isAdminDept(user) && !isWpElevated(user)) {
    throw new ApiError(403, 'Only the plan owner or a senior manager/admin can check in');
  }
  if (ownerActing && !isManualOverride) {
    const effective = await portalSettingsService.getEffectiveSettingsForUser(plan.sales_user);
    if (effective?.visitCheckInGeolocationRequired && (lat === null || lng === null) && !address) {
      throw new ApiError(400, 'Geolocation is required by your policy for Field Visit Check-In');
    }
    if (effective?.visitCheckInSelfieRequired && !selfieUrl) {
      throw new ApiError(400, 'Live selfie is required by your policy for Field Visit Check-In');
    }
  }
  if (!['planned', 'approved', 'draft'].includes(plan.status)) {
    throw new ApiError(400, 'Visits can only be executed on planned work plans');
  }

  const visit = await WorkPlanVisit.findOne({ _id: visitId, work_plan: planId, deletedAt: null });
  if (!visit) throw new ApiError(404, 'Visit not found');
  if (!['created', 'pending', 'rescheduled'].includes(visit.status)) {
    throw new ApiError(400, `Cannot check in a visit in status "${visit.status}"`);
  }

  visit.status = 'checked_in';
  visit.actual_check_in = new Date();
  if (selfieUrl) visit.check_in_selfie_url = selfieUrl;
  if (lat !== null) visit.check_in_lat = lat;
  if (lng !== null) visit.check_in_lng = lng;
  if (address) visit.check_in_address = address;
  await visit.save();

  await logActivity(user, planId, 'status_changed', `Checked in to visit ${visit.sequence}`);
  return getWithVisits(planId);
}

async function checkOut(planId, visitId, body = {}, user) {
  const selfieUrl = body.selfie_url || body.check_out_selfie_url || null;
  const lat = typeof body.lat === 'number' ? body.lat : (body.check_out_lat || null);
  const lng = typeof body.lng === 'number' ? body.lng : (body.check_out_lng || null);
  let address = body.address || body.check_out_address || null;
  if (!address && lat !== null && lng !== null) {
    address = await reverseGeocodeAddress(lat, lng);
    if (!address && typeof lat === 'number' && typeof lng === 'number') {
      address = `Lat: ${lat.toFixed(4)}, Lng: ${lng.toFixed(4)}`;
    }
  }

  if (String(planId).startsWith('standalone_') || planId === 'standalone') {
    const visit = await updateStandaloneVisit(visitId, {
      status: 'checked_out',
      actual_check_out: new Date(),
      ...(selfieUrl ? { check_out_selfie_url: selfieUrl } : {}),
      ...(lat !== null ? { check_out_lat: lat } : {}),
      ...(lng !== null ? { check_out_lng: lng } : {}),
      ...(address ? { check_out_address: address } : {}),
    }, user);
    await logActivity(user, visit.sales_user || userId(user), 'status_changed', `Checked out from visit ${visit.sequence}`);
    return visit;
  }

  const { WorkPlan, WorkPlanVisit } = getModels();
  const plan = await WorkPlan.findOne({ _id: planId, deletedAt: null });
  if (!plan) throw new ApiError(404, 'Work plan not found');
  await assertCanView(plan, user);
  const ownerActing = isOwner(plan, user);
  const isManualOverride = body.location_source === 'manual_override' && !ownerActing;
  if (!ownerActing && !isAdminDept(user) && !isWpElevated(user)) {
    throw new ApiError(403, 'Only the plan owner or a senior manager/admin can check out');
  }
  if (ownerActing && !isManualOverride) {
    const effective = await portalSettingsService.getEffectiveSettingsForUser(plan.sales_user);
    if (effective?.visitCheckOutGeolocationRequired && (lat === null || lng === null) && !address) {
      throw new ApiError(400, 'Geolocation is required by your policy for Field Visit Check-Out');
    }
    if (effective?.visitCheckOutSelfieRequired && !selfieUrl) {
      throw new ApiError(400, 'Live selfie is required by your policy for Field Visit Check-Out');
    }
  }
  if (!['planned', 'approved', 'draft'].includes(plan.status)) {
    throw new ApiError(400, 'Visits can only be executed on planned work plans');
  }

  const visit = await WorkPlanVisit.findOne({ _id: visitId, work_plan: planId, deletedAt: null });
  if (!visit) throw new ApiError(404, 'Visit not found');
  if (!['checked_in', 'checked_out'].includes(visit.status)) {
    throw new ApiError(400, 'Visit must be checked in before check out');
  }

  visit.status = 'checked_out';
  visit.actual_check_out = new Date();
  if (selfieUrl) visit.check_out_selfie_url = selfieUrl;
  if (lat !== null) visit.check_out_lat = lat;
  if (lng !== null) visit.check_out_lng = lng;
  if (address) visit.check_out_address = address;
  await visit.save();

  await logActivity(user, planId, 'status_changed', `Checked out from visit ${visit.sequence}`);
  return getWithVisits(planId);
}

async function completeVisit(planId, visitId, body, user) {
  const selfieUrl = body?.selfie_url || body?.outcome_selfie_url || body?.check_out_selfie_url || null;
  const lat = typeof body?.check_out_lat === 'number' ? body.check_out_lat : (typeof body?.lat === 'number' ? body.lat : null);
  const lng = typeof body?.check_out_lng === 'number' ? body.check_out_lng : (typeof body?.lng === 'number' ? body.lng : null);
  let address = body?.check_out_address || body?.address || null;
  if (!address && lat !== null && lng !== null) {
    address = await reverseGeocodeAddress(lat, lng);
    if (!address && typeof lat === 'number' && typeof lng === 'number') {
      address = `Lat: ${lat.toFixed(4)}, Lng: ${lng.toFixed(4)}`;
    }
  }

  if (String(planId).startsWith('standalone_') || planId === 'standalone') {
    const outcomeText = typeof body?.outcome === 'string' ? body.outcome.trim() : (body?.outcome ? String(body.outcome).trim() : '');
    if (!outcomeText) {
      throw new ApiError(400, 'Outcome / completion remarks are required to complete a visit');
    }
    const visit = await updateStandaloneVisit(visitId, {
      status: 'completed',
      outcome: outcomeText,
      meeting_with_doctor: Boolean(body?.meeting_with_doctor),
      meeting_with_purchase: Boolean(body?.meeting_with_purchase),
      meeting_with_finance: Boolean(body?.meeting_with_finance),
      meeting_with_engineer: Boolean(body?.meeting_with_engineer),
      new_product_introduced: Boolean(body?.new_product_introduced),
      order_received: Boolean(body?.order_received),
      ...(body?.visit_question_template ? { visit_question_template: asObjectId(body.visit_question_template) || null } : {}),
      ...(Array.isArray(body?.custom_question_answers)
        ? {
            custom_question_answers: body.custom_question_answers.map((a) => ({
              question_id: String(a.question_id || ''),
              label: String(a.label || ''),
              input_type: String(a.input_type || 'boolean'),
              expected_answer: a.expected_answer != null ? String(a.expected_answer) : '',
              answer: a.answer,
            })),
          }
        : {}),
      ...(selfieUrl ? { outcome_selfie_url: selfieUrl, check_out_selfie_url: selfieUrl } : {}),
      ...(lat !== null ? { check_out_lat: lat } : {}),
      ...(lng !== null ? { check_out_lng: lng } : {}),
      ...(address ? { check_out_address: address } : {}),
    }, user);
    await logActivity(user, visit.sales_user || userId(user), 'status_changed', `Visit ${visit.sequence} completed`);
    return visit;
  }

  const { WorkPlan, WorkPlanVisit } = getModels();
  const plan = await WorkPlan.findOne({ _id: planId, deletedAt: null });
  if (!plan) throw new ApiError(404, 'Work plan not found');
  await assertCanView(plan, user);

  const visit = await WorkPlanVisit.findOne({ _id: visitId, work_plan: planId, deletedAt: null });
  if (!visit) throw new ApiError(404, 'Visit not found');
  if (!isAdminDept(user) && !isWpElevated(user) && !['created', 'pending', 'in_progress', 'checked_in', 'checked_out', 'rescheduled', 'completed', 'skipped', 'cancelled'].includes(visit.status)) {
    throw new ApiError(400, `Cannot complete a visit in status "${visit.status}"`);
  }

  const outcomeText = typeof body?.outcome === 'string' ? body.outcome.trim() : (body?.outcome ? String(body.outcome).trim() : '');
  if (!outcomeText) {
    throw new ApiError(400, 'Outcome / completion remarks are required to complete a visit');
  }

  visit.status = 'completed';
  visit.outcome = outcomeText;
  visit.meeting_with_doctor = Boolean(body.meeting_with_doctor);
  visit.meeting_with_purchase = Boolean(body.meeting_with_purchase);
  visit.meeting_with_finance = Boolean(body.meeting_with_finance);
  visit.meeting_with_engineer = Boolean(body.meeting_with_engineer);
  visit.new_product_introduced = Boolean(body.new_product_introduced);
  visit.order_received = Boolean(body.order_received);
  if (body.visit_question_template) {
    visit.visit_question_template = asObjectId(body.visit_question_template) || null;
  }
  if (Array.isArray(body.custom_question_answers)) {
    visit.custom_question_answers = body.custom_question_answers.map((a) => ({
      question_id: String(a.question_id || ''),
      label: String(a.label || ''),
      input_type: String(a.input_type || 'boolean'),
      expected_answer: a.expected_answer != null ? String(a.expected_answer) : '',
      answer: a.answer,
    }));
  }
  if (selfieUrl) {
    visit.outcome_selfie_url = selfieUrl;
    visit.check_out_selfie_url = selfieUrl;
  }
  if (lat !== null) visit.check_out_lat = lat;
  if (lng !== null) visit.check_out_lng = lng;
  if (address) visit.check_out_address = address;
  if (!visit.actual_check_out) visit.actual_check_out = new Date();
  if (!visit.actual_check_in) visit.actual_check_in = visit.actual_check_out;

  const appliedRemark = applyAuthorityRemarks(visit, body, user);

  visit.updated_by = userId(user);
  visit.updated_by_role = getUserRole(user);

  await visit.save();

  if (appliedRemark) {
    notifyAuthorityRemarkAdded({ planId, visitId: visit._id, remarkText: appliedRemark, actorUser: user }).catch((err) => {
      console.error('[WorkPlanner] Error notifying authority remark added:', err);
    });
  }

  await logActivity(user, planId, 'status_changed', `Visit ${visit.sequence} completed`);
  await maybeCompletePlan(planId, user);
  return getWithVisits(planId);
}

async function stats(query = {}, user) {
  const { WorkPlan, WorkPlanVisit, WorkPlanWork, WorkPlanExpense } = getModels();
  const filter = { deletedAt: null };

  await applySalesUserFilter(filter, user, query);

  Object.assign(filter, planDatePeriodMatch(query));

  let salesUserMatch = {};
  let planAggMatch = { ...filter };
  if (filter.sales_user) {
    if (filter.sales_user.$in) {
      salesUserMatch = { 'plan.sales_user': { $in: filter.sales_user.$in } };
    } else if (filter.sales_user.$nin) {
      salesUserMatch = { 'plan.sales_user': { $nin: filter.sales_user.$nin } };
    } else if (filter.sales_user.$ne) {
      salesUserMatch = { 'plan.sales_user': { $ne: filter.sales_user.$ne } };
    } else {
      const salesUserOid = asObjectId(filter.sales_user);
      if (salesUserOid) {
        salesUserMatch = { 'plan.sales_user': salesUserOid };
        planAggMatch = { ...filter, sales_user: salesUserOid };
      }
    }
  }

  const today = startOfDay(new Date());
  const todayEnd = endOfDay(new Date());
  const nestedPlanDateMatch = planDatePeriodMatch(query, 'plan.plan_date');
  const planNotDraftMatch = { 'plan.deletedAt': null };
  const todayFilter = {
    deletedAt: null,
    plan_date: { $gte: today, $lte: todayEnd },
    ...(filter.sales_user ? { sales_user: filter.sales_user } : {}),
  };

  const [
    totalPlans,
    todayPlans,
    pendingApproval,
    approved,
    completed,
    rejected,
    statusGroups,
    visitAgg,
    workAgg,
    typeGroups,
    monthlyTrend,
    expenseAgg,
    expenseMonthlyTrend,
  ] = await Promise.all([
    WorkPlan.countDocuments(filter),
    WorkPlan.countDocuments(todayFilter),
    WorkPlan.countDocuments({ ...filter, status: 'submitted' }),
    WorkPlan.countDocuments({ ...filter, status: 'approved' }),
    WorkPlan.countDocuments({ ...filter, status: 'completed' }),
    WorkPlan.countDocuments({ ...filter, status: 'rejected' }),
    WorkPlan.aggregate([
      { $match: planAggMatch },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    WorkPlanVisit.aggregate([
      {
        $lookup: {
          from: 'workplans',
          localField: 'work_plan',
          foreignField: '_id',
          as: 'plan',
        },
      },
      { $unwind: '$plan' },
      {
        $match: {
          deletedAt: null,
          'plan.deletedAt': null,
          ...nestedPlanDateMatch,
          ...planNotDraftMatch,
          ...salesUserMatch,
        },
      },
      {
        $group: {
          _id: '$work_plan',
          visit_count: { $sum: 1 },
        },
      },
      {
        $group: {
          _id: null,
          plans_with_visits: { $sum: 1 },
          total_visits: { $sum: '$visit_count' },
        },
      },
    ]),
    WorkPlanWork.aggregate([
      {
        $lookup: {
          from: WorkPlan.collection.name,
          localField: 'work_plan',
          foreignField: '_id',
          as: 'plan',
        },
      },
      { $unwind: '$plan' },
      {
        $match: {
          deletedAt: null,
          'plan.deletedAt': null,
          ...nestedPlanDateMatch,
          ...planNotDraftMatch,
          ...salesUserMatch,
        },
      },
      {
        $group: {
          _id: '$work_plan',
          work_count: { $sum: 1 },
        },
      },
      {
        $group: {
          _id: null,
          plans_with_works: { $sum: 1 },
          total_works: { $sum: '$work_count' },
        },
      },
    ]),
    WorkPlan.aggregate([
      { $match: planAggMatch },
      {
        $group: {
          _id: { $ifNull: ['$plan_type', 'Visits'] },
          count: { $sum: 1 },
        },
      },
    ]),
    WorkPlan.aggregate([
      { $match: planAggMatch },
      {
        $group: {
          _id: {
            year: { $year: '$plan_date' },
            month: { $month: '$plan_date' },
          },
          count: { $sum: 1 },
        },
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } },
      { $limit: 12 },
    ]),
    WorkPlanExpense.aggregate([
      {
        $lookup: {
          from: 'workplans',
          localField: 'work_plan',
          foreignField: '_id',
          as: 'plan',
        },
      },
      { $unwind: '$plan' },
      {
        $match: {
          deletedAt: null,
          'plan.deletedAt': null,
          ...nestedPlanDateMatch,
          ...planNotDraftMatch,
          ...salesUserMatch,
        },
      },
      {
        $group: {
          _id: null,
          expense_total: {
            $sum: {
              $cond: [{ $eq: ['$status', 'approved'] }, { $ifNull: ['$approved_amount', '$amount'] }, 0],
            },
          },
          expense_all_count: {
            $sum: {
              $cond: [{ $in: ['$status', ['submitted', 'authorized', 'approved']] }, 1, 0],
            },
          },
          expense_all_amount: {
            $sum: {
              $cond: [{ $in: ['$status', ['submitted', 'authorized', 'approved']] }, '$amount', 0],
            },
          },
          expense_pending_approval: {
            $sum: {
              $cond: [{ $eq: ['$status', 'submitted'] }, 1, 0],
            },
          },
          expense_submitted_count: {
            $sum: {
              $cond: [{ $eq: ['$status', 'submitted'] }, 1, 0],
            },
          },
          expense_submitted_amount: {
            $sum: {
              $cond: [{ $eq: ['$status', 'submitted'] }, '$amount', 0],
            },
          },
          expense_authorized_count: {
            $sum: {
              $cond: [{ $eq: ['$status', 'authorized'] }, 1, 0],
            },
          },
          expense_authorized_amount: {
            $sum: {
              $cond: [
                { $eq: ['$status', 'authorized'] },
                { $ifNull: ['$authorized_amount', '$amount'] },
                0,
              ],
            },
          },
          expense_approved_count: {
            $sum: {
              $cond: [{ $eq: ['$status', 'approved'] }, 1, 0],
            },
          },
          expense_approved_amount: {
            $sum: {
              $cond: [
                { $eq: ['$status', 'approved'] },
                { $ifNull: ['$approved_amount', '$amount'] },
                0,
              ],
            },
          },
        },
      },
    ]),
    WorkPlanExpense.aggregate([
      {
        $lookup: {
          from: 'workplans',
          localField: 'work_plan',
          foreignField: '_id',
          as: 'plan',
        },
      },
      { $unwind: '$plan' },
      {
        $match: {
          deletedAt: null,
          status: 'approved',
          'plan.deletedAt': null,
          ...nestedPlanDateMatch,
          ...planNotDraftMatch,
          ...salesUserMatch,
        },
      },
      {
        $group: {
          _id: {
            year: { $year: '$expense_date' },
            month: { $month: '$expense_date' },
          },
          amount: { $sum: '$amount' },
          count: { $sum: 1 },
        },
      },
      { $sort: { '_id.year': 1, '_id.month': 1 } },
      { $limit: 12 },
    ]),
  ]);

  const visitSummary = visitAgg[0] || { plans_with_visits: 0, total_visits: 0 };
  const averageVisits =
    visitSummary.plans_with_visits > 0
      ? Math.round((visitSummary.total_visits / visitSummary.plans_with_visits) * 10) / 10
      : 0;

  const workSummary = workAgg[0] || { plans_with_works: 0, total_works: 0 };
  const averageWorks =
    workSummary.plans_with_works > 0
      ? Math.round((workSummary.total_works / workSummary.plans_with_works) * 10) / 10
      : 0;

  const byStatus = Object.fromEntries(statusGroups.map((g) => [g._id, g.count]));
  const byPlanType = Object.fromEntries(
    typeGroups.map((g) => [g._id || 'Visits', g.count])
  );
  const expenseSummary = expenseAgg[0] || {
    expense_total: 0,
    expense_all_count: 0,
    expense_all_amount: 0,
    expense_pending_approval: 0,
    expense_submitted_count: 0,
    expense_submitted_amount: 0,
    expense_authorized_count: 0,
    expense_authorized_amount: 0,
    expense_approved_count: 0,
    expense_approved_amount: 0,
  };

  return {
    total_plans: totalPlans,
    today_plans: todayPlans,
    pending_approval: pendingApproval,
    approved,
    completed,
    rejected,
    average_visits: averageVisits,
    average_works: averageWorks,
    total_visits: visitSummary.total_visits || 0,
    total_works: workSummary.total_works || 0,
    by_status: byStatus,
    by_plan_type: byPlanType,
    monthly_trend: monthlyTrend.map((m) => ({
      year: m._id.year,
      month: m._id.month,
      count: m.count,
    })),
    expense_total: expenseSummary.expense_total || 0,
    expense_all_count: expenseSummary.expense_all_count || 0,
    expense_all_amount: expenseSummary.expense_all_amount || 0,
    expense_pending_approval: expenseSummary.expense_pending_approval || 0,
    expense_submitted_count: expenseSummary.expense_submitted_count || 0,
    expense_submitted_amount: expenseSummary.expense_submitted_amount || 0,
    expense_authorized_count: expenseSummary.expense_authorized_count || 0,
    expense_authorized_amount: expenseSummary.expense_authorized_amount || 0,
    expense_approved_count: expenseSummary.expense_approved_count || 0,
    expense_approved_amount: expenseSummary.expense_approved_amount || 0,
    expense_monthly_trend: expenseMonthlyTrend.map((m) => ({
      year: m._id.year,
      month: m._id.month,
      amount: m.amount,
      count: m.count,
    })),
  };
}

async function assertCanManageExpense(plan, user) {
  if (!(await canAccessSalesUser(user, plan.sales_user))) {
    throw new ApiError(403, 'Only the plan owner or manager can manage expenses');
  }
}

async function assertCanEditExpense(expense, plan, user) {
  await assertCanManageExpense(plan, user);
  if (isWpElevated(user)) {
    if (expense.status === 'approved') {
      throw new ApiError(400, 'Cannot edit an approved expense');
    }
    return;
  }
  if (!EDITABLE_EXPENSE_STATUSES.includes(expense.status)) {
    throw new ApiError(400, `Cannot edit an expense in status "${expense.status}"`);
  }
}

async function resolveExpenseVisit(planId, visitId) {
  if (!visitId) return null;
  const { WorkPlanVisit } = getModels();
  const visit = await WorkPlanVisit.findOne({
    _id: visitId,
    work_plan: planId,
    deletedAt: null,
  }).lean();
  if (!visit) throw new ApiError(400, 'work_plan_visit must belong to this work plan');
  return visit._id;
}

function applyExpenseFields(expense, body, { isCreate = false, fuelRateTwoWheelerPerKm, fuelRateFourWheelerPerKm } = {}) {
  if (isCreate || body.expense_date !== undefined) {
    expense.expense_date = startOfDay(body.expense_date);
  }
  if (isCreate || body.expense_type !== undefined) {
    expense.expense_type = body.expense_type ? String(body.expense_type).trim() : undefined;
  }
  if (isCreate || body.category !== undefined) {
    expense.category = String(body.category).trim();
  }
  if (isCreate || body.category !== undefined || body.sub_category !== undefined) {
    const sub = String(body.sub_category ?? expense.sub_category ?? '').trim();
    expense.sub_category = sub || undefined;
  }
  if (Array.isArray(body.custom_field_values)) {
    expense.custom_field_values = body.custom_field_values.map((f) => ({
      field_id: String(f.field_id || '').trim(),
      label: String(f.label || '').trim(),
      input_type: String(f.input_type || 'text').trim(),
      value: f.value,
    }));
  }
  if (isCreate || body.amount !== undefined) {
    expense.amount = Number(body.amount);
  }
  if (body.quantity !== undefined && body.quantity !== null && body.quantity !== '') {
    expense.quantity = Math.max(0, Number(body.quantity) || 0);
  } else if (body.quantity === null) {
    expense.quantity = undefined;
  }
  if (body.unit_rate !== undefined && body.unit_rate !== null && body.unit_rate !== '') {
    expense.unit_rate = Math.max(0, Number(body.unit_rate) || 0);
  } else if (body.unit_rate === null) {
    expense.unit_rate = undefined;
  }
  if (isCreate || body.payment_mode !== undefined) {
    expense.payment_mode = String(body.payment_mode).trim();
  }
  if (body.vendor_name !== undefined) {
    expense.vendor_name =
      typeof body.vendor_name === 'string' ? body.vendor_name.trim() : body.vendor_name;
  }
  if (body.bill_number !== undefined) {
    expense.bill_number =
      typeof body.bill_number === 'string' ? body.bill_number.trim() : body.bill_number;
  }
  if (body.bill_date !== undefined) {
    expense.bill_date =
      body.bill_date === null || body.bill_date === ''
        ? undefined
        : startOfDay(body.bill_date);
  }
  if (body.description !== undefined) {
    expense.description =
      typeof body.description === 'string' ? body.description.trim() : body.description;
  }
  if (body.receipt_attachment !== undefined) {
    expense.receipt_attachment =
      body.receipt_attachment === null || body.receipt_attachment === ''
        ? null
        : body.receipt_attachment;
  }
  if (body.attachments !== undefined) {
    if (Array.isArray(body.attachments)) {
      expense.attachments = body.attachments.filter(Boolean);
      if (expense.attachments.length > 0 && !expense.receipt_attachment) {
        expense.receipt_attachment = expense.attachments[0];
      }
    } else if (body.attachments === null) {
      expense.attachments = [];
    }
  } else if (expense.receipt_attachment && (!expense.attachments || expense.attachments.length === 0)) {
    expense.attachments = [expense.receipt_attachment];
  }

  const isPrivateBike =
    expense.category === 'Travel' && expense.sub_category === 'Private Bike';
  const isPrivateCar =
    expense.category === 'Travel' && expense.sub_category === 'Private Car';
  const isPrivateVehicle = isPrivateBike || isPrivateCar;

  if (isPrivateVehicle) {
    const vehicleRate = isPrivateCar
      ? Number(fuelRateFourWheelerPerKm ?? 6.0)
      : Number(fuelRateTwoWheelerPerKm ?? 3.5);
    if (body.start_reading !== undefined && body.start_reading !== null && body.start_reading !== '') {
      expense.start_reading = Number(body.start_reading);
    } else if (body.start_reading === null || (body.total_km !== undefined && body.start_reading === undefined)) {
      expense.start_reading = undefined;
    }
    if (body.closing_reading !== undefined && body.closing_reading !== null && body.closing_reading !== '') {
      expense.closing_reading = Number(body.closing_reading);
    } else if (body.closing_reading === null || (body.total_km !== undefined && body.closing_reading === undefined)) {
      expense.closing_reading = undefined;
    }
    const start = Number(expense.start_reading);
    const closing = Number(expense.closing_reading);
    if (
      expense.start_reading != null &&
      expense.closing_reading != null &&
      Number.isFinite(start) &&
      Number.isFinite(closing) &&
      closing >= start
    ) {
      expense.total_km = Math.round((closing - start) * 100) / 100;
      expense.rate_per_km = vehicleRate;
      expense.amount = Math.round(expense.total_km * vehicleRate * 100) / 100;
    } else if (body.total_km !== undefined && body.total_km !== null && body.total_km !== '') {
      const kmVal = Number(body.total_km);
      if (Number.isFinite(kmVal) && kmVal >= 0) {
        expense.total_km = Math.round(kmVal * 100) / 100;
        expense.rate_per_km = vehicleRate;
        expense.amount = Math.round(expense.total_km * vehicleRate * 100) / 100;
      }
    }
    if (body.start_reading_image !== undefined) {
      expense.start_reading_image =
        body.start_reading_image === null || body.start_reading_image === ''
          ? null
          : body.start_reading_image;
    }
    if (body.end_reading_image !== undefined) {
      expense.end_reading_image =
        body.end_reading_image === null || body.end_reading_image === ''
          ? null
          : body.end_reading_image;
    }
  } else if (
    isCreate ||
    body.category !== undefined ||
    body.sub_category !== undefined
  ) {
    expense.start_reading = undefined;
    expense.closing_reading = undefined;
    expense.total_km = undefined;
    expense.rate_per_km = undefined;
    expense.start_reading_image = null;
    expense.end_reading_image = null;
  }
}

function assertPrivateBikeExpense(expense, matchedRule = null) {
  if (
    expense.category !== 'Travel' ||
    (expense.sub_category !== 'Private Bike' && expense.sub_category !== 'Private Car')
  ) {
    return;
  }
  const mode = String(matchedRule?.mileage_input_type || 'meter_reading');
  const hasReadings =
    expense.start_reading != null &&
    expense.closing_reading != null &&
    Number.isFinite(Number(expense.start_reading)) &&
    Number.isFinite(Number(expense.closing_reading));
  const hasDirectKm =
    expense.total_km != null &&
    Number.isFinite(Number(expense.total_km)) &&
    Number(expense.total_km) >= 0;

  if (mode === 'direct_km' || (mode === 'both' && !hasReadings && hasDirectKm)) {
    if (!hasDirectKm) {
      throw new ApiError(400, `total_km is required for ${expense.sub_category} expenses`);
    }
    return;
  }

  const start = Number(expense.start_reading);
  const closing = Number(expense.closing_reading);
  if (expense.start_reading == null || !Number.isFinite(start) || start < 0) {
    throw new ApiError(400, `start_reading is required for ${expense.sub_category} expenses`);
  }
  if (expense.closing_reading == null || !Number.isFinite(closing) || closing < 0) {
    throw new ApiError(400, `closing_reading is required for ${expense.sub_category} expenses`);
  }
  if (closing < start) {
    throw new ApiError(400, 'closing_reading must be greater than or equal to start_reading');
  }
}

async function listAllExpenses(query = {}, user) {
  const { WorkPlan, WorkPlanExpense } = getModels();
  const limit = Math.min(parseInt(query.limit, 10) || 50, 1000);
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const skip = (page - 1) * limit;

  const selfId = String(userId(user) || '');
  const isMineScope = String(query.scope || query.ownership || '').toLowerCase() === 'mine';
  const targetUserParam =
    query.sales_user ||
    query.sales_user_id ||
    query.salesUser ||
    query.user ||
    query.userId ||
    query.user_id;
  const isSelfFilter = targetUserParam && String(targetUserParam) === selfId;
  const isViewingSelf = isMineScope || isSelfFilter || (!isWpElevated(user));

  const visible = await getVisibleSalesUserIds(user);
  let allowedUserOids = null;
  if (isMineScope || isSelfFilter) {
    allowedUserOids = [asObjectId(selfId)].filter(Boolean);
  } else if (targetUserParam && targetUserParam !== 'all') {
    if (visible !== null && !visible.includes(String(targetUserParam))) {
      return { total: 0, page: 1, limit, pages: 0, data: [] };
    }
    allowedUserOids = [asObjectId(targetUserParam)].filter(Boolean);
  } else if (visible !== null) {
    allowedUserOids = visible.map(asObjectId).filter(Boolean);
  }

  const filter = { deletedAt: null };

  if (allowedUserOids) {
    const planIds = await WorkPlan.find({
      sales_user: { $in: allowedUserOids },
      deletedAt: null,
    }).distinct('_id');

    filter.$or = [
      { work_plan: { $in: planIds } },
      { sales_user: { $in: allowedUserOids } },
    ];
  }

  // Draft isolation: Draft expenses must strictly be visible only to self.
  // When populated to senior authority (team/all scope or reviewing subordinates), expenses MUST be submitted/approved/rejected.
  if (query.status && query.status !== 'all') {
    if (query.status === 'draft') {
      if (!isViewingSelf) {
        return { total: 0, page: 1, limit, pages: 0, data: [] };
      }
      filter.status = 'draft';
    } else {
      filter.status = query.status;
    }
  } else if (!isViewingSelf) {
    // In team/all view: only allow self's own drafts (if any) or non-draft expenses
    if (selfId) {
      filter.$and = filter.$and || [];
      filter.$and.push({
        $or: [
          { sales_user: asObjectId(selfId), status: 'draft' },
          { status: { $ne: 'draft' } },
        ],
      });
    } else {
      filter.status = { $ne: 'draft' };
    }
  }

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

  const claimSource = String(query.claim_source || query.source || '').toLowerCase();
  if (claimSource === 'direct') {
    filter.work_plan = null;
  } else if (claimSource === 'work_plan') {
    filter.work_plan = { $ne: null };
  }

  const searchParam = query.q || query.search;
  if (searchParam && String(searchParam).trim()) {
    const rgx = new RegExp(String(searchParam).trim(), 'i');
    filter.$and = filter.$and || [];
    filter.$and.push({
      $or: [
        { description: rgx },
        { vendor_name: rgx },
        { bill_number: rgx },
        { category: rgx },
        { sub_category: rgx },
      ],
    });
  }

  const { withFreshExpenseAttachmentUrls } = require('../../services/fileManagement');
  const [total, rows] = await Promise.all([
    WorkPlanExpense.countDocuments(filter),
    WorkPlanExpense.find(filter)
      .populate('sales_user', 'name email department')
      .populate({
        path: 'work_plan',
        select: 'plan_date sales_user location status plan_type remarks',
        populate: { path: 'sales_user', select: 'name email department' },
      })
      .populate({
        path: 'work_plan_visit',
        select: 'sequence party_type party party_name contact_person',
        populate: { path: 'party', select: 'party_name' },
      })
      .populate('receipt_attachment')
      .populate('attachments')
      .populate('start_reading_image')
      .populate('end_reading_image')
      .populate('authorized_by', 'name email')
      .populate('approved_by', 'name email')
      .populate('created_by', 'name email')
      .sort({ expense_date: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
  ]);

  const data = await Promise.all(
    rows.map(async (row) => {
      const item = await withFreshExpenseAttachmentUrls(toPlain(row));
      const sUserObj =
        item.sales_user && typeof item.sales_user === 'object' && item.sales_user.name
          ? item.sales_user
          : null;
      const wpUserObj =
        item.work_plan && typeof item.work_plan === 'object' && item.work_plan.sales_user && item.work_plan.sales_user.name
          ? item.work_plan.sales_user
          : null;
      const createdByObj =
        item.created_by && typeof item.created_by === 'object' && item.created_by.name
          ? item.created_by
          : null;

      item.sales_user = sUserObj || wpUserObj || createdByObj || item.sales_user;
      return item;
    }),
  );

  const enrichedData = await enrichExpensesWithWorkPlans(data);

  return {
    total,
    page,
    limit,
    pages: Math.ceil(total / limit) || 0,
    data: enrichedData,
  };
}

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

  // 1. Fetch full details for any directPlanIdStrings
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
    const [visitCounts, workCounts] = await Promise.all([
      WorkPlanVisit.aggregate([
        { $match: { work_plan: { $in: planIdArray }, deletedAt: null } },
        { $group: { _id: '$work_plan', count: { $sum: 1 } } },
      ]),
      WorkPlanWork.aggregate([
        { $match: { work_plan: { $in: planIdArray }, deletedAt: null } },
        { $group: { _id: '$work_plan', count: { $sum: 1 } } },
      ]),
    ]);

    for (const vc of visitCounts) {
      visitCountMap.set(String(vc._id), vc.count);
    }
    for (const wc of workCounts) {
      workCountMap.set(String(wc._id), wc.count);
    }
  }

  // 3. Attach enriched work plan ONLY to expenses linked to a work plan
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

async function listExpenses(planId, user) {
  const plan = await loadPlanOrThrow(planId);
  await assertCanView(plan, user);
  const expenses = await loadExpenses(planId);
  const totals = buildExpenseTotals(expenses);
  return { expenses, ...totals };
}

function assertSalesExpenseReceipt(expense, user, threshold = EXPENSE_RECEIPT_REQUIRED_ABOVE) {
  const hasAttachment =
    Boolean(expense.receipt_attachment) ||
    (Array.isArray(expense.attachments) && expense.attachments.length > 0);
  const limit = Math.max(0, Number(threshold) >= 0 ? Number(threshold) : EXPENSE_RECEIPT_REQUIRED_ABOVE);
  if (isExpenseReceiptRequired(expense.amount, limit) && !hasAttachment) {
    throw new ApiError(400, `Attachments/receipt (image or docx/pdf) is required for expenses exceeding ₹${limit}`);
  }
}

async function addExpense(planId, body, user) {
  const { WorkPlan, WorkPlanExpense } = getModels();
  const plan = await WorkPlan.findOne({ _id: planId, deletedAt: null });
  if (!plan) throw new ApiError(404, 'Work plan not found');
  await assertCanManageExpense(plan, user);

  const baseSettings = await portalSettingsService.getEffectiveSettingsForUser(plan.sales_user || userId(user));
  const { template: expTpl } = await getEffectiveExpenseTemplateForUser(plan.sales_user || userId(user));
  const settings = mergeExpenseTemplateLimitsIntoPolicies(baseSettings, expTpl);

  // 4. Expense submission allowed back days window
  const windowDays = Math.max(1, Number(settings.expenseSubmissionWindowDays ?? 3));
  if (!isWpElevated(user) && !isExpenseAddWindowOpen(plan.plan_date, new Date(), windowDays)) {
    throw new ApiError(
      400,
      `Expenses can only be added within ${windowDays} ${windowDays === 1 ? 'day' : 'days'} from the work plan date. Earlier or later entries are not allowed.`,
    );
  }
  if (!isWpElevated(user) && body.expense_date) {
    const expDay = startOfDay(body.expense_date);
    const minDay = startOfDay(plan.plan_date);
    const maxDay = new Date(minDay);
    maxDay.setUTCDate(maxDay.getUTCDate() + (windowDays - 1));
    if (expDay < minDay || expDay > endOfDay(maxDay)) {
      throw new ApiError(
        400,
        `Expense date must be within ${windowDays} ${windowDays === 1 ? 'day' : 'days'} from the work plan date.`,
      );
    }
  }

  const visitId = await resolveExpenseVisit(planId, body.work_plan_visit || null);

  const expense = new WorkPlanExpense({
    work_plan: planId,
    sales_user: plan.sales_user || userId(user),
    work_plan_visit: visitId,
    status: 'draft',
    created_by: userId(user),
    updated_by: userId(user),
  });
  applyExpenseFields(expense, body, {
    isCreate: true,
    fuelRateTwoWheelerPerKm: settings.fuelRateTwoWheelerPerKm,
    fuelRateFourWheelerPerKm: settings.fuelRateFourWheelerPerKm,
  });
  const dailyLimit = Number(settings.dailyOutstationAllowanceLimit ?? 600);
  if (!isWpElevated(user) && dailyLimit > 0 && Number(expense.amount) > dailyLimit) {
    throw new ApiError(
      400,
      `Expense amount (₹${expense.amount}) exceeds your daily spending limit of ₹${dailyLimit}.`,
    );
  }
  const matchedRule = await assertExpenseTemplatePolicy(expense, plan.sales_user || userId(user), user);
  if (
    matchedRule &&
    matchedRule.input_type === 'mileage' &&
    !(expense.category === 'Travel' && (expense.sub_category === 'Private Bike' || expense.sub_category === 'Private Car'))
  ) {
    const rate = Number(matchedRule.rate_per_km || settings.fuelRateTwoWheelerPerKm || 3.5);
    const start = Number(expense.start_reading);
    const closing = Number(expense.closing_reading);
    if (
      expense.start_reading != null &&
      expense.closing_reading != null &&
      Number.isFinite(start) &&
      Number.isFinite(closing) &&
      closing >= start
    ) {
      expense.total_km = Math.round((closing - start) * 100) / 100;
      expense.rate_per_km = rate;
      expense.amount = Math.round(expense.total_km * rate * 100) / 100;
    } else if (expense.total_km != null && Number.isFinite(Number(expense.total_km)) && Number(expense.total_km) >= 0) {
      expense.rate_per_km = rate;
      expense.amount = Math.round(Number(expense.total_km) * rate * 100) / 100;
    }
  }
  if (
    matchedRule &&
    ['per_day', 'quantity'].includes(String(matchedRule.input_type || '')) &&
    matchedRule.auto_calculate !== false
  ) {
    const qty = Number(expense.quantity);
    const rate =
      !isWpElevated(user) && Number(matchedRule.unit_rate) > 0
        ? Number(matchedRule.unit_rate)
        : Number(expense.unit_rate ?? matchedRule.unit_rate ?? 0);
    if (Number.isFinite(qty) && qty >= 0 && Number.isFinite(rate) && rate > 0) {
      expense.unit_rate = rate;
      expense.amount = Math.round(qty * rate * 100) / 100;
    }
  }
  assertPrivateBikeExpense(expense, matchedRule);
  assertSalesExpenseReceipt(expense, user, settings.receiptRequiredThresholdAmount);
  await expense.save();

  await logActivity(
    user,
    planId,
    'created',
    `Expense created (${expense.category}, ${expense.amount})`,
  );
  return getWithVisits(planId);
}

async function updateExpense(planId, expenseId, body, user) {
  const { WorkPlan, WorkPlanExpense } = getModels();
  const plan = await WorkPlan.findOne({ _id: planId, deletedAt: null });
  if (!plan) throw new ApiError(404, 'Work plan not found');

  const expense = await WorkPlanExpense.findOne({
    _id: expenseId,
    work_plan: planId,
    deletedAt: null,
  });
  if (!expense) throw new ApiError(404, 'Expense not found');
  await assertCanEditExpense(expense, plan, user);

  const baseSettings = await portalSettingsService.getEffectiveSettingsForUser(plan.sales_user || userId(user));
  const { template: expTpl } = await getEffectiveExpenseTemplateForUser(plan.sales_user || userId(user));
  const settings = mergeExpenseTemplateLimitsIntoPolicies(baseSettings, expTpl);

  if (body.work_plan_visit !== undefined) {
    expense.work_plan_visit = await resolveExpenseVisit(
      planId,
      body.work_plan_visit || null,
    );
  }
  applyExpenseFields(expense, body, {
    isCreate: false,
    fuelRateTwoWheelerPerKm: settings.fuelRateTwoWheelerPerKm,
    fuelRateFourWheelerPerKm: settings.fuelRateFourWheelerPerKm,
  });

  if (expense.status === 'rejected') {
    expense.status = 'draft';
    expense.rejection_reason = undefined;
    expense.approved_by = undefined;
    expense.approved_at = undefined;
  }

  const dailyLimit = Number(settings.dailyOutstationAllowanceLimit ?? 600);
  if (!isWpElevated(user) && dailyLimit > 0 && Number(expense.amount) > dailyLimit) {
    throw new ApiError(
      400,
      `Expense amount (₹${expense.amount}) exceeds your daily spending limit of ₹${dailyLimit}.`,
    );
  }
  const matchedRule = await assertExpenseTemplatePolicy(expense, plan.sales_user || userId(user), user);
  if (
    matchedRule &&
    matchedRule.input_type === 'mileage' &&
    !(expense.category === 'Travel' && (expense.sub_category === 'Private Bike' || expense.sub_category === 'Private Car'))
  ) {
    const rate = Number(matchedRule.rate_per_km || settings.fuelRateTwoWheelerPerKm || 3.5);
    const start = Number(expense.start_reading);
    const closing = Number(expense.closing_reading);
    if (
      expense.start_reading != null &&
      expense.closing_reading != null &&
      Number.isFinite(start) &&
      Number.isFinite(closing) &&
      closing >= start
    ) {
      expense.total_km = Math.round((closing - start) * 100) / 100;
      expense.rate_per_km = rate;
      expense.amount = Math.round(expense.total_km * rate * 100) / 100;
    } else if (expense.total_km != null && Number.isFinite(Number(expense.total_km)) && Number(expense.total_km) >= 0) {
      expense.rate_per_km = rate;
      expense.amount = Math.round(Number(expense.total_km) * rate * 100) / 100;
    }
  }
  if (
    matchedRule &&
    ['per_day', 'quantity'].includes(String(matchedRule.input_type || '')) &&
    matchedRule.auto_calculate !== false
  ) {
    const qty = Number(expense.quantity);
    const rate =
      !isWpElevated(user) && Number(matchedRule.unit_rate) > 0
        ? Number(matchedRule.unit_rate)
        : Number(expense.unit_rate ?? matchedRule.unit_rate ?? 0);
    if (Number.isFinite(qty) && qty >= 0 && Number.isFinite(rate) && rate > 0) {
      expense.unit_rate = rate;
      expense.amount = Math.round(qty * rate * 100) / 100;
    }
  }
  assertPrivateBikeExpense(expense, matchedRule);
  assertSalesExpenseReceipt(expense, user, settings.receiptRequiredThresholdAmount);
  expense.updated_by = userId(user);
  await expense.save();

  await logActivity(
    user,
    planId,
    'updated',
    `Expense updated (${expense.category}, ${expense.amount})`,
  );
  return getWithVisits(planId);
}

async function removeExpense(planId, expenseId, user) {
  const { WorkPlan, WorkPlanExpense } = getModels();
  const plan = await WorkPlan.findOne({ _id: planId, deletedAt: null });
  if (!plan) throw new ApiError(404, 'Work plan not found');

  const expense = await WorkPlanExpense.findOne({
    _id: expenseId,
    work_plan: planId,
    deletedAt: null,
  });
  if (!expense) throw new ApiError(404, 'Expense not found');
  await assertCanManageExpense(plan, user);

  if (!isWpElevated(user) && !EDITABLE_EXPENSE_STATUSES.includes(expense.status)) {
    throw new ApiError(400, 'Only draft or rejected expenses can be deleted');
  }
  if (isWpElevated(user) && expense.status === 'approved') {
    throw new ApiError(400, 'Cannot delete an approved expense');
  }

  expense.deletedAt = new Date();
  expense.updated_by = userId(user);
  await expense.save();

  await logActivity(user, planId, 'deleted', `Expense deleted (${expense.category}, ${expense.amount})`);
  return getWithVisits(planId);
}

async function finalizeAndValidateExpense(expense, targetSalesUser, user, settings) {
  const dailyLimit = Number(settings.dailyOutstationAllowanceLimit ?? 600);
  if (!isWpElevated(user) && dailyLimit > 0 && Number(expense.amount) > dailyLimit) {
    throw new ApiError(
      400,
      `Expense amount (₹${expense.amount}) exceeds your daily spending limit of ₹${dailyLimit}.`,
    );
  }
  const matchedRule = await assertExpenseTemplatePolicy(expense, targetSalesUser, user);
  if (
    matchedRule &&
    matchedRule.input_type === 'mileage' &&
    !(expense.category === 'Travel' && (expense.sub_category === 'Private Bike' || expense.sub_category === 'Private Car'))
  ) {
    const rate = Number(matchedRule.rate_per_km || settings.fuelRateTwoWheelerPerKm || 3.5);
    const start = Number(expense.start_reading);
    const closing = Number(expense.closing_reading);
    if (
      expense.start_reading != null &&
      expense.closing_reading != null &&
      Number.isFinite(start) &&
      Number.isFinite(closing) &&
      closing >= start
    ) {
      expense.total_km = Math.round((closing - start) * 100) / 100;
      expense.rate_per_km = rate;
      expense.amount = Math.round(expense.total_km * rate * 100) / 100;
    } else if (expense.total_km != null && Number.isFinite(Number(expense.total_km)) && Number(expense.total_km) >= 0) {
      expense.rate_per_km = rate;
      expense.amount = Math.round(Number(expense.total_km) * rate * 100) / 100;
    }
  }
  if (
    matchedRule &&
    ['per_day', 'quantity'].includes(String(matchedRule.input_type || '')) &&
    matchedRule.auto_calculate !== false
  ) {
    const qty = Number(expense.quantity);
    const rate =
      !isWpElevated(user) && Number(matchedRule.unit_rate) > 0
        ? Number(matchedRule.unit_rate)
        : Number(expense.unit_rate ?? matchedRule.unit_rate ?? 0);
    if (Number.isFinite(qty) && qty >= 0 && Number.isFinite(rate) && rate > 0) {
      expense.unit_rate = rate;
      expense.amount = Math.round(qty * rate * 100) / 100;
    }
  }
  assertPrivateBikeExpense(expense, matchedRule);
  assertSalesExpenseReceipt(expense, user, settings.receiptRequiredThresholdAmount);
}

async function createDirectExpense(body, user) {
  const { WorkPlanExpense } = getModels();
  const actorId = userId(user);
  const requestedTarget = body.sales_user || body.user_id;
  const targetSalesUser = requestedTarget && isWpElevated(user) ? requestedTarget : actorId;
  if (!targetSalesUser) throw new ApiError(400, 'User identity is required');
  if (requestedTarget && String(requestedTarget) !== String(actorId)) {
    const allowed = await canAccessSalesUser(user, requestedTarget);
    if (!allowed) throw new ApiError(403, 'You do not have permission to add expense claims for this user');
  }

  const baseSettings = await portalSettingsService.getEffectiveSettingsForUser(targetSalesUser);
  const { template: expTpl } = await getEffectiveExpenseTemplateForUser(targetSalesUser);
  const settings = mergeExpenseTemplateLimitsIntoPolicies(baseSettings, expTpl);

  const windowDays = Math.max(1, Number(settings.expenseSubmissionWindowDays ?? 3));
  const expDay = startOfDay(body.expense_date || new Date());
  if (!isWpElevated(user)) {
    const todayStart = startOfDay(new Date());
    const minDay = new Date(todayStart);
    minDay.setUTCDate(minDay.getUTCDate() - (windowDays - 1));
    if (expDay < minDay || expDay > endOfDay(todayStart)) {
      throw new ApiError(
        400,
        `Direct expense date must be within the last ${windowDays} ${windowDays === 1 ? 'day' : 'days'} (up to today).`,
      );
    }
  }

  const desiredStatus = body.status === 'draft' || body.submit_immediately === false ? 'draft' : 'submitted';
  const expense = new WorkPlanExpense({
    work_plan: null,
    work_plan_visit: null,
    sales_user: asObjectId(targetSalesUser),
    status: desiredStatus,
    submitted_at: desiredStatus === 'submitted' ? new Date() : undefined,
    created_by: actorId,
  });
  applyExpenseFields(expense, body, {
    isCreate: true,
    fuelRateTwoWheelerPerKm: settings.fuelRateTwoWheelerPerKm,
    fuelRateFourWheelerPerKm: settings.fuelRateFourWheelerPerKm,
  });

  await finalizeAndValidateExpense(expense, targetSalesUser, user, settings);
  await expense.save();

  const populated = await WorkPlanExpense.findById(expense._id)
    .populate('sales_user', 'name email department')
    .populate('receipt_attachment')
    .populate('attachments')
    .lean();
  return populated;
}

async function updateDirectExpense(expenseId, body, user) {
  const { WorkPlanExpense } = getModels();
  const expense = await WorkPlanExpense.findOne({ _id: expenseId, deletedAt: null });
  if (!expense) throw new ApiError(404, 'Expense not found');
  if (expense.work_plan) {
    return updateExpense(String(expense.work_plan), expenseId, body, user);
  }
  const ownerId = String(expense.sales_user || '');
  const actorId = String(userId(user) || '');
  if (ownerId !== actorId) {
    const allowed = await canAccessSalesUser(user, ownerId);
    if (!allowed) throw new ApiError(403, 'Forbidden');
  }
  if (isWpElevated(user)) {
    if (expense.status === 'approved') throw new ApiError(400, 'Cannot edit an approved expense');
  } else if (!EDITABLE_EXPENSE_STATUSES.includes(expense.status)) {
    throw new ApiError(400, `Cannot edit an expense in status "${expense.status}"`);
  }

  const baseSettings = await portalSettingsService.getEffectiveSettingsForUser(ownerId || actorId);
  const { template: expTpl } = await getEffectiveExpenseTemplateForUser(ownerId || actorId);
  const settings = mergeExpenseTemplateLimitsIntoPolicies(baseSettings, expTpl);

  applyExpenseFields(expense, body, {
    isCreate: false,
    fuelRateTwoWheelerPerKm: settings.fuelRateTwoWheelerPerKm,
    fuelRateFourWheelerPerKm: settings.fuelRateFourWheelerPerKm,
  });
  if (expense.status === 'rejected') {
    expense.status = 'draft';
    expense.rejection_reason = undefined;
    expense.approved_by = undefined;
    expense.approved_at = undefined;
  }

  await finalizeAndValidateExpense(expense, ownerId || actorId, user, settings);
  expense.updated_by = actorId;
  await expense.save();

  return WorkPlanExpense.findById(expense._id)
    .populate('sales_user', 'name email department')
    .populate('receipt_attachment')
    .populate('attachments')
    .lean();
}

async function removeDirectExpense(expenseId, user) {
  const { WorkPlanExpense } = getModels();
  const expense = await WorkPlanExpense.findOne({ _id: expenseId, deletedAt: null });
  if (!expense) throw new ApiError(404, 'Expense not found');
  if (expense.work_plan) {
    return removeExpense(String(expense.work_plan), expenseId, user);
  }
  const ownerId = String(expense.sales_user || '');
  const actorId = String(userId(user) || '');
  if (ownerId !== actorId) {
    const allowed = await canAccessSalesUser(user, ownerId);
    if (!allowed) throw new ApiError(403, 'Forbidden');
  }
  if (!isWpElevated(user) && !EDITABLE_EXPENSE_STATUSES.includes(expense.status)) {
    throw new ApiError(400, 'Only draft or rejected expenses can be deleted');
  }
  if (isWpElevated(user) && expense.status === 'approved') {
    throw new ApiError(400, 'Cannot delete an approved expense');
  }
  expense.deletedAt = new Date();
  expense.updated_by = actorId;
  await expense.save();
  return { deleted: true, _id: String(expense._id) };
}

async function submitDirectExpense(expenseId, user) {
  const { WorkPlanExpense } = getModels();
  const expense = await WorkPlanExpense.findOne({ _id: expenseId, deletedAt: null });
  if (!expense) throw new ApiError(404, 'Expense not found');
  if (expense.work_plan) {
    return submitExpense(String(expense.work_plan), expenseId, user);
  }
  const ownerId = String(expense.sales_user || '');
  const actorId = String(userId(user) || '');
  if (ownerId !== actorId) {
    const allowed = await canAccessSalesUser(user, ownerId);
    if (!allowed) throw new ApiError(403, 'Forbidden');
  }
  if (!EDITABLE_EXPENSE_STATUSES.includes(expense.status)) {
    throw new ApiError(400, `Cannot submit an expense in status "${expense.status}"`);
  }
  const baseSettings = await portalSettingsService.getEffectiveSettingsForUser(ownerId || actorId);
  const { template: expTpl } = await getEffectiveExpenseTemplateForUser(ownerId || actorId);
  const settings = mergeExpenseTemplateLimitsIntoPolicies(baseSettings, expTpl);
  assertSalesExpenseReceipt(expense, user, settings.receiptRequiredThresholdAmount);

  expense.status = 'submitted';
  expense.submitted_at = new Date();
  expense.rejection_reason = undefined;
  expense.updated_by = actorId;
  await expense.save();
  return WorkPlanExpense.findById(expense._id)
    .populate('sales_user', 'name email department')
    .populate('receipt_attachment')
    .populate('attachments')
    .lean();
}

async function submitExpense(planId, expenseId, user) {
  const { WorkPlan, WorkPlanExpense } = getModels();
  const plan = await WorkPlan.findOne({ _id: planId, deletedAt: null });
  if (!plan) throw new ApiError(404, 'Work plan not found');
  await assertCanManageExpense(plan, user);

  const expense = await WorkPlanExpense.findOne({
    _id: expenseId,
    work_plan: planId,
    deletedAt: null,
  });
  if (!expense) throw new ApiError(404, 'Expense not found');
  if (!EDITABLE_EXPENSE_STATUSES.includes(expense.status)) {
    throw new ApiError(400, `Cannot submit an expense in status "${expense.status}"`);
  }

  expense.status = 'submitted';
  expense.rejection_reason = undefined;
  expense.updated_by = userId(user);
  await expense.save();

  await logActivity(
    user,
    planId,
    'submitted',
    `Expense submitted for approval (${expense.category}, ${expense.amount})`,
  );
  notifyExpenseSubmitted({
    planId,
    count: 1,
    totalAmount: expense.amount,
    actorUser: user,
  }).catch((err) => {
    console.error('[WorkPlanner] Error notifying expense submitted:', err);
  });
  return getWithVisits(planId);
}

async function approveExpense(planId, expenseId, body = {}, user) {
  let payload = body;
  let actor = user;
  if (!actor && payload && (payload._id || payload.id || payload.role)) {
    actor = payload;
    payload = {};
  }
  if (!isWpAdmin(actor) && !isWpManager(actor)) {
    throw new ApiError(403, 'Only managers and administrators can approve expenses');
  }
  const { WorkPlan, WorkPlanExpense } = getModels();
  const plan = await WorkPlan.findOne({ _id: planId, deletedAt: null });
  if (!plan) throw new ApiError(404, 'Work plan not found');

  const expense = await WorkPlanExpense.findOne({
    _id: expenseId,
    work_plan: planId,
    deletedAt: null,
  });
  if (!expense) throw new ApiError(404, 'Expense not found');
  if (expense.status === 'approved') {
    if (expense.settlement_status === 'settled') {
      throw new ApiError(400, 'Cannot modify approval of an expense that is already settled.');
    }
  } else if (expense.status !== 'submitted') {
    throw new ApiError(400, 'Only submitted expenses can be approved');
  }

  const effectiveSalesUserId = String(expense.sales_user || plan.sales_user || '');
  if (!isWpAdmin(actor) && effectiveSalesUserId && String(userId(actor)) === effectiveSalesUserId) {
    throw new ApiError(403, 'Segregation of Duties: You cannot approve your own expense claim');
  }

  const approvedAmt = payload?.approved_amount !== undefined && payload?.approved_amount !== null && payload?.approved_amount !== ''
    ? Number(payload.approved_amount)
    : expense.amount;

  if (isNaN(approvedAmt) || approvedAmt < 0) {
    throw new ApiError(400, 'Approved amount must be a non-negative number.');
  }

  expense.approved_amount = approvedAmt;
  expense.status = 'approved';
  expense.approved_by = userId(actor);
  expense.approved_at = new Date();
  expense.rejection_reason = undefined;
  if (payload?.remarks || payload?.manager_remarks) {
    expense.manager_remarks = String(payload.remarks || payload.manager_remarks).trim();
  }
  expense.updated_by = userId(actor);
  await expense.save();

  await logActivity(
    actor,
    planId,
    'approved',
    `Expense approved (${expense.category}, Claimed: ₹${expense.amount}, Approved: ₹${approvedAmt})`,
  );
  notifyExpenseApproved({
    planId,
    count: 1,
    totalAmount: approvedAmt,
    actorUser: actor,
  }).catch((err) => {
    console.error('[WorkPlanner] Error notifying expense approved:', err);
  });

  return getWithVisits(planId);
}

async function rejectExpense(planId, expenseId, body, user) {
  if (!isWpAdmin(user) && !isWpManager(user)) {
    throw new ApiError(403, 'Only managers and administrators can reject expenses');
  }
  const { WorkPlan, WorkPlanExpense } = getModels();
  const plan = await WorkPlan.findOne({ _id: planId, deletedAt: null });
  if (!plan) throw new ApiError(404, 'Work plan not found');

  const expense = await WorkPlanExpense.findOne({
    _id: expenseId,
    work_plan: planId,
    deletedAt: null,
  });
  if (!expense) throw new ApiError(404, 'Expense not found');
  if (expense.status !== 'submitted') {
    throw new ApiError(400, 'Only submitted expenses can be rejected');
  }

  const effectiveSalesUserId = String(expense.sales_user || plan.sales_user || '');
  if (!isWpAdmin(user) && effectiveSalesUserId && String(userId(user)) === effectiveSalesUserId) {
    throw new ApiError(403, 'Segregation of Duties: You cannot reject your own expense claim');
  }

  const rejectionReason = body.rejection_reason.trim();
  expense.status = 'rejected';
  expense.rejection_reason = rejectionReason;
  expense.manager_remarks = rejectionReason;
  expense.approved_by = userId(user);
  expense.approved_at = new Date();
  expense.updated_by = userId(user);

  if (!Array.isArray(expense.authority_remarks)) {
    expense.authority_remarks = [];
  }
  expense.authority_remarks.push({
    remark: rejectionReason,
    user: userId(user),
    user_name: user?.name || user?.email || 'Senior Authority',
    role: getUserRole(user),
    remark_type: 'objection',
    priority: 'high',
    status: 'pending_response',
    followup_remarks: [],
    created_at: new Date(),
  });
  await expense.save();

  await logActivity(
    user,
    planId,
    'rejected',
    `Expense rejected: ${expense.rejection_reason}`,
  );
  notifyExpenseRejected({
    planId,
    count: 1,
    totalAmount: expense.amount,
    reason: expense.rejection_reason,
    actorUser: user,
  }).catch((err) => {
    console.error('[WorkPlanner] Error notifying expense rejected:', err);
  });

  return getWithVisits(planId);
}

async function submitAllExpenses(planId, user) {
  const { WorkPlan, WorkPlanExpense } = getModels();
  const plan = await WorkPlan.findOne({ _id: planId, deletedAt: null });
  if (!plan) throw new ApiError(404, 'Work plan not found');
  await assertCanManageExpense(plan, user);

  const pendingExpenses = await WorkPlanExpense.find({
    work_plan: planId,
    deletedAt: null,
    status: { $in: [...EDITABLE_EXPENSE_STATUSES] },
  }).select('amount').lean();

  const totalAmount = pendingExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

  const result = await WorkPlanExpense.updateMany(
    {
      work_plan: planId,
      deletedAt: null,
      status: { $in: [...EDITABLE_EXPENSE_STATUSES] },
    },
    {
      $set: {
        status: 'submitted',
        updated_by: userId(user),
      },
      $unset: { rejection_reason: 1 },
    },
  );

  const count = result.modifiedCount || result.nModified || 0;
  if (count < 1) {
    throw new ApiError(400, 'No draft or rejected expenses to submit');
  }

  await logActivity(
    user,
    planId,
    'submitted',
    `All day expenses submitted for approval (${count})`,
  );
  notifyExpenseSubmitted({
    planId,
    count,
    totalAmount,
    actorUser: user,
  }).catch((err) => {
    console.error('[WorkPlanner] Error notifying all expenses submitted:', err);
  });
  return getWithVisits(planId);
}

async function approveAllExpenses(planId, user) {
  if (!isWpAdmin(user) && !isWpManager(user)) {
    throw new ApiError(403, 'Only managers and administrators can approve expenses');
  }
  const { WorkPlan, WorkPlanExpense } = getModels();
  const plan = await WorkPlan.findOne({ _id: planId, deletedAt: null });
  if (!plan) throw new ApiError(404, 'Work plan not found');

  const effectiveSalesUserId = String(plan.sales_user || '');
  if (!isWpAdmin(user) && effectiveSalesUserId && String(userId(user)) === effectiveSalesUserId) {
    throw new ApiError(403, 'Segregation of Duties: You cannot approve your own expense claim');
  }

  const submittedExpenses = await WorkPlanExpense.find({
    work_plan: planId,
    deletedAt: null,
    status: 'submitted',
  });

  const count = submittedExpenses.length;
  if (count < 1) {
    throw new ApiError(400, 'No submitted expenses to approve');
  }

  const now = new Date();
  let totalAmount = 0;
  for (const sc of submittedExpenses) {
    sc.status = 'approved';
    sc.approved_amount = sc.amount;
    sc.approved_by = userId(user);
    sc.approved_at = now;
    sc.rejection_reason = undefined;
    sc.updated_by = userId(user);
    await sc.save();
    totalAmount += Number(sc.amount) || 0;
  }

  await logActivity(
    user,
    planId,
    'approved',
    `All day expenses approved (${count})`,
  );
  notifyExpenseApproved({
    planId,
    count,
    totalAmount,
    actorUser: user,
  }).catch((err) => {
    console.error('[WorkPlanner] Error notifying all expenses approved:', err);
  });

  return getWithVisits(planId);
}

async function rejectAllExpenses(planId, body, user) {
  if (!isWpAdmin(user) && !isWpManager(user)) {
    throw new ApiError(403, 'Only managers and administrators can reject expenses');
  }
  const { WorkPlan, WorkPlanExpense } = getModels();
  const plan = await WorkPlan.findOne({ _id: planId, deletedAt: null });
  if (!plan) throw new ApiError(404, 'Work plan not found');

  const effectiveSalesUserId = String(plan.sales_user || '');
  if (!isWpAdmin(user) && effectiveSalesUserId && String(userId(user)) === effectiveSalesUserId) {
    throw new ApiError(403, 'Segregation of Duties: You cannot reject your own expense claim');
  }

  const reason = body.rejection_reason.trim();
  const submittedExpenses = await WorkPlanExpense.find({
    work_plan: planId,
    deletedAt: null,
    status: 'submitted',
  }).select('amount').lean();

  const totalAmount = submittedExpenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

  const result = await WorkPlanExpense.updateMany(
    {
      work_plan: planId,
      deletedAt: null,
      status: 'submitted',
    },
    {
      $set: {
        status: 'rejected',
        rejection_reason: reason,
        approved_by: userId(user),
        approved_at: new Date(),
        updated_by: userId(user),
      },
    },
  );

  const count = result.modifiedCount || result.nModified || 0;
  if (count < 1) {
    throw new ApiError(400, 'No submitted expenses to reject');
  }

  await logActivity(
    user,
    planId,
    'rejected',
    `All day expenses rejected (${count}): ${reason}`,
  );
  notifyExpenseRejected({
    planId,
    count,
    totalAmount,
    reason,
    actorUser: user,
  }).catch((err) => {
    console.error('[WorkPlanner] Error notifying all expenses rejected:', err);
  });

  return getWithVisits(planId);
}

async function loadWorks(planId) {
  const { WorkPlanWork } = getModels();
  const parsed = parseStandaloneId(planId);
  let filter;
  if (parsed) {
    const planDate = parsed.dateStr && parsed.dateStr !== 'nodate' ? startOfDay(parsed.dateStr) : null;
    filter = {
      sales_user: parsed.salesUserId,
      work_plan: null,
      deletedAt: null,
      ...(planDate ? { plan_date: { $gte: startOfDay(planDate), $lte: endOfDay(planDate) } } : {}),
    };
  } else if (!mongoose.Types.ObjectId.isValid(planId)) {
    return [];
  } else {
    filter = { work_plan: planId, deletedAt: null };
  }

  const rows = await WorkPlanWork.find(filter)
    .populate('created_by', 'name email')
    .populate('updated_by', 'name email')
    .sort({ sequence: 1 })
    .lean();
  return rows.map(toPlain);
}

async function renumberWorks(planId) {
  if (parseStandaloneId(planId) || !mongoose.Types.ObjectId.isValid(planId)) return;
  const { WorkPlanWork } = getModels();
  const works = await WorkPlanWork.find({ work_plan: planId, deletedAt: null })
    .sort({ sequence: 1 })
    .lean();
  for (let i = 0; i < works.length; i += 1) {
    await WorkPlanWork.updateOne(
      { _id: works[i]._id },
      { $set: { sequence: i + 1 } }
    );
  }
}

async function addStandaloneWork(body, user) {
  const { WorkPlan, WorkPlanWork } = getModels();

  let salesUserId = userId(user);
  if (body.sales_user || body.salesUserId) {
    const requestedUser = String(body.sales_user || body.salesUserId);
    if (requestedUser !== String(userId(user))) {
      if (!isWpElevated(user)) {
        throw new ApiError(403, 'Only managers or admins can plan tasks for other users');
      }
      if (!(await canAccessSalesUser(user, requestedUser))) {
        throw new ApiError(403, 'You can only plan tasks for yourself or your team members');
      }
      salesUserId = requestedUser;
    }
  }

  const rawDate = body.plan_date || body.planDate || new Date();
  const planDate = startOfDay(rawDate);
  const userRole = getUserRole(user);

  // Check if a work plan already exists for this sales user on that date
  const existingPlan = await WorkPlan.findOne({
    sales_user: salesUserId,
    plan_date: { $gte: planDate, $lte: endOfDay(rawDate) },
    deletedAt: null,
  });

  if (existingPlan) {
    const maxSeq = await WorkPlanWork.findOne({
      work_plan: existingPlan._id,
      deletedAt: null,
    })
      .sort({ sequence: -1 })
      .select('sequence')
      .lean();

    const sequence = body.sequence ? Number(body.sequence) : (maxSeq?.sequence || 0) + 1;

    const work = await WorkPlanWork.create({
      work_plan: existingPlan._id,
      sales_user: salesUserId,
      plan_date: planDate,
      sequence,
      title: (body.title || 'Task').trim(),
      description: body.description?.trim() || undefined,
      planned_start_time: toValidDate(body.planned_start_time, planDate),
      planned_end_time: toValidDate(body.planned_end_time, planDate),
      status: body.status || 'created',
      pending_remarks: body.pending_remarks?.trim() || undefined,
      in_progress_remarks: body.in_progress_remarks?.trim() || undefined,
      created_by: userId(user),
      created_by_role: userRole,
      updated_by: userId(user),
      updated_by_role: userRole,
    });

    if (existingPlan.status === 'rejected') {
      existingPlan.status = 'draft';
      existingPlan.rejection_reason = undefined;
      existingPlan.submitted_at = undefined;
      existingPlan.updated_by = userId(user);
      await existingPlan.save();
    }

    await renumberWorks(existingPlan._id);
    await logActivity(user, existingPlan._id, 'created', `Task added to work plan for ${planDate.toISOString().slice(0, 10)}`);

    return toPlain(work);
  }

  const maxSeq = await WorkPlanWork.findOne({
    sales_user: salesUserId,
    plan_date: { $gte: planDate, $lte: endOfDay(rawDate) },
    work_plan: null,
    deletedAt: null,
  })
    .sort({ sequence: -1 })
    .select('sequence')
    .lean();

  const sequence = body.sequence ? Number(body.sequence) : (maxSeq?.sequence || 0) + 1;

  const work = await WorkPlanWork.create({
    work_plan: null,
    sales_user: salesUserId,
    plan_date: planDate,
    sequence,
    title: (body.title || 'Task').trim(),
    description: body.description?.trim() || undefined,
    planned_start_time: toValidDate(body.planned_start_time, planDate),
    planned_end_time: toValidDate(body.planned_end_time, planDate),
    status: body.status || 'created',
    pending_remarks: body.pending_remarks?.trim() || undefined,
    in_progress_remarks: body.in_progress_remarks?.trim() || undefined,
    created_by: userId(user),
    created_by_role: userRole,
    updated_by: userId(user),
    updated_by_role: userRole,
  });

  await logActivity(user, salesUserId, 'created', `Standalone task created for ${planDate.toISOString().slice(0, 10)}`);

  return toPlain(work);
}

async function updateStandaloneWork(workId, body, user) {
  const { WorkPlanWork } = getModels();
  const work = await WorkPlanWork.findOne({ _id: workId, deletedAt: null });
  if (!work) throw new ApiError(404, 'Work task not found');

  const admin = isAdminDept(user);
  if (!admin && work.sales_user && String(work.sales_user) !== String(userId(user))) {
    if (!(await canAccessSalesUser(user, work.sales_user))) {
      throw new ApiError(403, 'You do not have permission to edit this task');
    }
  }

  const baseDate = work.plan_date || new Date();
  if (body.title !== undefined) work.title = body.title.trim();
  if (body.description !== undefined) work.description = body.description?.trim() || undefined;
  if (body.planned_start_time !== undefined) {
    work.planned_start_time = toValidDate(body.planned_start_time, baseDate);
  }
  if (body.planned_end_time !== undefined) {
    work.planned_end_time = toValidDate(body.planned_end_time, baseDate);
  }
  if (body.status !== undefined) {
    work.status = body.status;
  }
  if (body.completion_remarks !== undefined) {
    work.completion_remarks = body.completion_remarks?.trim() || undefined;
  } else if (body.outcome !== undefined) {
    work.completion_remarks = body.outcome?.trim() || undefined;
  }
  if (body.pending_remarks !== undefined) {
    work.pending_remarks = body.pending_remarks?.trim() || undefined;
  }
  if (body.in_progress_remarks !== undefined) {
    work.in_progress_remarks = body.in_progress_remarks?.trim() || undefined;
  }
  if (body.sequence !== undefined) work.sequence = Number(body.sequence);

  const rescheduleDateStr = body.rescheduled_date || body.rescheduledDate;
  if (rescheduleDateStr !== undefined) {
    work.rescheduled_date = rescheduleDateStr ? toValidDate(rescheduleDateStr, rescheduleDateStr) : undefined;
  }

  const appliedRemark = applyAuthorityRemarks(work, body, user);

  work.updated_by = userId(user);
  work.updated_by_role = getUserRole(user);

  await work.save();

  if (appliedRemark) {
    notifyAuthorityRemarkAdded({ planId: work.work_plan, workId: work._id, remarkText: appliedRemark, actorUser: user }).catch((err) => {
      console.error('[WorkPlanner] Error notifying authority remark added:', err);
    });
  }

  if (body.status === 'rescheduled' && rescheduleDateStr && body.auto_schedule !== false) {
    try {
      await addStandaloneWork({
        sales_user: work.sales_user,
        plan_date: rescheduleDateStr,
        title: work.title,
        description: work.description,
        manager_remarks: body.manager_remarks || work.manager_remarks,
        status: 'created',
      }, user);
    } catch (err) {
      console.error('Failed to auto-schedule standalone work to target date:', err);
    }
  }

  return toPlain(work);
}

async function removeStandaloneWork(workId, user) {
  const { WorkPlanWork } = getModels();
  const work = await WorkPlanWork.findOne({ _id: workId, deletedAt: null });
  if (!work) throw new ApiError(404, 'Work task not found');

  const admin = isAdminDept(user);
  const elevated = isWpElevated(user);
  const isManagerCreated = ['Manager', 'Admin', 'Super Admin', 'manager', 'admin', 'super_admin'].includes(
    String(work.created_by_role || '').trim()
  );
  if (!admin && !elevated && isManagerCreated) {
    throw new ApiError(403, 'Tasks created by a Manager cannot be removed by an Executive');
  }

  work.deletedAt = new Date();
  await work.save();
  return { success: true };
}

async function addWork(planId, body, user) {
  if (String(planId).startsWith('standalone_') || planId === 'standalone') {
    const parsed = parseStandaloneId(planId);
    const salesUserId = parsed?.salesUserId || body.sales_user || userId(user);
    const planDate = parsed?.dateStr && parsed.dateStr !== 'nodate' ? parsed.dateStr : body.plan_date;
    return addStandaloneWork({ ...body, sales_user: salesUserId, plan_date: planDate }, user);
  }

  const { WorkPlan, WorkPlanWork } = getModels();
  const plan = await WorkPlan.findOne({ _id: planId, deletedAt: null });
  if (!plan) throw new ApiError(404, 'Work plan not found');
  await assertCanEditVisits(plan, user);

  const maxSeq = await WorkPlanWork.findOne({ work_plan: planId, deletedAt: null })
    .sort({ sequence: -1 })
    .select('sequence')
    .lean();
  const sequence = body.sequence ? Number(body.sequence) : (maxSeq?.sequence || 0) + 1;
  const userRole = getUserRole(user);

  const existingWorkId = body._id || body.work_id || body.id;
  if (existingWorkId) {
    const existingWork = await WorkPlanWork.findOne({ _id: existingWorkId, deletedAt: null });
    if (existingWork) {
      if (existingWork.work_plan && String(existingWork.work_plan) !== String(planId)) {
        existingWork.previous_work_plan = existingWork.work_plan;
        existingWork.previous_plan_date = existingWork.plan_date;
        existingWork.previous_sequence = existingWork.sequence;
        existingWork.is_from_previous_plan = true;
      } else if (body.is_from_previous_plan) {
        existingWork.is_from_previous_plan = true;
        if (body.previous_work_plan) existingWork.previous_work_plan = body.previous_work_plan;
        if (body.previous_plan_date) existingWork.previous_plan_date = toValidDate(body.previous_plan_date, body.previous_plan_date);
        if (body.previous_sequence) existingWork.previous_sequence = Number(body.previous_sequence);
      }
      existingWork.work_plan = planId;
      existingWork.sales_user = plan.sales_user;
      existingWork.plan_date = plan.plan_date;
      existingWork.sequence = sequence;
      if (body.planned_start_time !== undefined) {
        existingWork.planned_start_time = toValidDate(body.planned_start_time, plan.plan_date);
      }
      if (body.planned_end_time !== undefined) {
        existingWork.planned_end_time = toValidDate(body.planned_end_time, plan.plan_date);
      }
      existingWork.updated_by = userId(user);
      existingWork.updated_by_role = userRole;
      await existingWork.save();

      if (plan.status === 'rejected') {
        plan.status = 'draft';
        plan.rejection_reason = undefined;
        plan.submitted_at = undefined;
        plan.updated_by = userId(user);
        await plan.save();
      }

      await renumberWorks(planId);
      await logActivity(user, planId, 'updated', `Work task reassigned (sequence ${sequence})`);
      return getWithVisits(planId);
    }
  }

  const createdWork = await WorkPlanWork.create({
    work_plan: planId,
    sales_user: plan.sales_user,
    plan_date: plan.plan_date,
    sequence,
    title: body.title.trim(),
    description: body.description?.trim() || undefined,
    planned_start_time: toValidDate(body.planned_start_time, plan.plan_date),
    planned_end_time: toValidDate(body.planned_end_time, plan.plan_date),
    status: body.status || 'created',
    is_from_previous_plan: Boolean(body.is_from_previous_plan),
    previous_work_plan: body.previous_work_plan || undefined,
    previous_plan_date: body.previous_plan_date ? toValidDate(body.previous_plan_date, body.previous_plan_date) : undefined,
    previous_sequence: body.previous_sequence ? Number(body.previous_sequence) : undefined,
    pending_remarks: body.pending_remarks?.trim() || undefined,
    in_progress_remarks: body.in_progress_remarks?.trim() || undefined,
    created_by: userId(user),
    created_by_role: userRole,
    updated_by: userId(user),
    updated_by_role: userRole,
  });

  if (plan.status === 'rejected') {
    plan.status = 'draft';
    plan.rejection_reason = undefined;
    plan.submitted_at = undefined;
    plan.updated_by = userId(user);
    await plan.save();
  }

  await renumberWorks(planId);
  await logActivity(user, planId, 'updated', `Work task added (sequence ${sequence})`);

  return getWithVisits(planId);
}

async function updateWork(planId, workId, body, user) {
  if (String(planId).startsWith('standalone_') || planId === 'standalone') {
    return updateStandaloneWork(workId, body, user);
  }

  const { WorkPlan, WorkPlanWork } = getModels();
  const plan = await WorkPlan.findOne({ _id: planId, deletedAt: null });
  if (!plan) throw new ApiError(404, 'Work plan not found');
  await assertCanEditVisits(plan, user);

  const work = await WorkPlanWork.findOne({ _id: workId, work_plan: planId, deletedAt: null });
  if (!work) throw new ApiError(404, 'Work task not found');
  if (String(work.status || '').toLowerCase() === 'completed') {
    throw new ApiError(400, 'Completed tasks cannot be edited');
  }

  if (body.title !== undefined) work.title = body.title.trim();
  if (body.description !== undefined) work.description = body.description?.trim() || undefined;
  if (body.planned_start_time !== undefined) {
    work.planned_start_time = toValidDate(body.planned_start_time, plan.plan_date);
  }
  if (body.planned_end_time !== undefined) {
    work.planned_end_time = toValidDate(body.planned_end_time, plan.plan_date);
  }
  if (body.status !== undefined) {
    work.status = body.status;
  }
  if (body.completion_remarks !== undefined) {
    work.completion_remarks = body.completion_remarks?.trim() || undefined;
  } else if (body.outcome !== undefined) {
    work.completion_remarks = body.outcome?.trim() || undefined;
  }
  if (body.pending_remarks !== undefined) {
    work.pending_remarks = body.pending_remarks?.trim() || undefined;
  }
  if (body.in_progress_remarks !== undefined) {
    work.in_progress_remarks = body.in_progress_remarks?.trim() || undefined;
  }
  if (body.sequence !== undefined) work.sequence = Number(body.sequence);

  const rescheduleDateStr = body.rescheduled_date || body.rescheduledDate;
  if (rescheduleDateStr !== undefined) {
    work.rescheduled_date = rescheduleDateStr ? toValidDate(rescheduleDateStr, rescheduleDateStr) : undefined;
  }

  const appliedRemark = applyAuthorityRemarks(work, body, user);

  work.updated_by = userId(user);
  work.updated_by_role = getUserRole(user);

  await work.save();

  if (appliedRemark) {
    notifyAuthorityRemarkAdded({ planId: work.work_plan, workId: work._id, remarkText: appliedRemark, actorUser: user }).catch((err) => {
      console.error('[WorkPlanner] Error notifying authority remark added:', err);
    });
  }

  if (body.status === 'rescheduled' && rescheduleDateStr && body.auto_schedule !== false) {
    try {
      await addStandaloneWork({
        sales_user: work.sales_user || plan.sales_user,
        plan_date: rescheduleDateStr,
        title: work.title,
        description: work.description,
        manager_remarks: body.manager_remarks || work.manager_remarks,
        status: 'created',
      }, user);
    } catch (err) {
      console.error('Failed to auto-schedule work to target date:', err);
    }
  }

  if (plan.status === 'rejected') {
    plan.status = 'draft';
    plan.rejection_reason = undefined;
    plan.submitted_at = undefined;
    plan.updated_by = userId(user);
    await plan.save();
  }

  await renumberWorks(planId);
  await logActivity(user, planId, 'updated', `Work task updated (sequence ${work.sequence})`);
  await maybeCompleteWorkPlan(planId, user);
  return getWithVisits(planId);
}

async function removeWork(planId, workId, user) {
  if (String(planId).startsWith('standalone_') || planId === 'standalone') {
    return removeStandaloneWork(workId, user);
  }

  const { WorkPlan, WorkPlanWork } = getModels();
  const plan = await WorkPlan.findOne({ _id: planId, deletedAt: null });
  if (!plan) throw new ApiError(404, 'Work plan not found');
  await assertCanEditVisits(plan, user);

  const work = await WorkPlanWork.findOne({ _id: workId, work_plan: planId, deletedAt: null });
  if (!work) throw new ApiError(404, 'Work task not found');
  if (String(work.status || '').toLowerCase() === 'completed') {
    throw new ApiError(400, 'Completed tasks cannot be deleted');
  }

  const admin = isAdminDept(user);
  const elevated = isWpElevated(user);
  const isManagerCreated = ['Manager', 'Admin', 'Super Admin', 'manager', 'admin', 'super_admin'].includes(
    String(work.created_by_role || '').trim()
  );
  if (!admin && !elevated && isManagerCreated) {
    throw new ApiError(403, 'Tasks created by a Manager cannot be removed by an Executive');
  }

  work.deletedAt = new Date();
  await work.save();

  // Restore linked Scratchpad notes back to active pending status
  try {
    const { UserNote } = getModels();
    if (UserNote) {
      await UserNote.updateMany(
        {
          $or: [
            { work_plan_item_id: work._id || workId },
            { work_plan: planId, type: { $in: ['task', 'general'] }, title: work.title },
          ],
          is_converted_to_work_plan: true,
        },
        {
          $set: {
            is_converted_to_work_plan: false,
            work_plan: null,
            work_plan_item_id: null,
            work_plan_date: null,
            converted_at: null,
          },
        }
      );
    }
  } catch (err) {
    logger.warn(`[workPlanner.service] Failed to restore notes for removed work ${workId}:`, err);
  }

  if (plan.status === 'rejected') {
    plan.status = 'draft';
    plan.rejection_reason = undefined;
    plan.submitted_at = undefined;
    plan.updated_by = userId(user);
    await plan.save();
  }

  await renumberWorks(planId);
  await logActivity(user, planId, 'updated', `Work task removed (ID: ${workId})`);
  return getWithVisits(planId);
}

async function rollbackWork(planId, workId, user) {
  if (String(planId).startsWith('standalone_') || planId === 'standalone') {
    throw new ApiError(400, 'Rollback is not supported for standalone work tasks');
  }

  const { WorkPlan, WorkPlanWork } = getModels();
  const plan = await WorkPlan.findOne({ _id: planId, deletedAt: null });
  if (!plan) throw new ApiError(404, 'Work plan not found');
  await assertCanEditVisits(plan, user);

  const work = await WorkPlanWork.findOne({ _id: workId, work_plan: planId, deletedAt: null });
  if (!work) throw new ApiError(404, 'Work task not found');
  if (String(work.status || '').toLowerCase() === 'completed') {
    throw new ApiError(400, 'Completed tasks cannot be deleted');
  }

  const admin = isAdminDept(user);
  const elevated = isWpElevated(user);
  const isManagerCreated = ['Manager', 'Admin', 'Super Admin', 'manager', 'admin', 'super_admin'].includes(
    String(work.created_by_role || '').trim()
  );
  if (!admin && !elevated && isManagerCreated) {
    throw new ApiError(403, 'Tasks created by a Manager cannot be rolled back by an Executive');
  }

  if (!work.is_from_previous_plan && !work.previous_work_plan) {
    throw new ApiError(400, 'This task was not rolled over from a previous plan and cannot be rolled back');
  }
  if (!['created', 'pending', 'in_progress'].includes(String(work.status || '').toLowerCase())) {
    throw new ApiError(400, 'Only created, pending, or in-progress tasks from a previous work plan can be rolled back');
  }

  let prevPlanId = work.previous_work_plan;
  let previousPlan = null;

  if (prevPlanId) {
    previousPlan = await WorkPlan.findOne({ _id: prevPlanId, deletedAt: null });
  }

  // Fallback: If previous_work_plan reference is missing, find earlier plan by sales_user and date
  if (!previousPlan && (work.previous_plan_date || work.plan_date)) {
    const targetDate = work.previous_plan_date || work.plan_date;
    previousPlan = await WorkPlan.findOne({
      sales_user: work.sales_user || plan.sales_user,
      plan_date: { $lte: targetDate, $lt: plan.plan_date },
      _id: { $ne: plan._id },
      deletedAt: null,
    }).sort({ plan_date: -1 });
  }

  if (!previousPlan) {
    throw new ApiError(404, 'Source work plan was not found or has been deleted');
  }

  // Compute sequence in previous plan
  const maxSeq = await WorkPlanWork.findOne({ work_plan: previousPlan._id, deletedAt: null })
    .sort({ sequence: -1 })
    .select('sequence')
    .lean();
  const newSequence = (maxSeq?.sequence || 0) + 1;

  // Restore task back to source plan
  work.work_plan = previousPlan._id;
  work.sales_user = previousPlan.sales_user;
  work.plan_date = previousPlan.plan_date;
  work.sequence = newSequence;
  work.is_from_previous_plan = false;
  work.previous_work_plan = null;
  work.previous_plan_date = null;
  work.previous_sequence = null;
  work.updated_by = userId(user);
  work.updated_by_role = getUserRole(user);
  await work.save();

  // Renumber works on current plan
  await renumberWorks(planId);
  // Renumber works on previous plan
  await renumberWorks(previousPlan._id);

  const prevDateStr = previousPlan.plan_date ? new Date(previousPlan.plan_date).toISOString().slice(0, 10) : 'previous plan';
  await logActivity(user, planId, 'updated', `Work task "${work.title}" rolled back to plan of ${prevDateStr}`);
  await logActivity(user, previousPlan._id, 'updated', `Work task "${work.title}" restored from rollover`);

  return getWithVisits(planId);
}

const DEFAULT_VISIT_QUESTIONS = [
  { _id: 'meeting_with_doctor', label: 'Meeting with doctor?', input_type: 'boolean', options: [], expected_answer: 'Yes', required: true, order: 0 },
  { _id: 'meeting_with_purchase', label: 'Meeting with purchase?', input_type: 'boolean', options: [], expected_answer: 'Yes', required: true, order: 1 },
  { _id: 'meeting_with_finance', label: 'Meeting with finance?', input_type: 'boolean', options: [], expected_answer: 'Yes', required: true, order: 2 },
  { _id: 'meeting_with_engineer', label: 'Meeting with engineer/technician?', input_type: 'boolean', options: [], expected_answer: 'Yes', required: true, order: 3 },
  { _id: 'new_product_introduced', label: 'New product introduced?', input_type: 'boolean', options: [], expected_answer: 'Yes', required: true, order: 4 },
  { _id: 'order_received', label: 'Order received?', input_type: 'boolean', options: [], expected_answer: 'Yes', required: true, order: 5 },
];

function sanitizeTemplateQuestions(raw = []) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((q) => q && String(q.label || '').trim())
    .map((q, idx) => ({
      ...(q._id && mongoose.Types.ObjectId.isValid(q._id) ? { _id: q._id } : {}),
      label: String(q.label).trim(),
      input_type: ['boolean', 'text', 'number', 'select', 'date'].includes(q.input_type)
        ? q.input_type
        : 'boolean',
      options: Array.isArray(q.options)
        ? q.options.map((o) => String(o).trim()).filter(Boolean)
        : [],
      expected_answer: q.expected_answer != null ? String(q.expected_answer).trim() : '',
      required: q.required !== false,
      order: q.order != null ? Number(q.order) : idx,
    }));
}

async function listVisitQuestionTemplates() {
  const { VisitQuestionTemplate } = getModels();
  return VisitQuestionTemplate.find({ is_active: { $ne: false } })
    .sort({ is_default: -1, updatedAt: -1 })
    .lean();
}

async function createVisitQuestionTemplate(payload = {}, currentUser) {
  const { VisitQuestionTemplate } = getModels();
  const name = String(payload.name || '').trim();
  if (!name) throw new ApiError(400, 'Template name is required');
  const questions = sanitizeTemplateQuestions(payload.questions);
  if (questions.length === 0) throw new ApiError(400, 'At least one question is required');

  if (payload.is_default) {
    await VisitQuestionTemplate.updateMany({ is_default: true }, { $set: { is_default: false } });
  }
  const doc = await VisitQuestionTemplate.create({
    name,
    description: String(payload.description || '').trim(),
    is_default: Boolean(payload.is_default),
    questions,
    created_by: userId(currentUser),
    updated_by: userId(currentUser),
  });
  return doc.toObject();
}

async function updateVisitQuestionTemplate(templateId, payload = {}, currentUser) {
  const { VisitQuestionTemplate } = getModels();
  const tid = asObjectId(templateId);
  if (!tid) throw new ApiError(400, 'Invalid template ID');
  const doc = await VisitQuestionTemplate.findById(tid);
  if (!doc || doc.is_active === false) throw new ApiError(404, 'Visit question template not found');

  if (payload.name !== undefined) {
    const name = String(payload.name).trim();
    if (!name) throw new ApiError(400, 'Template name cannot be empty');
    doc.name = name;
  }
  if (payload.description !== undefined) doc.description = String(payload.description || '').trim();
  if (Array.isArray(payload.questions)) {
    const questions = sanitizeTemplateQuestions(payload.questions);
    if (questions.length === 0) throw new ApiError(400, 'At least one question is required');
    doc.questions = questions;
  }
  if (payload.is_default !== undefined) {
    if (payload.is_default) {
      await VisitQuestionTemplate.updateMany({ _id: { $ne: tid }, is_default: true }, { $set: { is_default: false } });
    }
    doc.is_default = Boolean(payload.is_default);
  }
  doc.updated_by = userId(currentUser);
  await doc.save();
  return doc.toObject();
}

async function deleteVisitQuestionTemplate(templateId, currentUser) {
  const { VisitQuestionTemplate, UserWorkPlannerSettings } = getModels();
  const tid = asObjectId(templateId);
  if (!tid) throw new ApiError(400, 'Invalid template ID');
  await VisitQuestionTemplate.findByIdAndUpdate(tid, {
    $set: { is_active: false, is_default: false, updated_by: userId(currentUser) },
  });
  await UserWorkPlannerSettings.updateMany(
    { visit_question_template: tid },
    { $set: { visit_question_template: null } }
  );
  return { deleted: true, _id: String(tid) };
}

const VALID_EXPENSE_INPUT_TYPES = new Set(['amount', 'mileage', 'per_day', 'quantity']);
const VALID_EXPENSE_CUSTOM_FIELD_TYPES = new Set(['text', 'number', 'boolean', 'select', 'date']);
const VALID_EXPENSE_PAYMENT_MODES = new Set(['', 'Cash', 'UPI', 'Card', 'Bank Transfer', 'Company Card']);

function sanitizeExpenseTemplateRules(rules = []) {
  if (!Array.isArray(rules)) return [];
  return rules
    .filter((r) => r && String(r.label || '').trim())
    .map((r, idx) => {
      const cat = String(r.category || '').trim() || 'Travel';
      const subCats = Array.isArray(r.sub_categories)
        ? r.sub_categories.map((s) => String(s || '').trim()).filter(Boolean)
        : String(r.sub_category || '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
      const customFields = Array.isArray(r.custom_fields)
        ? r.custom_fields
            .filter((f) => f && String(f.label || '').trim())
            .map((f) => ({
              label: String(f.label).trim(),
              input_type: VALID_EXPENSE_CUSTOM_FIELD_TYPES.has(String(f.input_type))
                ? String(f.input_type)
                : 'text',
              options: Array.isArray(f.options)
                ? f.options.map((o) => String(o || '').trim()).filter(Boolean)
                : [],
              example: String(f.example || '').trim(),
              required: Boolean(f.required),
            }))
        : [];
      return {
        label: String(r.label).trim(),
        expense_type: String(r.expense_type || 'Reimbursement').trim() || 'Reimbursement',
        category: cat,
        sub_category: String(r.sub_category || subCats[0] || '').trim(),
        sub_categories: subCats,
        input_type: VALID_EXPENSE_INPUT_TYPES.has(String(r.input_type))
          ? String(r.input_type)
          : 'amount',
        mileage_input_type: ['meter_reading', 'direct_km', 'both'].includes(String(r.mileage_input_type))
          ? String(r.mileage_input_type)
          : 'meter_reading',
        example: String(r.example || '').trim(),
        custom_fields: customFields,
        max_amount: Math.max(0, Number(r.max_amount) || 0),
        rate_per_km: Math.max(0, Number(r.rate_per_km) || 0),
        unit_rate: Math.max(0, Number(r.unit_rate) || 0),
        auto_calculate: r.auto_calculate !== false,
        default_payment_mode: VALID_EXPENSE_PAYMENT_MODES.has(String(r.default_payment_mode || ''))
          ? String(r.default_payment_mode || '')
          : '',
        receipt_required: Boolean(r.receipt_required),
        notes: String(r.notes || '').trim(),
        order: Number.isFinite(Number(r.order)) ? Number(r.order) : idx,
      };
    });
}

async function listExpenseTemplates() {
  const { ExpenseTemplate } = getModels();
  return ExpenseTemplate.find({ is_active: { $ne: false } })
    .sort({ is_default: -1, updatedAt: -1 })
    .lean();
}

async function createExpenseTemplate(payload = {}, currentUser) {
  const { ExpenseTemplate } = getModels();
  const name = String(payload.name || '').trim();
  if (!name) throw new ApiError(400, 'Template name is required');
  const rules = sanitizeExpenseTemplateRules(payload.rules);
  if (rules.length === 0) throw new ApiError(400, 'At least one expense rule is required');

  if (payload.is_default) {
    await ExpenseTemplate.updateMany({ is_default: true }, { $set: { is_default: false } });
  }
  const doc = await ExpenseTemplate.create({
    name,
    description: String(payload.description || '').trim(),
    is_default: Boolean(payload.is_default),
    daily_outstation_limit: payload.daily_outstation_limit !== undefined ? Math.max(0, Number(payload.daily_outstation_limit) || 0) : 600,
    fuel_rate_two_wheeler_per_km: payload.fuel_rate_two_wheeler_per_km !== undefined ? Math.max(0, Number(payload.fuel_rate_two_wheeler_per_km) || 0) : 3.5,
    fuel_rate_four_wheeler_per_km: payload.fuel_rate_four_wheeler_per_km !== undefined ? Math.max(0, Number(payload.fuel_rate_four_wheeler_per_km) || 0) : 6.0,
    receipt_required_threshold_amount: payload.receipt_required_threshold_amount !== undefined ? Math.max(0, Number(payload.receipt_required_threshold_amount) || 0) : 200,
    expense_submission_window_days: payload.expense_submission_window_days !== undefined ? Math.max(0, Number(payload.expense_submission_window_days) || 0) : 3,
    two_level_approval_required: Boolean(payload.two_level_approval_required),
    rules,
    created_by: userId(currentUser),
    updated_by: userId(currentUser),
  });
  return doc.toObject();
}

async function updateExpenseTemplate(templateId, payload = {}, currentUser) {
  const { ExpenseTemplate } = getModels();
  const tid = asObjectId(templateId);
  if (!tid) throw new ApiError(400, 'Invalid template ID');
  const doc = await ExpenseTemplate.findById(tid);
  if (!doc || doc.is_active === false) throw new ApiError(404, 'Expense template not found');

  if (payload.name !== undefined) {
    const name = String(payload.name).trim();
    if (!name) throw new ApiError(400, 'Template name cannot be empty');
    doc.name = name;
  }
  if (payload.description !== undefined) doc.description = String(payload.description || '').trim();
  if (Array.isArray(payload.rules)) {
    const rules = sanitizeExpenseTemplateRules(payload.rules);
    if (rules.length === 0) throw new ApiError(400, 'At least one expense rule is required');
    doc.rules = rules;
  }
  if (payload.is_default !== undefined) {
    if (payload.is_default) {
      await ExpenseTemplate.updateMany({ _id: { $ne: tid }, is_default: true }, { $set: { is_default: false } });
    }
    doc.is_default = Boolean(payload.is_default);
  }
  if (payload.daily_outstation_limit !== undefined) doc.daily_outstation_limit = Math.max(0, Number(payload.daily_outstation_limit) || 0);
  if (payload.fuel_rate_two_wheeler_per_km !== undefined) doc.fuel_rate_two_wheeler_per_km = Math.max(0, Number(payload.fuel_rate_two_wheeler_per_km) || 0);
  if (payload.fuel_rate_four_wheeler_per_km !== undefined) doc.fuel_rate_four_wheeler_per_km = Math.max(0, Number(payload.fuel_rate_four_wheeler_per_km) || 0);
  if (payload.receipt_required_threshold_amount !== undefined) doc.receipt_required_threshold_amount = Math.max(0, Number(payload.receipt_required_threshold_amount) || 0);
  if (payload.expense_submission_window_days !== undefined) doc.expense_submission_window_days = Math.max(0, Number(payload.expense_submission_window_days) || 0);
  if (payload.two_level_approval_required !== undefined) doc.two_level_approval_required = Boolean(payload.two_level_approval_required);
  doc.updated_by = userId(currentUser);
  await doc.save();
  return doc.toObject();
}

async function deleteExpenseTemplate(templateId, currentUser) {
  const { ExpenseTemplate, UserWorkPlannerSettings } = getModels();
  const tid = asObjectId(templateId);
  if (!tid) throw new ApiError(400, 'Invalid template ID');
  await ExpenseTemplate.findByIdAndUpdate(tid, {
    $set: { is_active: false, is_default: false, updated_by: userId(currentUser) },
  });
  await UserWorkPlannerSettings.updateMany(
    { expense_template: tid },
    { $set: { expense_template: null } }
  );
  return { deleted: true, _id: String(tid) };
}

function mergeExpenseTemplateLimitsIntoPolicies(basePolicies = {}, expenseTemplate = null) {
  if (!expenseTemplate) return basePolicies;
  return {
    ...basePolicies,
    ...(expenseTemplate.daily_outstation_limit !== undefined
      ? { dailyOutstationAllowanceLimit: Number(expenseTemplate.daily_outstation_limit) }
      : {}),
    ...(expenseTemplate.fuel_rate_two_wheeler_per_km !== undefined
      ? { fuelRateTwoWheelerPerKm: Number(expenseTemplate.fuel_rate_two_wheeler_per_km) }
      : {}),
    ...(expenseTemplate.fuel_rate_four_wheeler_per_km !== undefined
      ? { fuelRateFourWheelerPerKm: Number(expenseTemplate.fuel_rate_four_wheeler_per_km) }
      : {}),
    ...(expenseTemplate.receipt_required_threshold_amount !== undefined
      ? { receiptRequiredThresholdAmount: Number(expenseTemplate.receipt_required_threshold_amount) }
      : {}),
    ...(expenseTemplate.expense_submission_window_days !== undefined
      ? { expenseSubmissionWindowDays: Number(expenseTemplate.expense_submission_window_days) }
      : {}),
    ...(expenseTemplate.two_level_approval_required !== undefined
      ? { twoLevelApprovalRequired: Boolean(expenseTemplate.two_level_approval_required) }
      : {}),
  };
}

async function getEffectiveExpenseTemplateForUser(targetUserId) {
  const { UserWorkPlannerSettings, ExpenseTemplate } = getModels();
  const uid = asObjectId(targetUserId);
  if (!uid || !ExpenseTemplate) return { template: null, rules: [] };
  const settings = await UserWorkPlannerSettings.findOne({ user: uid })
    .populate('expense_template')
    .lean();
  const tpl =
    settings?.expense_template && settings.expense_template.is_active !== false
      ? settings.expense_template
      : await ExpenseTemplate.findOne({ is_default: true, is_active: { $ne: false } }).lean();
  return {
    template: tpl || null,
    rules: Array.isArray(tpl?.rules) ? tpl.rules : [],
  };
}

async function findMatchedExpenseRuleForUser(expense, targetUserId) {
  const { rules } = await getEffectiveExpenseTemplateForUser(targetUserId);
  if (!rules.length) return null;
  const cat = String(expense.category || '');
  const sub = String(expense.sub_category || '').toLowerCase();
  return (
    rules.find(
      (r) =>
        r.category === cat &&
        sub &&
        ((Array.isArray(r.sub_categories) &&
          r.sub_categories.some((s) => String(s || '').toLowerCase() === sub)) ||
          (r.sub_category && String(r.sub_category).toLowerCase() === sub))
    ) ||
    rules.find((r) => r.category === cat) ||
    null
  );
}

async function assertExpenseTemplatePolicy(expense, targetUserId, currentUser) {
  const matched = await findMatchedExpenseRuleForUser(expense, targetUserId);
  if (isWpElevated(currentUser) || isAdminDept(currentUser)) return matched;
  if (!matched) return null;
  const cat = String(expense.category || '');

  if (Number(matched.max_amount) > 0 && Number(expense.amount) > Number(matched.max_amount)) {
    throw new ApiError(
      400,
      `Expense amount (₹${expense.amount}) exceeds your Expense Template limit of ₹${matched.max_amount} for ${matched.label || cat}.`
    );
  }
  const hasReceipt =
    Boolean(expense.receipt_attachment) ||
    (Array.isArray(expense.attachments) && expense.attachments.length > 0);
  if (matched.receipt_required && !hasReceipt) {
    throw new ApiError(
      400,
      `Receipt attachment is required for ${matched.label || cat} per your Expense Template.`
    );
  }
  if (Array.isArray(matched.custom_fields)) {
    const provided = Array.isArray(expense.custom_field_values) ? expense.custom_field_values : [];
    for (const cf of matched.custom_fields) {
      if (!cf.required) continue;
      const found = provided.find(
        (p) =>
          (cf._id && String(p.field_id) === String(cf._id)) ||
          String(p.label || '').toLowerCase() === String(cf.label || '').toLowerCase()
      );
      const val = found?.value;
      const empty =
        val === undefined || val === null || (typeof val === 'string' && !val.trim());
      if (empty) {
        throw new ApiError(400, `${cf.label} is required for ${matched.label || cat}`);
      }
    }
  }
  return matched;
}

async function getUserSettings(targetUserId, currentUser) {
  const { UserWorkPlannerSettings, VisitQuestionTemplate, ExpenseTemplate } = getModels();
  const uid = asObjectId(targetUserId);
  if (!uid) {
    throw new ApiError(400, 'Invalid user ID');
  }
  const isSelf = String(targetUserId) === String(userId(currentUser));
  if (!isSelf && !(await canAccessSalesUser(currentUser, targetUserId))) {
    throw new ApiError(403, 'You do not have access to this user\'s settings');
  }

  let settings = await UserWorkPlannerSettings.findOne({ user: uid })
    .populate('assigned_manager', 'name email department')
    .populate('plan_type_settings.assigned_manager', 'name email department')
    .populate('visit_question_template')
    .populate('expense_template')
    .lean();

  const effectivePolicies = await portalSettingsService.getEffectiveSettingsForUser(targetUserId);
  const assignedTemplate =
    settings?.visit_question_template && settings.visit_question_template.is_active !== false
      ? settings.visit_question_template
      : await VisitQuestionTemplate.findOne({ is_default: true, is_active: { $ne: false } }).lean();
  const effectiveVisitQuestions =
    Array.isArray(assignedTemplate?.questions) && assignedTemplate.questions.length > 0
      ? assignedTemplate.questions
      : DEFAULT_VISIT_QUESTIONS;

  const assignedExpenseTemplate =
    settings?.expense_template && settings.expense_template.is_active !== false
      ? settings.expense_template
      : ExpenseTemplate
        ? await ExpenseTemplate.findOne({ is_default: true, is_active: { $ne: false } }).lean()
        : null;
  const effectiveExpenseRules = Array.isArray(assignedExpenseTemplate?.rules)
    ? assignedExpenseTemplate.rules
    : [];
  const mergedEffectivePolicies = mergeExpenseTemplateLimitsIntoPolicies(
    effectivePolicies,
    assignedExpenseTemplate
  );

  if (!settings) {
    return {
      userId: String(targetUserId),
      assignedManagerId: '',
      assignedManagerName: '',
      assignedManagerEmail: '',
      ccEmails: [],
      planTypeSettings: {},
      customWorkTemplates: [],
      visitQuestionTemplateId: assignedTemplate?._id ? String(assignedTemplate._id) : '',
      visitQuestionTemplate: assignedTemplate || null,
      effectiveVisitQuestions,
      expenseTemplateId: assignedExpenseTemplate?._id ? String(assignedExpenseTemplate._id) : '',
      expenseTemplate: assignedExpenseTemplate || null,
      effectiveExpenseRules,
      useCustomPolicies: false,
      policyOverrides: {},
      effectivePolicies: mergedEffectivePolicies,
    };
  }

  const managerObj = settings.assigned_manager || {};
  const planTypeSettingsObj = {};
  if (Array.isArray(settings.plan_type_settings)) {
    settings.plan_type_settings.forEach((pts) => {
      if (pts && pts.plan_type) {
        const mgr = pts.assigned_manager || {};
        planTypeSettingsObj[pts.plan_type] = {
          plan_type: pts.plan_type,
          assignedManagerId: mgr._id ? String(mgr._id) : (pts.assigned_manager ? String(pts.assigned_manager) : ''),
          assignedManagerName: mgr.name || '',
          assignedManagerEmail: mgr.email || '',
          ccEmails: Array.isArray(pts.cc_emails) ? pts.cc_emails : [],
        };
      }
    });
  }

  return {
    userId: String(settings.user),
    assignedManagerId: managerObj._id ? String(managerObj._id) : (settings.assigned_manager ? String(settings.assigned_manager) : ''),
    assignedManagerName: managerObj.name || '',
    assignedManagerEmail: managerObj.email || '',
    ccEmails: settings.cc_emails || [],
    planTypeSettings: planTypeSettingsObj,
    customWorkTemplates: (settings.custom_work_templates || []).map((t) => ({
      id: String(t._id || t.id),
      title: t.title,
      description: t.description || '',
      planned_start_time: t.planned_start_time || '',
      planned_end_time: t.planned_end_time || '',
      work_type: t.work_type || 'default',
    })),
    useCustomPolicies: Boolean(settings.use_custom_policies),
    policyOverrides: settings.policy_overrides || {},
    effectivePolicies: mergedEffectivePolicies,
    visitQuestionTemplateId: assignedTemplate?._id ? String(assignedTemplate._id) : '',
    visitQuestionTemplate: assignedTemplate || null,
    effectiveVisitQuestions,
    expenseTemplateId: assignedExpenseTemplate?._id ? String(assignedExpenseTemplate._id) : '',
    expenseTemplate: assignedExpenseTemplate || null,
    effectiveExpenseRules,
    updatedAt: settings.updatedAt,
  };
}

async function updateUserSettings(targetUserId, payload, currentUser) {
  const { UserWorkPlannerSettings } = getModels();
  const uid = asObjectId(targetUserId);
  if (!uid) {
    throw new ApiError(400, 'Invalid user ID');
  }
  if (!isWpElevated(currentUser)) {
    throw new ApiError(403, 'Only managers or admins can update user settings');
  }
  if (!(await canAccessSalesUser(currentUser, targetUserId))) {
    throw new ApiError(403, 'You can only update settings for your team members');
  }

  const updateFields = {
    user: uid,
    updated_by: userId(currentUser),
  };

  if (payload.assignedManagerId !== undefined) {
    updateFields.assigned_manager = payload.assignedManagerId ? asObjectId(payload.assignedManagerId) : null;
  }
  if (Array.isArray(payload.ccEmails)) {
    updateFields.cc_emails = payload.ccEmails.map((e) => String(e).trim().toLowerCase()).filter(Boolean);
  }
  if (payload.planTypeSettings && typeof payload.planTypeSettings === 'object') {
    const ptsList = [];
    Object.entries(payload.planTypeSettings).forEach(([planType, pts]) => {
      if (pts && typeof pts === 'object') {
        ptsList.push({
          plan_type: planType,
          assigned_manager: pts.assignedManagerId ? asObjectId(pts.assignedManagerId) : null,
          cc_emails: Array.isArray(pts.ccEmails) ? pts.ccEmails.map((e) => String(e).trim().toLowerCase()).filter(Boolean) : [],
        });
      }
    });
    updateFields.plan_type_settings = ptsList;
  }

  if (Array.isArray(payload.customWorkTemplates)) {
    updateFields.custom_work_templates = payload.customWorkTemplates.map((t) => ({
      title: String(t.title || '').trim(),
      description: String(t.description || '').trim(),
      planned_start_time: String(t.planned_start_time || '').trim(),
      planned_end_time: String(t.planned_end_time || '').trim(),
      work_type: t.work_type === 'optional' ? 'optional' : 'default',
    }));
  }

  if (payload.useCustomPolicies !== undefined) {
    updateFields.use_custom_policies = Boolean(payload.useCustomPolicies);
  }
  if (payload.visitQuestionTemplateId !== undefined) {
    updateFields.visit_question_template = payload.visitQuestionTemplateId
      ? asObjectId(payload.visitQuestionTemplateId) || null
      : null;
  }
  if (payload.expenseTemplateId !== undefined) {
    updateFields.expense_template = payload.expenseTemplateId
      ? asObjectId(payload.expenseTemplateId) || null
      : null;
  }
  if (payload.policyOverrides && typeof payload.policyOverrides === 'object') {
    const cleanOverrides = {};
    for (const key of portalSettingsService.POLICY_OVERRIDE_KEYS) {
      if (key in payload.policyOverrides) {
        const val = payload.policyOverrides[key];
        cleanOverrides[key] = val === undefined ? null : val;
      }
    }
    updateFields.policy_overrides = cleanOverrides;
  }

  await UserWorkPlannerSettings.findOneAndUpdate(
    { user: uid },
    { $set: updateFields, $setOnInsert: { created_by: userId(currentUser) } },
    { new: true, upsert: true }
  );

  await logActivity(currentUser, targetUserId, 'updated_user_settings', `Updated Work Planner settings for user ${targetUserId}`);

  return getUserSettings(targetUserId, currentUser);
}

async function getEligibleManagers(user) {
  const { User } = getModels();
  const allActiveUsers = await User.find({ is_active: { $ne: false } })
    .select('_id name email department roles role_codes portals')
    .lean();

  return allActiveUsers
    .filter((u) => {
      if (!u.email) return false;
      if (
        u.department === 'super_admin' ||
        (Array.isArray(u.role_codes) && u.role_codes.includes('super_admin')) ||
        (Array.isArray(u.roles) && u.roles.includes('super_admin'))
      ) {
        return true;
      }
      if (['admin', 'manager', 'coordinator', 'super_admin'].includes(String(u.wp_role || '').toLowerCase().trim())) {
        return true;
      }
      if (Array.isArray(u.portals)) {
        const wpPortal = u.portals.find(
          (p) =>
            p &&
            ['work_planner'].includes(
              String(p.portal_code || p.code || p.portal || '').toLowerCase()
            )
        );
        if (wpPortal) {
          const roles = (Array.isArray(wpPortal.access_roles)
            ? wpPortal.access_roles
            : wpPortal.access_role
              ? [wpPortal.access_role]
              : []
          ).map((r) => String(r).toLowerCase().trim());
          return roles.some((r) =>
            ['coordinator', 'manager', 'admin', 'super_admin'].includes(r)
          );
        }
      }
      return false;
    })
    .map((u) => {
      let wpRole = 'Executive';
      if (
        u.department === 'super_admin' ||
        (Array.isArray(u.role_codes) && u.role_codes.includes('super_admin')) ||
        (Array.isArray(u.roles) && u.roles.includes('super_admin'))
      ) {
        wpRole = 'Admin';
      } else if (u.wp_role === 'admin' || u.wp_role === 'super_admin') {
        wpRole = 'Admin';
      } else if (u.wp_role === 'manager') {
        wpRole = 'Manager';
      } else if (u.wp_role === 'coordinator') {
        wpRole = 'Coordinator';
      } else if (Array.isArray(u.portals)) {
        const wpPortal = u.portals.find(
          (p) =>
            p &&
            ['work_planner'].includes(
              String(p.portal_code || p.code || p.portal || '').toLowerCase()
            )
        );
        if (wpPortal) {
          const roles = (Array.isArray(wpPortal.access_roles)
            ? wpPortal.access_roles
            : wpPortal.access_role
              ? [wpPortal.access_role]
              : []
          ).map((r) => String(r).toLowerCase().trim());
          if (roles.includes('admin') || roles.includes('super_admin')) {
            wpRole = 'Admin';
          } else if (roles.includes('manager')) {
            wpRole = 'Manager';
          } else if (roles.includes('coordinator')) {
            wpRole = 'Coordinator';
          }
        }
      }
      return {
        _id: String(u._id),
        id: String(u._id),
        name: u.name || u.email.split('@')[0],
        email: u.email,
        department:
          typeof u.department === 'object'
            ? u.department?.name || ''
            : u.department || '',
        portals: u.portals || [],
        wp_role: wpRole.toLowerCase(),
        roleBadge: wpRole === 'Admin' ? 'Portal Admin' : wpRole === 'Coordinator' ? 'Portal Coordinator' : 'Portal Manager',
      };
    });
}

async function addWorkPlanAuthorityRemark(id, body, user) {
  if (!isWpElevated(user)) {
    throw new ApiError(403, 'Only higher authorities can add authority remarks');
  }
  return update(id, body, user);
}

async function addVisitAuthorityRemark(planId, visitId, body, user) {
  if (!isWpElevated(user)) {
    throw new ApiError(403, 'Only higher authorities can add authority remarks');
  }
  return updateVisit(planId, visitId, body, user);
}

async function addWorkAuthorityRemark(planId, workId, body, user) {
  if (!isWpElevated(user)) {
    throw new ApiError(403, 'Only higher authorities can add authority remarks');
  }
  return updateWork(planId, workId, body, user);
}

async function addExpenseAuthorityRemark(planId, expenseId, body, user) {
  if (!isWpElevated(user)) {
    throw new ApiError(403, 'Only higher authorities can add authority remarks');
  }
  const { WorkPlan, WorkPlanExpense } = getModels();
  const plan = await WorkPlan.findOne({ _id: planId, deletedAt: null });
  if (!plan) throw new ApiError(404, 'Work plan not found');

  const expense = await WorkPlanExpense.findOne({
    _id: expenseId,
    work_plan: planId,
    deletedAt: null,
  });
  if (!expense) throw new ApiError(404, 'Expense claim not found');

  const appliedRemark = applyAuthorityRemarks(expense, body, user);
  expense.updated_by = userId(user);
  await expense.save();

  if (appliedRemark) {
    notifyAuthorityRemarkAdded({
      planId: plan._id,
      expenseId: expense._id,
      remarkText: appliedRemark,
      actorUser: user,
    }).catch((err) => {
      console.warn('[workPlannerAutoNotification] Error in notifyAuthorityRemarkAdded (expense):', err.message);
    });
  }

  await logActivity(
    user,
    planId,
    'updated',
    `Senior remark added to expense (${expense.category}, ₹${expense.amount || 0})`
  );

  return getWithVisits(planId);
}

async function getWorkPlanDraft(query, user) {
  const { WorkPlanDraft } = getModels();
  let salesUserId = userId(user);
  if (query.sales_user && String(query.sales_user) !== String(userId(user))) {
    if (isWpElevated(user)) {
      salesUserId = query.sales_user;
    }
  }
  if (!query.plan_date) return null;
  const planDate = startOfDay(query.plan_date);
  const draft = await WorkPlanDraft.findOne({
    sales_user: salesUserId,
    plan_date: { $gte: planDate, $lte: endOfDay(query.plan_date) },
  }).lean();
  return draft;
}

async function saveWorkPlanDraft(body, user) {
  const { WorkPlanDraft } = getModels();
  let salesUserId = userId(user);
  if (body.sales_user && String(body.sales_user) !== String(userId(user))) {
    if (isWpElevated(user)) {
      salesUserId = body.sales_user;
    }
  }
  if (!body.plan_date) {
    throw new ApiError(400, 'plan_date is required to save a draft');
  }
  const planDate = startOfDay(body.plan_date);

  const updateDoc = {
    sales_user: salesUserId,
    plan_date: planDate,
    plan_type: body.plan_type || undefined,
    remarks: body.remarks !== undefined ? body.remarks : undefined,
    location: body.location !== undefined ? body.location : undefined,
    country_id: (body.country_id && mongoose.Types.ObjectId.isValid(body.country_id)) ? body.country_id : (body.country_id === null ? null : undefined),
    state_id: (body.state_id && mongoose.Types.ObjectId.isValid(body.state_id)) ? body.state_id : (body.state_id === null ? null : undefined),
    district_id: (body.district_id && mongoose.Types.ObjectId.isValid(body.district_id))
      ? body.district_id
      : (Array.isArray(body.district_ids) && body.district_ids[0] && mongoose.Types.ObjectId.isValid(body.district_ids[0]))
        ? body.district_ids[0]
        : (body.district_id === null ? null : undefined),
    district_ids: Array.isArray(body.district_ids) ? body.district_ids.filter((id) => mongoose.Types.ObjectId.isValid(id)) : undefined,
    city_id: (body.city_id && mongoose.Types.ObjectId.isValid(body.city_id))
      ? body.city_id
      : (Array.isArray(body.city_ids) && body.city_ids[0] && mongoose.Types.ObjectId.isValid(body.city_ids[0]))
        ? body.city_ids[0]
        : (body.city_id === null ? null : undefined),
    city_ids: Array.isArray(body.city_ids) ? body.city_ids.filter((id) => mongoose.Types.ObjectId.isValid(id)) : undefined,
    country: body.country !== undefined ? body.country : undefined,
    state: body.state !== undefined ? body.state : undefined,
    district: body.district !== undefined ? body.district : (Array.isArray(body.districts) && body.districts.length > 0 ? body.districts.join(', ') : undefined),
    districts: Array.isArray(body.districts) ? body.districts.map((s) => String(s).trim()).filter(Boolean) : undefined,
    city: body.city !== undefined ? body.city : (Array.isArray(body.cities) && body.cities.length > 0 ? body.cities.join(', ') : undefined),
    cities: Array.isArray(body.cities) ? body.cities.map((s) => String(s).trim()).filter(Boolean) : undefined,
    is_discussed_with_manager: body.is_discussed_with_manager !== undefined ? body.is_discussed_with_manager : null,
    discussed_manager_id: body.discussed_manager_id || undefined,
    discussed_manager_name: body.discussed_manager_name || undefined,
    discussion_method: body.discussion_method || undefined,
    visits: Array.isArray(body.visits) ? body.visits : [],
    works: Array.isArray(body.works) ? body.works : [],
    last_saved_at: new Date(),
  };

  const draft = await WorkPlanDraft.findOneAndUpdate(
    { sales_user: salesUserId, plan_date: { $gte: planDate, $lte: endOfDay(body.plan_date) } },
    { $set: updateDoc },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  ).lean();

  return draft;
}

async function deleteWorkPlanDraft(query, user) {
  const { WorkPlanDraft } = getModels();
  let salesUserId = userId(user);
  if (query.sales_user && String(query.sales_user) !== String(userId(user))) {
    if (isWpElevated(user)) {
      salesUserId = query.sales_user;
    }
  }
  if (!query.plan_date) return { success: true };
  const planDate = startOfDay(query.plan_date);
  await WorkPlanDraft.deleteMany({
    sales_user: salesUserId,
    plan_date: { $gte: planDate, $lte: endOfDay(query.plan_date) },
  });
  return { success: true };
}

function detectRemarkType(text, explicitType) {
  if (explicitType && ['instruction', 'appreciation', 'objection'].includes(explicitType)) {
    return explicitType;
  }
  const str = String(text || '').toLowerCase();
  if (str.includes('objection') || str.includes('reject') || str.includes('audit query') || str.includes('audit objection')) {
    return 'objection';
  }
  if (str.includes('appreciation') || str.includes('congrat') || str.includes('good job') || str.includes('well done')) {
    return 'appreciation';
  }
  return 'instruction';
}

async function getSeniorRemarksFeed(query = {}, user) {
  const { WorkPlan, WorkPlanVisit, WorkPlanWork, WorkPlanExpense, User } = getModels();
  const selfId = String(userId(user) || '');
  const selfOid = asObjectId(selfId);
  const isAdmin = isWpAdmin(user);
  const isManagerOrCoord = isWpManager(user) || isWpCoordinator(user);
  const isElevated = isWpElevated(user);

  const scope = String(query.scope || query.ownership || '').toLowerCase();

  const remarksCondition = {
    $or: [
      { 'authority_remarks.0': { $exists: true } },
      { manager_remarks: { $exists: true, $ne: '', $ne: null } },
    ],
  };

  // Subordinates list for manager / coordinator
  const visibleIds = (await getVisibleSalesUserIds(user)) || [selfId];
  const subordinateIds = visibleIds.filter((id) => id !== selfId);
  const subordinateIdSet = new Set(subordinateIds.map(String));

  // Base sales filter (WITHOUT remarks condition) to find all parent plans for planMap
  let baseSalesFilter = { deletedAt: null };

  if (!isElevated) {
    // 1. Executive: strictly concerned only with their own plans/visits/tasks
    baseSalesFilter.sales_user = selfOid || selfId;
  } else if (isAdmin) {
    // 2. Admin: sees all portal-wide by default, or 'mine' if explicitly chosen
    if (scope === 'mine') {
      baseSalesFilter.sales_user = selfOid || selfId;
    } else if (query.sales_user && query.sales_user !== 'all') {
      const targetOid = asObjectId(query.sales_user) || query.sales_user;
      baseSalesFilter.sales_user = targetOid;
    } else if (scope === 'team') {
      baseSalesFilter.sales_user = { $nin: [selfOid, selfId].filter(Boolean) };
    }
  } else if (isManagerOrCoord) {
    // 3. Coordinator & Manager
    if (scope === 'mine') {
      baseSalesFilter.sales_user = selfOid || selfId;
    } else if (query.sales_user && query.sales_user !== 'all') {
      const requested = String(query.sales_user);
      if (visibleIds.includes(requested)) {
        baseSalesFilter.sales_user = asObjectId(requested) || requested;
      } else {
        baseSalesFilter.sales_user = { $in: [] };
      }
    } else if (scope === 'team') {
      const teamOnly = visibleIds.filter((id) => String(id) !== selfId);
      const visibleOids = teamOnly.map(asObjectId).filter(Boolean);
      baseSalesFilter.sales_user = { $in: visibleOids };
    } else {
      const visibleOids = visibleIds.map(asObjectId).filter(Boolean);
      baseSalesFilter.sales_user = { $in: visibleOids };
    }
  }

  // 1. Fetch all parent plans matching base sales filter to build planMap and get matchingPlanIds
  const matchingPlans = await WorkPlan.find(baseSalesFilter)
    .select('_id sales_user plan_date')
    .populate('sales_user', 'name email department')
    .lean();

  const matchingPlanIds = matchingPlans.map((p) => p._id);
  const planMap = new Map();
  matchingPlans.forEach((p) => {
    planMap.set(String(p._id), p);
  });

  // 2. Plan filter for plans with remarks
  let planFilter = {
    ...baseSalesFilter,
    ...remarksCondition,
  };

  if (isManagerOrCoord && scope !== 'mine' && (!query.sales_user || query.sales_user === 'all')) {
    const visibleOids = visibleIds.map(asObjectId).filter(Boolean);
    planFilter = {
      deletedAt: null,
      ...remarksCondition,
      $or: [
        { sales_user: { $in: visibleOids } },
        { 'authority_remarks.user': selfOid || selfId },
      ],
    };
  }

  // 3. SubItem filter for visits & works
  let subItemFilter = {
    deletedAt: null,
    ...remarksCondition,
  };

  if (!isElevated) {
    const orConditions = [{ sales_user: selfOid || selfId }];
    if (matchingPlanIds.length > 0) {
      orConditions.push({ work_plan: { $in: matchingPlanIds } });
    }
    subItemFilter.$or = orConditions;
  } else if (isAdmin) {
    if (scope === 'mine') {
      const orConditions = [{ sales_user: selfOid || selfId }];
      if (matchingPlanIds.length > 0) orConditions.push({ work_plan: { $in: matchingPlanIds } });
      subItemFilter.$or = orConditions;
    } else if (query.sales_user && query.sales_user !== 'all') {
      const targetOid = asObjectId(query.sales_user) || query.sales_user;
      const orConditions = [{ sales_user: targetOid }];
      if (matchingPlanIds.length > 0) orConditions.push({ work_plan: { $in: matchingPlanIds } });
      subItemFilter.$or = orConditions;
    }
  } else if (isManagerOrCoord) {
    if (scope === 'mine') {
      const orConditions = [{ sales_user: selfOid || selfId }];
      if (matchingPlanIds.length > 0) orConditions.push({ work_plan: { $in: matchingPlanIds } });
      subItemFilter.$or = orConditions;
    } else if (query.sales_user && query.sales_user !== 'all') {
      const requested = String(query.sales_user);
      if (visibleIds.includes(requested)) {
        const targetOid = asObjectId(requested) || requested;
        const orConditions = [{ sales_user: targetOid }];
        if (matchingPlanIds.length > 0) orConditions.push({ work_plan: { $in: matchingPlanIds } });
        subItemFilter.$or = orConditions;
      } else {
        subItemFilter.sales_user = { $in: [] };
      }
    } else {
      const visibleOids = visibleIds.map(asObjectId).filter(Boolean);
      const orConditions = [
        { sales_user: { $in: visibleOids } },
        { 'authority_remarks.user': selfOid || selfId },
      ];
      if (matchingPlanIds.length > 0) {
        orConditions.push({ work_plan: { $in: matchingPlanIds } });
      }
      subItemFilter.$or = orConditions;
    }
  }

  const [plans, visits, works, expenses] = await Promise.all([
    WorkPlan.find(planFilter)
      .populate('sales_user', 'name email department')
      .lean(),
    WorkPlanVisit.find(subItemFilter)
      .populate('sales_user', 'name email department')
      .populate('party', 'party_name mobile email contact_person')
      .lean(),
    WorkPlanWork.find(subItemFilter)
      .populate('sales_user', 'name email department')
      .lean(),
    WorkPlanExpense.find(subItemFilter)
      .populate('sales_user', 'name email department')
      .populate('created_by', 'name email department')
      .lean(),
  ]);

  const items = [];

  // Helper to push remark
  const pushRemarkItem = (doc, r, idx, targetType, title, location, sUser, fallbackDate) => {
    const sUserId = String(sUser._id || sUser.id || sUser || '');
    let sUserName = sUser.name || sUser.email || '';
    if (!sUserName && sUserId && String(sUserId) === String(selfId)) {
      sUserName = user?.name || user?.email || 'Executive';
    } else if (!sUserName) {
      sUserName = 'Executive';
    }

    // Sanitize senior author role
    let seniorRole = r.role || 'Senior Authority';
    if (seniorRole === 'Executive') {
      seniorRole = 'Senior Authority';
    }

    // Sanitize junior follow-up responses
    const followups = Array.isArray(r.followup_remarks)
      ? r.followup_remarks.map((f) => {
        const isFollowupOwner =
          String(f.user || '') === sUserId ||
          String(f.user_name || '').toLowerCase() === sUserName.toLowerCase();
        let fRole = f.role;
        if (isFollowupOwner && (!fRole || fRole === 'Senior Authority')) {
          fRole = 'Executive';
        }

        const rawDetails = Array.isArray(f.attachment_details) && f.attachment_details.length > 0
          ? f.attachment_details.map((d) => {
            const attId = String(d.attachment_id || d._id || d.id || '');
            return {
              _id: attId,
              attachment_id: attId,
              filename: d.filename || d.original_name || 'attachment',
              original_name: d.original_name || d.filename || 'attachment',
              mime_type: d.mime_type || 'application/octet-stream',
              size: d.size || 0,
              url: d.url || (attId ? `/api/work-planner/attachments/${attId}/preview` : ''),
            };
          })
          : Array.isArray(f.attachments)
            ? f.attachments.map((att) => {
              const attId = typeof att === 'object' ? String(att._id || att.id || '') : String(att);
              return {
                _id: attId,
                attachment_id: attId,
                filename: (typeof att === 'object' && (att.original_name || att.filename)) || 'attachment',
                original_name: (typeof att === 'object' && (att.original_name || att.filename)) || 'attachment',
                mime_type: (typeof att === 'object' && (att.mime_type || att.mimetype)) || 'application/octet-stream',
                size: (typeof att === 'object' && (att.file_size || att.size)) || 0,
                url: `/api/work-planner/attachments/${attId}/preview`,
              };
            })
            : [];

        return {
          ...f,
          _id: f._id ? String(f._id) : undefined,
          user_name: f.user_name || (isFollowupOwner ? sUserName : 'Executive'),
          role: fRole || 'Executive',
          attachments: rawDetails,
          attachment_details: rawDetails,
        };
      })
      : [];

    items.push({
      id: String(r._id || `${doc._id}_${targetType}_${idx}`),
      remark_id: String(r._id || idx),
      target_type: targetType,
      plan_id: String(doc.work_plan?._id || doc.work_plan || doc._id),
      target_id: String(doc._id),
      plan_date: doc.plan_date || fallbackDate || null,
      title: title || 'Day Plan',
      location: location || '',
      sales_user: {
        _id: sUserId,
        name: sUserName,
        email: sUser.email || '',
      },
      senior_user: {
        _id: String(r.user || ''),
        name: r.user_name || 'Senior Authority',
        role: seniorRole,
      },
      remark: r.remark,
      remark_type:
        r.remark_type && r.remark_type !== 'instruction'
          ? r.remark_type
          : detectRemarkType(
            r.remark || doc.manager_remarks || doc.rejection_reason,
            r.remark_type
          ),
      priority: r.priority || 'medium',
      expected_followup_date: r.expected_followup_date || null,
      status: r.status || 'pending_response',
      followup_remarks: followups,
      resolution_remarks: r.resolution_remarks || '',
      resolved_at: r.resolved_at || null,
      resolved_by: r.resolved_by || null,
      resolved_by_name: r.resolved_by_name || '',
      created_at: r.created_at || doc.updatedAt || doc.createdAt || new Date(),
    });
  };

  // 1. Process Plan remarks
  for (const doc of plans) {
    const sUser = doc.sales_user || {};
    const authRemarks = Array.isArray(doc.authority_remarks) ? doc.authority_remarks : [];
    if (authRemarks.length > 0) {
      authRemarks.forEach((r, idx) => {
        pushRemarkItem(
          doc,
          r,
          idx,
          'plan',
          doc.remarks || doc.location || 'Full Day Plan',
          doc.location || '',
          sUser,
          doc.plan_date
        );
      });
    } else if (doc.manager_remarks && doc.manager_remarks.trim()) {
      const detectedType = detectRemarkType(doc.manager_remarks);
      pushRemarkItem(
        doc,
        {
          _id: 'legacy',
          remark: doc.manager_remarks.trim(),
          user_name: 'Senior Manager',
          role: 'Manager',
          remark_type: detectedType,
          priority: detectedType === 'objection' ? 'high' : 'medium',
          status: 'pending_response',
          created_at: doc.updatedAt || doc.createdAt,
        },
        'legacy',
        'plan',
        doc.remarks || doc.location || 'Full Day Plan',
        doc.location || '',
        sUser,
        doc.plan_date
      );
    }
  }

  // 2. Process Visit remarks
  for (const doc of visits) {
    const parentPlan = doc.work_plan ? planMap.get(String(doc.work_plan)) : null;
    const sUser = doc.sales_user || parentPlan?.sales_user || {};
    const partyObj = doc.party || {};
    const pTitle = doc.party_name || partyObj.party_name || 'Field Visit';
    const authRemarks = Array.isArray(doc.authority_remarks) ? doc.authority_remarks : [];
    const fallbackDate = doc.plan_date || parentPlan?.plan_date;

    if (authRemarks.length > 0) {
      authRemarks.forEach((r, idx) => {
        pushRemarkItem(
          doc,
          r,
          idx,
          'visit',
          pTitle,
          doc.address || '',
          sUser,
          fallbackDate
        );
      });
    } else if (doc.manager_remarks && doc.manager_remarks.trim()) {
      const detectedType = detectRemarkType(doc.manager_remarks);
      pushRemarkItem(
        doc,
        {
          _id: 'legacy',
          remark: doc.manager_remarks.trim(),
          user_name: 'Senior Manager',
          role: 'Manager',
          remark_type: detectedType,
          priority: detectedType === 'objection' ? 'high' : 'medium',
          status: 'pending_response',
          created_at: doc.updatedAt || doc.createdAt,
        },
        'legacy',
        'visit',
        pTitle,
        doc.address || '',
        sUser,
        fallbackDate
      );
    }
  }

  // 3. Process Work remarks
  for (const doc of works) {
    const parentPlan = doc.work_plan ? planMap.get(String(doc.work_plan)) : null;
    const sUser = doc.sales_user || parentPlan?.sales_user || {};
    const authRemarks = Array.isArray(doc.authority_remarks) ? doc.authority_remarks : [];
    const fallbackDate = doc.plan_date || parentPlan?.plan_date;

    if (authRemarks.length > 0) {
      authRemarks.forEach((r, idx) => {
        pushRemarkItem(
          doc,
          r,
          idx,
          'task',
          doc.title || 'Work Task',
          doc.description || '',
          sUser,
          fallbackDate
        );
      });
    } else if (doc.manager_remarks && doc.manager_remarks.trim()) {
      const detectedType = detectRemarkType(doc.manager_remarks);
      pushRemarkItem(
        doc,
        {
          _id: 'legacy',
          remark: doc.manager_remarks.trim(),
          user_name: 'Senior Manager',
          role: 'Manager',
          remark_type: detectedType,
          priority: detectedType === 'objection' ? 'high' : 'medium',
          status: 'pending_response',
          created_at: doc.updatedAt || doc.createdAt,
        },
        'legacy',
        'task',
        doc.title || 'Work Task',
        doc.description || '',
        sUser,
        fallbackDate
      );
    }
  }

  // 4. Process Expense remarks
  for (const doc of expenses) {
    const parentPlan = doc.work_plan ? planMap.get(String(doc.work_plan)) : null;
    const sUser = doc.sales_user || parentPlan?.sales_user || {};
    const authRemarks = Array.isArray(doc.authority_remarks) ? doc.authority_remarks : [];
    const fallbackDate = doc.expense_date || parentPlan?.plan_date;
    const categoryName = doc.category || 'Expense';
    const amountStr = doc.amount != null ? `₹${doc.amount}` : '';
    const expTitle = `${categoryName} Claim ${amountStr ? `(${amountStr})` : ''} - ${doc.description || 'Expense'}`;
    const expLocation = doc.vendor_name || doc.sub_category || doc.bill_number || '';

    if (authRemarks.length > 0) {
      authRemarks.forEach((r, idx) => {
        pushRemarkItem(
          doc,
          r,
          idx,
          'expense',
          expTitle,
          expLocation,
          sUser,
          fallbackDate
        );
      });
    } else if ((doc.manager_remarks && doc.manager_remarks.trim()) || (doc.rejection_reason && doc.rejection_reason.trim())) {
      const text = (doc.manager_remarks && doc.manager_remarks.trim()) || doc.rejection_reason.trim();
      const detectedType = doc.rejection_reason ? 'objection' : detectRemarkType(text);
      pushRemarkItem(
        doc,
        {
          _id: 'legacy',
          remark: text,
          user_name: 'Senior Manager',
          role: 'Manager',
          remark_type: detectedType,
          priority: detectedType === 'objection' ? 'high' : 'medium',
          status: 'pending_response',
          created_at: doc.updatedAt || doc.createdAt,
        },
        'legacy',
        'expense',
        expTitle,
        expLocation,
        sUser,
        fallbackDate
      );
    }
  }

  // 5. Security Gate: Only access directives created for the user, by the user, or for reporting subordinates
  const canAccessItem = (item) => {
    if (isAdmin) return true;

    const targetUserId = String(item.sales_user?._id || '');
    const authorUserId = String(item.senior_user?._id || '');

    // 1. Created for me (I am the target executive/user)
    if (targetUserId && targetUserId === selfId) return true;

    // 2. Created by me (I issued this directive)
    if (authorUserId && authorUserId === selfId) return true;

    // 3. For Manager / Coordinator: Created for one of my reporting junior subordinates
    if (isElevated && targetUserId && subordinateIdSet.has(targetUserId)) {
      return true;
    }

    return false;
  };

  let filtered = items.filter(canAccessItem);

  // Scope filter
  if (scope === 'mine') {
    filtered = filtered.filter((i) => String(i.sales_user?._id || '') === selfId);
  } else if (scope === 'team' && isElevated && !isAdmin) {
    filtered = filtered.filter((i) => {
      const targetUserId = String(i.sales_user?._id || '');
      const authorUserId = String(i.senior_user?._id || '');
      return authorUserId === selfId || (targetUserId !== selfId && subordinateIdSet.has(targetUserId));
    });
  }

  // Additional query filters

  if (query.remark_type && query.remark_type !== 'all') {
    filtered = filtered.filter((i) => i.remark_type === query.remark_type);
  }
  if (query.status && query.status !== 'all') {
    filtered = filtered.filter((i) => i.status === query.status);
  }
  if (query.priority && query.priority !== 'all') {
    filtered = filtered.filter((i) => i.priority === query.priority);
  }
  if (query.target_type && query.target_type !== 'all') {
    filtered = filtered.filter((i) => i.target_type === query.target_type);
  }
  if (query.sales_user && query.sales_user !== 'all') {
    filtered = filtered.filter((i) => String(i.sales_user._id) === String(query.sales_user));
  }
  if (query.date_from) {
    const fDate = new Date(query.date_from).getTime();
    filtered = filtered.filter((i) => {
      const d = i.plan_date ? new Date(i.plan_date).getTime() : new Date(i.created_at).getTime();
      return d >= fDate;
    });
  }
  if (query.date_to) {
    const tDate = new Date(query.date_to).getTime() + 86400000;
    filtered = filtered.filter((i) => {
      const d = i.plan_date ? new Date(i.plan_date).getTime() : new Date(i.created_at).getTime();
      return d <= tDate;
    });
  }
  if (query.search && query.search.trim()) {
    const q = query.search.trim().toLowerCase();
    filtered = filtered.filter(
      (i) =>
        i.title.toLowerCase().includes(q) ||
        i.remark.toLowerCase().includes(q) ||
        i.sales_user.name.toLowerCase().includes(q) ||
        i.senior_user.name.toLowerCase().includes(q)
    );
  }

  // Sort descending by created_at
  filtered.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  const stats = {
    total: filtered.length,
    appreciation_count: filtered.filter((i) => i.remark_type === 'appreciation').length,
    objection_count: filtered.filter((i) => i.remark_type === 'objection' && i.status === 'pending_response').length,
    total_objections_count: filtered.filter((i) => i.remark_type === 'objection').length,
    instruction_count: filtered.filter((i) => i.remark_type === 'instruction').length,
    total_instructions_count: filtered.filter((i) => i.remark_type === 'instruction').length,
    pending_response_count: filtered.filter((i) => i.remark_type === 'objection' && i.status === 'pending_response').length,
    responded_count: filtered.filter((i) => i.status === 'responded' || i.status === 'resolved').length,
    resolved_count: filtered.filter((i) => i.status === 'responded' || i.status === 'resolved').length,
  };

  return { items: filtered, stats };
}

async function addJuniorFollowup(body, user) {
  const { WorkPlan, WorkPlanVisit, WorkPlanWork, WorkPlanExpense } = getModels();
  const { target_type, target_id, remark_id, response, action_status, attachments, attachment_details } = body;
  if (!target_type || !target_id || !response || !response.trim()) {
    throw new ApiError(400, 'target_type, target_id, and response are required');
  }

  let doc = null;
  if (target_type === 'plan') {
    doc = await WorkPlan.findById(target_id);
  } else if (target_type === 'visit') {
    doc = await WorkPlanVisit.findById(target_id).populate('work_plan', 'sales_user');
  } else if (target_type === 'task') {
    doc = await WorkPlanWork.findById(target_id).populate('work_plan', 'sales_user');
  } else if (target_type === 'expense') {
    doc = await WorkPlanExpense.findById(target_id).populate('work_plan', 'sales_user');
  } else {
    throw new ApiError(400, `Invalid target_type: ${target_type}`);
  }

  if (!doc) {
    throw new ApiError(404, `${target_type} not found`);
  }

  if (!Array.isArray(doc.authority_remarks)) {
    doc.authority_remarks = [];
  }

  let remark = null;
  if (remark_id && String(remark_id) !== 'legacy') {
    remark = doc.authority_remarks.find(
      (r) => String(r._id) === String(remark_id)
    );
  }
  if (!remark && doc.authority_remarks.length > 0) {
    remark = doc.authority_remarks[doc.authority_remarks.length - 1];
  }

  const isExpenseTarget = target_type === 'expense';
  const incomingRemarkType = ['instruction', 'appreciation', 'objection'].includes(body.remark_type)
    ? body.remark_type
    : null;

  const contextRemarkText =
    (doc.manager_remarks && doc.manager_remarks.trim()) ||
    (doc.rejection_reason && doc.rejection_reason.trim()) ||
    (doc.remarks && doc.remarks.trim()) ||
    '';

  // For any expense claim, any supervisory query or rejection is by default an 'objection' unless explicitly 'appreciation'
  const detectedType =
    incomingRemarkType ||
    (isExpenseTarget
      ? (detectRemarkType(contextRemarkText) === 'appreciation' ? 'appreciation' : 'objection')
      : detectRemarkType(contextRemarkText)) ||
    'instruction';

  // If no authority remarks exist yet on the target (e.g. legacy manager_remarks), initialize one
  if (!remark) {
    const fallbackRemarkText =
      (doc.manager_remarks && doc.manager_remarks.trim()) ||
      (doc.rejection_reason && doc.rejection_reason.trim()) ||
      (doc.remarks && doc.remarks.trim()) ||
      (doc.description && doc.description.trim()) ||
      (detectedType === 'objection' ? 'Audit Objection Note' : 'Senior Authority Directive');

    remark = {
      remark: fallbackRemarkText,
      user: doc.updated_by || doc.created_by || userId(user),
      user_name: 'Senior Authority',
      role: 'Manager',
      remark_type: detectedType,
      priority: detectedType === 'objection' ? 'high' : 'medium',
      status: 'pending_response',
      followup_remarks: [],
      created_at: doc.updatedAt || doc.createdAt || new Date(),
    };
    doc.authority_remarks.push(remark);
  } else {
    // If remark exists, ensure objection or explicitly set remark_type is preserved and not altered to instruction
    if (
      incomingRemarkType === 'objection' ||
      (!remark.remark_type && detectedType === 'objection') ||
      (isExpenseTarget && remark.remark_type !== 'appreciation') ||
      (remark.remark_type === 'instruction' && (isExpenseTarget || detectRemarkType(doc.manager_remarks || remark.remark) === 'objection'))
    ) {
      remark.remark_type = 'objection';
    } else if (incomingRemarkType && (!remark.remark_type || remark.remark_type === 'instruction')) {
      remark.remark_type = incomingRemarkType;
    }
  }

  if (!Array.isArray(remark.followup_remarks)) {
    remark.followup_remarks = [];
  }

  // Parse and resolve multiple attachments
  let parsedAttachments = [];
  let parsedDetails = [];

  const rawAttList = Array.isArray(attachments) ? attachments : [];
  const rawIdList = rawAttList
    .map((a) => (typeof a === 'string' ? a : a._id || a.id || a.attachment_id))
    .filter(Boolean);

  if (rawIdList.length > 0) {
    const { Attachment } = getModels();
    if (Attachment) {
      const attDocs = await Attachment.find({ _id: { $in: rawIdList } }).lean();
      parsedAttachments = attDocs.map((a) => a._id);
      parsedDetails = attDocs.map((a) => ({
        attachment_id: a._id,
        filename: a.filename || a.file_name || a.original_name || 'document',
        original_name: a.original_name || a.filename || a.file_name || 'document',
        mime_type: a.mime_type || a.mimetype || a.contentType || 'application/octet-stream',
        size: a.file_size || a.size || 0,
        url: `/api/work-planner/attachments/${a._id}/preview`,
      }));
    }
  }

  if (Array.isArray(attachment_details) && attachment_details.length > 0) {
    attachment_details.forEach((d) => {
      const existing = parsedDetails.find(
        (pd) => String(pd.attachment_id || '') === String(d.attachment_id || d._id || d.id || '')
      );
      if (!existing) {
        const attId = d.attachment_id || d._id || d.id;
        if (attId) parsedAttachments.push(attId);
        parsedDetails.push({
          attachment_id: attId || undefined,
          filename: d.filename || d.original_name || 'document',
          original_name: d.original_name || d.filename || 'document',
          mime_type: d.mime_type || 'application/octet-stream',
          size: d.size || 0,
          url: d.url || (attId ? `/api/work-planner/attachments/${attId}/preview` : ''),
        });
      }
    });
  }

  const isElevated = isWpElevated(user);
  const uRole = getUserRole(user);
  const actorId = String(userId(user) || '');

  // Determine whether actor is the target executive or a senior authority
  const targetSalesUserId = String(
    doc.sales_user?._id ||
    doc.sales_user ||
    (doc.work_plan && typeof doc.work_plan === 'object' ? doc.work_plan.sales_user?._id || doc.work_plan.sales_user : '') ||
    ''
  );
  const isTargetExecutive = targetSalesUserId && actorId === targetSalesUserId;
  const isSeniorActor = !isTargetExecutive && (isElevated || actorId !== targetSalesUserId);

  // Preserve real access role for both senior feedback and subordinate responses
  let respondentRole = isSeniorActor
    ? (uRole === 'Executive' ? 'Senior Authority' : uRole)
    : uRole;
  const respondentName = user?.name || user?.email || (isSeniorActor ? 'Senior Authority' : 'Executive');

  // Closed loop status transitions
  const closedLoopAction = String(body.closed_loop_action || body.action || '').toLowerCase();
  if (isSeniorActor) {
    if (closedLoopAction === 'request_revision' || body.request_revision) {
      remark.status = 'pending_response';
    } else if (closedLoopAction === 'resolve') {
      remark.status = 'resolved';
      remark.resolved_at = new Date();
      remark.resolved_by = userId(user);
      remark.resolved_by_name = respondentName;
      remark.resolution_remarks = response.trim();
    } else if (closedLoopAction === 'guidance' || closedLoopAction === 'directive') {
      remark.status = 'pending_response';
    }
  } else {
    // Executive responded: status transitions to awaiting senior review
    remark.status = 'responded';
  }

  remark.followup_remarks.push({
    response: response.trim(),
    user: userId(user),
    user_name: respondentName,
    role: respondentRole,
    action_status: action_status || (isSeniorActor ? 'completed' : 'completed'),
    attachments: parsedAttachments,
    attachment_details: parsedDetails,
    created_at: new Date(),
  });

  doc.markModified('authority_remarks');
  await doc.save();

  if (isSeniorActor) {
    // Senior replied: notify target executive
    try {
      const { notifyAuthorityRemarkAdded, notifyDirectiveResolved } = require('./workPlannerAutoNotification.service');
      if (remark.status === 'resolved') {
        notifyDirectiveResolved({
          targetType: target_type,
          targetId: target_id,
          doc,
          remark,
          actorUser: user,
        }).catch(() => { });
      } else {
        notifyAuthorityRemarkAdded({
          planId: doc.work_plan?._id || doc.work_plan || doc._id,
          visitId: target_type === 'visit' ? doc._id : null,
          workId: target_type === 'task' ? doc._id : null,
          expenseId: target_type === 'expense' ? doc._id : null,
          remarkText: response.trim(),
          actorUser: user,
        }).catch(() => { });
      }
    } catch (e) {
      console.warn('[WorkPlanner] Error notifying executive of senior reply:', e.message);
    }
  } else {
    // Junior replied: notify senior authority
    notifyJuniorFollowupAdded({
      targetType: target_type,
      targetId: target_id,
      remark,
      followup: remark.followup_remarks[remark.followup_remarks.length - 1],
      actorUser: user,
    }).catch((err) => {
      console.error('[WorkPlanner] Error notifying junior followup:', err);
    });
  }

  return { success: true, remark };
}

async function updateSeniorRemarkStatus(body, user) {
  if (!isWpElevated(user)) {
    throw new ApiError(403, 'Only higher authorities can update directive status');
  }
  const { WorkPlan, WorkPlanVisit, WorkPlanWork, WorkPlanExpense } = getModels();
  const { target_type, target_id, remark_id, status, resolution_remarks } = body;
  if (!target_type || !target_id || !status) {
    throw new ApiError(400, 'target_type, target_id, and status are required');
  }

  let doc = null;
  if (target_type === 'plan') {
    doc = await WorkPlan.findById(target_id);
  } else if (target_type === 'visit') {
    doc = await WorkPlanVisit.findById(target_id).populate('work_plan', 'sales_user');
  } else if (target_type === 'task') {
    doc = await WorkPlanWork.findById(target_id).populate('work_plan', 'sales_user');
  } else if (target_type === 'expense') {
    doc = await WorkPlanExpense.findById(target_id).populate('work_plan', 'sales_user');
  } else {
    throw new ApiError(400, `Invalid target_type: ${target_type}`);
  }

  if (!doc) {
    throw new ApiError(404, `${target_type} not found`);
  }

  if (!Array.isArray(doc.authority_remarks)) {
    doc.authority_remarks = [];
  }

  let remark = null;
  if (remark_id && String(remark_id) !== 'legacy') {
    remark = doc.authority_remarks.find(
      (r) => String(r._id) === String(remark_id)
    );
  }
  if (!remark && doc.authority_remarks.length > 0) {
    remark = doc.authority_remarks[doc.authority_remarks.length - 1];
  }

  if (!remark) {
    const isExpenseTarget = target_type === 'expense';
    const fallbackRemarkText =
      (doc.manager_remarks && doc.manager_remarks.trim()) ||
      (doc.rejection_reason && doc.rejection_reason.trim()) ||
      (doc.remarks && doc.remarks.trim()) ||
      (doc.description && doc.description.trim()) ||
      (isExpenseTarget ? 'Audit Objection Note' : 'Senior Authority Directive');

    const detectedType = isExpenseTarget
      ? (detectRemarkType(fallbackRemarkText) === 'appreciation' ? 'appreciation' : 'objection')
      : detectRemarkType(fallbackRemarkText);

    remark = {
      remark: fallbackRemarkText,
      user: userId(user),
      user_name: user?.name || user?.email || 'Senior Authority',
      role: 'Senior Authority',
      remark_type: detectedType,
      priority: detectedType === 'objection' ? 'high' : 'medium',
      status: 'pending_response',
      followup_remarks: [],
      created_at: doc.updatedAt || doc.createdAt || new Date(),
    };
    doc.authority_remarks.push(remark);
  } else if (target_type === 'expense' && remark.remark_type !== 'appreciation') {
    remark.remark_type = 'objection';
  }

  remark.status = status;
  const seniorRole = getUserRole(user) || 'Senior Authority';
  const seniorName = user?.name || user?.email || 'Senior Authority';

  if (status === 'resolved') {
    remark.resolution_remarks = (resolution_remarks && resolution_remarks.trim()) || undefined;
    remark.resolved_at = new Date();
    remark.resolved_by = userId(user);
    remark.resolved_by_name = seniorName;
    if (resolution_remarks && resolution_remarks.trim()) {
      remark.followup_remarks.push({
        response: `[Directive Resolved & Closed]: ${resolution_remarks.trim()}`,
        user: userId(user),
        user_name: seniorName,
        role: seniorRole,
        action_status: 'completed',
        attachments: [],
        attachment_details: [],
        created_at: new Date(),
      });
    }
  } else if (status === 'pending_response') {
    remark.resolved_at = undefined;
    remark.resolved_by = undefined;
    remark.resolved_by_name = undefined;
    if (resolution_remarks && resolution_remarks.trim()) {
      remark.followup_remarks.push({
        response: `[Directive Reopened / Revision Requested]: ${resolution_remarks.trim()}`,
        user: userId(user),
        user_name: seniorName,
        role: seniorRole,
        action_status: 'need_help',
        attachments: [],
        attachment_details: [],
        created_at: new Date(),
      });
    }
  }

  doc.markModified('authority_remarks');
  await doc.save();

  if (status === 'resolved') {
    notifyDirectiveResolved({
      targetType: target_type,
      targetId: target_id,
      doc,
      remark,
      actorUser: user,
    }).catch((err) => {
      console.error('[WorkPlanner] Error notifying directive resolved:', err);
    });
  }

  return { success: true, remark };
}

const { getWpCache, withInvalidation } = require('../../utils/wpCache');

const invPlanAll = (fn) =>
  withInvalidation(fn, ([planId]) => ({
    keys: planId && typeof planId === 'string' ? [`plan:item:${planId}`] : [],
    prefixes: ['plan:list:', 'plan:stats:', 'analytics:', 'reporting:'],
  }));

const invPlanPrefix = (fn) =>
  withInvalidation(fn, {
    prefixes: ['plan:item:', 'plan:list:', 'plan:stats:', 'analytics:', 'reporting:'],
  });

const invExpenseCross = (fn) =>
  withInvalidation(
    fn,
    {
      prefixes: ['plan:item:', 'plan:list:', 'plan:stats:', 'analytics:', 'reporting:'],
      cross: [{ namespace: 'exp', prefixes: ['claim:', 'passbook:', 'dir:users:'] }],
    },
    { event: 'expense:sync' }
  );

module.exports = {
  list: (...args) => {
    const [query, actor] = args;
    const cache = getWpCache();
    const uid = userId(actor) || 'anon';
    return cache.getOrSet(
      `plan:list:${uid}:${cache.hashQuery(query)}`,
      () => list(...args),
      45
    );
  },
  get: (...args) => {
    const [id, actor] = args;
    const cache = getWpCache();
    const uid = userId(actor) || 'anon';
    return cache.getOrSet(`plan:item:${id}:${uid}`, () => get(...args), 120);
  },
  create: invPlanPrefix(create),
  update: invPlanPrefix(update),
  remove: invPlanPrefix(remove),
  submit: invPlanPrefix(submit),
  approve: invPlanPrefix(approve),
  reject: invPlanPrefix(reject),
  completePlan: invPlanPrefix(completePlan),
  loadVisits,
  addVisit: invPlanAll(addVisit),
  updateVisit: invPlanPrefix(updateVisit),
  removeVisit: invPlanPrefix(removeVisit),
  addStandaloneVisit: invPlanPrefix(addStandaloneVisit),
  updateStandaloneVisit: invPlanPrefix(updateStandaloneVisit),
  removeStandaloneVisit: invPlanPrefix(removeStandaloneVisit),
  checkIn: invPlanPrefix(checkIn),
  checkOut: invPlanPrefix(checkOut),
  completeVisit: invPlanPrefix(completeVisit),
  listAllExpenses,
  listExpenses,
  addExpense: invExpenseCross(addExpense),
  updateExpense: invExpenseCross(updateExpense),
  removeExpense: invExpenseCross(removeExpense),
  submitExpense: invExpenseCross(submitExpense),
  createDirectExpense: invExpenseCross(createDirectExpense),
  updateDirectExpense: invExpenseCross(updateDirectExpense),
  removeDirectExpense: invExpenseCross(removeDirectExpense),
  submitDirectExpense: invExpenseCross(submitDirectExpense),
  approveExpense: invExpenseCross(approveExpense),
  rejectExpense: invExpenseCross(rejectExpense),
  submitAllExpenses: invExpenseCross(submitAllExpenses),
  approveAllExpenses: invExpenseCross(approveAllExpenses),
  rejectAllExpenses: invExpenseCross(rejectAllExpenses),
  stats: (...args) => {
    const [query, actor] = args;
    const cache = getWpCache();
    const uid = userId(actor) || 'anon';
    return cache.getOrSet(
      `plan:stats:${uid}:${cache.hashQuery(query)}`,
      () => stats(...args),
      60
    );
  },
  loadWorks,
  addWork: invPlanAll(addWork),
  updateWork: invPlanPrefix(updateWork),
  removeWork: invPlanPrefix(removeWork),
  rollbackWork: invPlanPrefix(rollbackWork),
  addStandaloneWork: invPlanPrefix(addStandaloneWork),
  updateStandaloneWork: invPlanPrefix(updateStandaloneWork),
  removeStandaloneWork: invPlanPrefix(removeStandaloneWork),
  getDayEndDraft,
  getUserSettings: (...args) => {
    const [targetUserId, currentUser] = args;
    const tid = String(targetUserId || '');
    const uid = userId(currentUser) || 'anon';
    if (!tid) return getUserSettings(...args);
    return getWpCache().getOrSet(
      `plan:usersettings:${tid}:${uid}`,
      () => getUserSettings(...args),
      180
    );
  },
  updateUserSettings: withInvalidation(updateUserSettings, ([targetUserId]) => ({
    prefixes: [targetUserId ? `plan:usersettings:${String(targetUserId)}` : 'plan:usersettings:'],
  })),
  listVisitQuestionTemplates: (query) => {
    const cache = getWpCache();
    return cache.getOrSet(
      `tpl:vq:${cache.hashQuery(query)}`,
      () => listVisitQuestionTemplates(query),
      300
    );
  },
  createVisitQuestionTemplate: withInvalidation(createVisitQuestionTemplate, { prefixes: ['tpl:vq:'] }),
  updateVisitQuestionTemplate: withInvalidation(updateVisitQuestionTemplate, { prefixes: ['tpl:vq:'] }),
  deleteVisitQuestionTemplate: withInvalidation(deleteVisitQuestionTemplate, { prefixes: ['tpl:vq:'] }),
  listExpenseTemplates: (query) => {
    const cache = getWpCache();
    return cache.getOrSet(
      `tpl:exp:${cache.hashQuery(query)}`,
      () => listExpenseTemplates(query),
      300
    );
  },
  createExpenseTemplate: withInvalidation(createExpenseTemplate, { prefixes: ['tpl:exp:'] }),
  updateExpenseTemplate: withInvalidation(updateExpenseTemplate, { prefixes: ['tpl:exp:'] }),
  deleteExpenseTemplate: withInvalidation(deleteExpenseTemplate, { prefixes: ['tpl:exp:'] }),
  getEligibleManagers: (...args) => {
    const actor = args[0];
    const uid = userId(actor) || 'anon';
    return getWpCache().getOrSet(
      `team:managers:${uid}`,
      () => getEligibleManagers(...args),
      180
    );
  },
  addWorkPlanAuthorityRemark: invPlanPrefix(addWorkPlanAuthorityRemark),
  addVisitAuthorityRemark: invPlanPrefix(addVisitAuthorityRemark),
  addWorkAuthorityRemark: invPlanPrefix(addWorkAuthorityRemark),
  addExpenseAuthorityRemark: invExpenseCross(addExpenseAuthorityRemark),
  getWorkPlanDraft,
  saveWorkPlanDraft,
  deleteWorkPlanDraft,
  getSeniorRemarksFeed,
  addJuniorFollowup: invPlanPrefix(addJuniorFollowup),
  updateSeniorRemarkStatus: invPlanPrefix(updateSeniorRemarkStatus),
  userId,
};
