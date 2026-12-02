/**
 * @fileoverview Quotation Management Service — dedicated Expiry Management (Primary Assignee basis)
 * and Approvals Management (Signatory basis) operational queues.
 * @module modules/quotations/quotationManagement.service
 */
const mongoose = require('mongoose');
const { getModels } = require('../../data/mongoRegistry');
const { ApiError } = require('../../utils/ApiError');
const activityService = require('../activity/activity.service');
const cacheService = require('../../services/cache.service');
const {
  isAdmin,
  isManager,
  isCoordinator,
} = require('../../middlewares/leadManagerAuth.middleware');
const {
  getTeamDownlineUserIds,
  asObjectId,
} = require('../team/teamVisibility.service');
const quotationService = require('./quotation.service');

const EXPIRY_ELIGIBLE_STATUSES = ['approved', 'sent', 'in_negotiation', 'expired'];
const APPROVAL_ELIGIBLE_STATUSES = ['draft', 'pending_approval'];
const EXPIRY_ACTION_STATUSES = ['accepted', 'rejected', 'on_hold'];

function escapeRegex(str) {
  return String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function userIdOf(ref) {
  if (!ref) return null;
  if (typeof ref === 'object' && ref._id) return String(ref._id);
  return String(ref);
}

function sanitizeTimeZone(rawTz) {
  const candidate = String(rawTz || 'Asia/Kolkata').trim() || 'Asia/Kolkata';
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: candidate }).format(new Date());
    return candidate;
  } catch {
    return 'Asia/Kolkata';
  }
}

function toYmdInTz(dateInput, timeZone) {
  if (!dateInput) return '';
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', { timeZone }).format(d);
}

function diffYmdDays(laterYmd, earlierYmd) {
  if (!laterYmd || !earlierYmd) return 0;
  const a = new Date(`${laterYmd}T00:00:00Z`).getTime();
  const b = new Date(`${earlierYmd}T00:00:00Z`).getTime();
  if (isNaN(a) || isNaN(b)) return 0;
  return Math.round((a - b) / (1000 * 60 * 60 * 24));
}

/**
 * Enforce role-based scope ceiling:
 * - Admin: organization | team | mine (default: organization)
 * - Manager / Coordinator: team | mine (default: team)
 * - Executive: mine (locked)
 */
function resolveEffectiveScope(user, requestedScope) {
  const raw = String(requestedScope || '').toLowerCase().trim();
  const normalized =
    raw === 'organization' || raw === 'organisation' || raw === 'global'
      ? 'organization'
      : raw === 'team' || raw === 'manager' || raw === 'coordinator'
        ? 'team'
        : raw === 'mine' || raw === 'my' || raw === 'personal'
          ? 'mine'
          : '';

  if (isAdmin(user)) {
    return normalized || 'organization';
  }
  if (isManager(user) || isCoordinator(user)) {
    if (normalized === 'mine') return 'mine';
    return 'team';
  }
  return 'mine';
}

async function getEmailsForUserIds(userIds) {
  if (!Array.isArray(userIds) || userIds.length === 0) return [];
  const { User } = getModels();
  const objIds = userIds.map((id) => asObjectId(id)).filter(Boolean);
  if (objIds.length === 0) return [];
  const users = await User.find({ _id: { $in: objIds } })
    .select('email')
    .lean();
  return users
    .map((u) => String(u.email || '').toLowerCase().trim())
    .filter(Boolean);
}

/**
 * Build strict MongoDB filter scoped ONLY by Primary Assignee (`sales_person_user`, with
 * null-user fallback to `sales_person_email`). Excludes secondary reps, creators, and signatories.
 */
async function buildPrimaryAssigneeScopeFilter(user, effectiveScope) {
  if (effectiveScope === 'organization') {
    return {};
  }

  if (effectiveScope === 'mine') {
    const uid = asObjectId(user._id) || user._id;
    const email = String(user.email || '').toLowerCase().trim();
    if (!email) {
      return { sales_person_user: uid };
    }
    return {
      $or: [
        { sales_person_user: uid },
        {
          $and: [
            { $or: [{ sales_person_user: null }, { sales_person_user: { $exists: false } }] },
            { sales_person_email: new RegExp(`^${escapeRegex(email)}$`, 'i') },
          ],
        },
      ],
    };
  }

  // Team scope: self + active reporting downline
  const teamIds = await getTeamDownlineUserIds(user);
  const teamObjIds = teamIds.map((id) => asObjectId(id)).filter(Boolean);
  const teamEmails = await getEmailsForUserIds(teamIds);
  const selfEmail = String(user.email || '').toLowerCase().trim();
  if (selfEmail && !teamEmails.includes(selfEmail)) {
    teamEmails.push(selfEmail);
  }

  if (teamObjIds.length === 0 && teamEmails.length === 0) {
    return { _id: null };
  }

  const orClauses = [];
  if (teamObjIds.length > 0) {
    orClauses.push({ sales_person_user: { $in: teamObjIds } });
  }
  if (teamEmails.length > 0) {
    orClauses.push({
      $and: [
        { $or: [{ sales_person_user: null }, { sales_person_user: { $exists: false } }] },
        {
          sales_person_email: {
            $in: teamEmails.map((em) => new RegExp(`^${escapeRegex(em)}$`, 'i')),
          },
        },
      ],
    });
  }

  return orClauses.length === 1 ? orClauses[0] : { $or: orClauses };
}

/**
 * Build strict MongoDB filter scoped ONLY by Signatory (`signatory_user` / `signatory_email`).
 * Matches the signatory identity logic used by approve() and reject().
 */
async function buildSignatoryScopeFilter(user, effectiveScope) {
  if (effectiveScope === 'organization') {
    return {};
  }

  if (effectiveScope === 'mine') {
    const uid = asObjectId(user._id) || user._id;
    const email = String(user.email || '').toLowerCase().trim();
    if (!email) {
      return { signatory_user: uid };
    }
    return {
      $or: [
        { signatory_user: uid },
        { signatory_email: new RegExp(`^${escapeRegex(email)}$`, 'i') },
      ],
    };
  }

  // Team scope: self + active reporting downline
  const teamIds = await getTeamDownlineUserIds(user);
  const teamObjIds = teamIds.map((id) => asObjectId(id)).filter(Boolean);
  const teamEmails = await getEmailsForUserIds(teamIds);
  const selfEmail = String(user.email || '').toLowerCase().trim();
  if (selfEmail && !teamEmails.includes(selfEmail)) {
    teamEmails.push(selfEmail);
  }

  if (teamObjIds.length === 0 && teamEmails.length === 0) {
    return { _id: null };
  }

  const orClauses = [];
  if (teamObjIds.length > 0) {
    orClauses.push({ signatory_user: { $in: teamObjIds } });
  }
  if (teamEmails.length > 0) {
    orClauses.push({
      signatory_email: {
        $in: teamEmails.map((em) => new RegExp(`^${escapeRegex(em)}$`, 'i')),
      },
    });
  }

  return orClauses.length === 1 ? orClauses[0] : { $or: orClauses };
}

/**
 * List quotations for Quotation Expiry Management (Today Expiring & Overdue Expiries).
 * Basis: Primary Assignee (sales_person_user).
 */
async function listExpiryManagement(query = {}, user) {
  if (!user || !user._id) {
    throw new ApiError(401, 'Authentication required');
  }

  quotationService.triggerBackgroundAutoExpire();

  const { Lead, LeadQuotation } = getModels();
  const effectiveScope = resolveEffectiveScope(user, query.scope);
  const timeZone = sanitizeTimeZone(query.tz || 'Asia/Kolkata');
  const todayYmd = toYmdInTz(new Date(), timeZone);

  const [scopeFilter, wonOrConvertedLeadIds] = await Promise.all([
    buildPrimaryAssigneeScopeFilter(user, effectiveScope),
    Lead.find({
      deletedAt: null,
      status: { $in: ['won', 'converted'] },
    }).distinct('_id'),
  ]);

  if (scopeFilter._id === null) {
    return {
      items: [],
      counts: { today: 0, overdue: 0, total: 0 },
      meta: {
        scope: effectiveScope,
        basis: 'primary_assignee',
        today_ymd: todayYmd,
        tz: timeZone,
      },
    };
  }

  // Buffer by +2 days to ensure timezone offsets never drop boundary records before YMD bucketing
  const cutoffDate = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
  const andConditions = [
    { deletedAt: null },
    { status: { $in: EXPIRY_ELIGIBLE_STATUSES } },
    {
      $or: [
        { valid_until: { $lte: cutoffDate } },
        { status: 'expired' },
      ],
    },
  ];

  if (wonOrConvertedLeadIds.length > 0) {
    andConditions.push({ lead: { $nin: wonOrConvertedLeadIds } });
  }
  if (Object.keys(scopeFilter).length > 0) {
    andConditions.push(scopeFilter);
  }

  const rawRows = await LeadQuotation.find({ $and: andConditions })
    .select('-revision_history -proforma_details')
    .populate({
      path: 'lead',
      select: 'lead_no name company_name organization_name first_name last_name phone email status priority assigned_to party_id deletedAt',
      populate: [
        { path: 'assigned_to', select: 'name email department' },
        { path: 'party_id', select: 'party_name legal_name' },
      ],
    })
    .populate('sales_person_user', 'name email department phone designation')
    .populate('signatory_user', 'name email department phone designation')
    .populate('created_by', 'name email department')
    .sort({ valid_until: 1, createdAt: -1 })
    .lean();

  const items = [];
  let todayCount = 0;
  let overdueCount = 0;

  for (const row of rawRows) {
    const leadObj = row.lead && typeof row.lead === 'object' ? row.lead : null;
    if (leadObj && (leadObj.deletedAt || ['won', 'converted'].includes(leadObj.status))) {
      continue;
    }

    const validYmd = row.valid_until ? toYmdInTz(row.valid_until, timeZone) : '';
    let bucket = null;
    let daysOverdue = 0;

    if (validYmd) {
      if (validYmd > todayYmd) {
        continue; // Future valid quotation (not expiring today or overdue)
      }
      if (validYmd === todayYmd) {
        bucket = 'today';
        daysOverdue = 0;
        todayCount += 1;
      } else {
        bucket = 'overdue';
        daysOverdue = Math.max(1, diffYmdDays(todayYmd, validYmd));
        overdueCount += 1;
      }
    } else if (row.status === 'expired') {
      bucket = 'overdue';
      daysOverdue = null;
      overdueCount += 1;
    } else {
      continue;
    }

    items.push({
      ...row,
      expiry_bucket: bucket,
      days_overdue: daysOverdue,
    });
  }

  return {
    items,
    counts: {
      today: todayCount,
      overdue: overdueCount,
      total: items.length,
    },
    meta: {
      scope: effectiveScope,
      basis: 'primary_assignee',
      today_ymd: todayYmd,
      tz: timeZone,
    },
  };
}

/**
 * List quotations for Quotation Approvals Management (Draft & Pending Approvals).
 * Basis: Signatory (signatory_user / signatory_email).
 */
async function listApprovalsManagement(query = {}, user) {
  if (!user || !user._id) {
    throw new ApiError(401, 'Authentication required');
  }

  const { LeadQuotation } = getModels();
  const effectiveScope = resolveEffectiveScope(user, query.scope);
  const scopeFilter = await buildSignatoryScopeFilter(user, effectiveScope);

  if (scopeFilter._id === null) {
    return {
      items: [],
      counts: { draft: 0, pending_approval: 0, total: 0 },
      meta: {
        scope: effectiveScope,
        basis: 'signatory',
      },
    };
  }

  const andConditions = [
    { deletedAt: null },
    { status: { $in: APPROVAL_ELIGIBLE_STATUSES } },
  ];

  if (Object.keys(scopeFilter).length > 0) {
    andConditions.push(scopeFilter);
  }

  const items = await LeadQuotation.find({ $and: andConditions })
    .select('-revision_history -proforma_details -validity_extension_history')
    .populate({
      path: 'lead',
      select: 'lead_no name company_name organization_name first_name last_name phone email status priority assigned_to party_id deletedAt',
      populate: [
        { path: 'assigned_to', select: 'name email department' },
        { path: 'party_id', select: 'party_name legal_name' },
      ],
    })
    .populate('sales_person_user', 'name email department phone designation')
    .populate('signatory_user', 'name email department phone designation')
    .populate('created_by', 'name email department')
    .sort({ createdAt: -1 })
    .lean();

  let draftCount = 0;
  let pendingApprovalCount = 0;

  for (const row of items) {
    if (row.status === 'draft') {
      draftCount += 1;
    } else if (row.status === 'pending_approval') {
      pendingApprovalCount += 1;
    }
  }

  return {
    items,
    counts: {
      draft: draftCount,
      pending_approval: pendingApprovalCount,
      total: items.length,
    },
    meta: {
      scope: effectiveScope,
      basis: 'signatory',
    },
  };
}

/**
 * Update quotation lifecycle status from Expiry Management (accepted | rejected | on_hold).
 * Accessible to Admin, Manager/Coordinator (for team quotations), Primary Assignee, or Creator.
 */
async function updateExpiryStatus(quotationId, body = {}, user) {
  if (!quotationId || !mongoose.Types.ObjectId.isValid(quotationId)) {
    throw new ApiError(400, 'Invalid quotation ID format');
  }

  const targetStatus = String(body.status || '').toLowerCase().trim();
  if (!EXPIRY_ACTION_STATUSES.includes(targetStatus)) {
    throw new ApiError(
      400,
      `Invalid status. Must be one of: ${EXPIRY_ACTION_STATUSES.join(', ')}`
    );
  }

  const { Lead, LeadQuotation } = getModels();
  const quotation = await LeadQuotation.findOne({ _id: quotationId, deletedAt: null });
  if (!quotation) {
    throw new ApiError(404, 'Quotation not found');
  }

  if (quotation.status === 'converted') {
    throw new ApiError(400, 'No further actions allowed: this quotation has already been converted to an order');
  }

  if (['draft', 'pending_approval'].includes(quotation.status)) {
    throw new ApiError(
      400,
      'Quotation must be approved before marking it accepted, rejected, or on hold'
    );
  }

  // Strict authorization: Admin, Manager/Coordinator within team scope, Primary Assignee, or Creator
  const actorId = String(user._id);
  const actorEmail = String(user.email || '').toLowerCase().trim();
  const primaryId = userIdOf(quotation.sales_person_user);
  const primaryEmail = String(quotation.sales_person_email || '').toLowerCase().trim();
  const creatorId = userIdOf(quotation.created_by);

  const isPrimaryAssignee =
    (primaryId && primaryId === actorId) ||
    (!primaryId && primaryEmail && actorEmail && primaryEmail === actorEmail);
  const isCreator = Boolean(creatorId && creatorId === actorId);

  let authorized = isAdmin(user) || isPrimaryAssignee || isCreator;
  if (!authorized && (isManager(user) || isCoordinator(user))) {
    const teamIds = await getTeamDownlineUserIds(user);
    const teamSet = new Set(teamIds.map(String));
    const teamEmails = new Set(await getEmailsForUserIds(teamIds));
    authorized =
      (primaryId && teamSet.has(primaryId)) ||
      (creatorId && teamSet.has(creatorId)) ||
      (primaryEmail && teamEmails.has(primaryEmail));
  }

  if (!authorized) {
    throw new ApiError(
      403,
      'You do not have permission to update this quotation status'
    );
  }

  const previousStatus = quotation.status;
  const reasonText = String(body.lost_reason || body.reason || body.notes || '').trim();

  quotation.status = targetStatus;
  if (targetStatus === 'rejected' && reasonText) {
    quotation.lost_reason = reasonText;
  }
  quotation.updated_by = user._id;
  await quotation.save();

  // Sync linked lead status when accepted or rejected
  const lead = quotation.lead
    ? await Lead.findOne({ _id: quotation.lead, deletedAt: null })
    : null;

  if (lead && !['won', 'converted'].includes(lead.status)) {
    const previousLeadStatus = lead.status;
    if (targetStatus === 'accepted') {
      lead.status = 'won';
      lead.last_activity_at = new Date();
      await lead.save();

      if (previousLeadStatus !== 'won') {
        await activityService.create({
          entity_type: 'lead',
          entity_id: lead._id,
          action: 'status_changed',
          actor: user._id,
          message: `Quotation #${quotation.quotation_no} accepted — lead marked as 'won'`,
          old_value: { status: previousLeadStatus },
          new_value: {
            status: 'won',
            quotation_id: quotation._id,
            quotation_no: quotation.quotation_no,
          },
        });
      }
    } else if (targetStatus === 'rejected') {
      lead.status = 'lost';
      if (reasonText) {
        lead.lost_reason = reasonText;
      }
      lead.last_activity_at = new Date();
      await lead.save();

      if (previousLeadStatus !== 'lost') {
        await activityService.create({
          entity_type: 'lead',
          entity_id: lead._id,
          action: 'status_changed',
          actor: user._id,
          message: `Quotation #${quotation.quotation_no} rejected by customer — lead marked as 'lost'`,
          old_value: { status: previousLeadStatus },
          new_value: {
            status: 'lost',
            quotation_id: quotation._id,
            quotation_no: quotation.quotation_no,
            ...(lead.lost_reason ? { lost_reason: lead.lost_reason } : {}),
          },
        });
      }
    } else if (targetStatus === 'on_hold') {
      lead.last_activity_at = new Date();
      await lead.save();
    }
  }

  let activityMessage = `Quotation #${quotation.quotation_no} marked as '${targetStatus.toUpperCase()}'`;
  if (targetStatus === 'rejected' && reasonText) {
    activityMessage = `Quotation #${quotation.quotation_no} marked as REJECTED/LOST. Reason: ${reasonText}`;
  } else if (targetStatus === 'on_hold' && reasonText) {
    activityMessage = `Quotation #${quotation.quotation_no} placed ON HOLD. Reason: ${reasonText}`;
  }

  await activityService.create({
    entity_type: quotation.lead ? 'lead' : 'quotation',
    entity_id: quotation.lead || quotation._id,
    action: 'status_changed',
    actor: user._id,
    message: activityMessage,
    old_value: { status: previousStatus },
    new_value: {
      quotation_id: quotation._id,
      quotation_no: quotation.quotation_no,
      grand_total: quotation.grand_total,
      status: targetStatus,
      ...(reasonText ? { reason: reasonText } : {}),
    },
  });

  await cacheService.invalidateQuotation(quotation._id, quotation.lead);
  if (quotation.lead) {
    await cacheService.invalidateLead(quotation.lead);
  }

  return quotationService.getById(quotation._id, user);
}

module.exports = {
  resolveEffectiveScope,
  listExpiryManagement,
  listApprovalsManagement,
  updateExpiryStatus,
};
