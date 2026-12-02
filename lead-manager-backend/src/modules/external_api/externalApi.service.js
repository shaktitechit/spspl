/**
 * @fileoverview Core External Lead Ingestion service: deduplication, race-safe Lead creation,
 * sandbox dry-run mode, batch processing, scoped status lookup, audit logs, and usage stats.
 * @module modules/external_api/externalApi.service
 */
const mongoose = require('mongoose');
const { getModels } = require('../../data/mongoRegistry');
const { toPlain } = require('../../utils/mongoJson');
const { generateLeadNo } = require('../../utils/generateLeadNo');
const { logger } = require('../../utils/logger');
const { ApiError } = require('../../utils/ApiError');
const activityService = require('../activity/activity.service');
const notificationService = require('../notifications/notification.service');
const autoEmailService = require('../auto_emails/autoEmail.service');
const cacheService = require('../../services/cache.service');
const {
  resolveOrCreateLeadSource,
  resolveDefaultCompanyId,
  recordKeyUsage,
} = require('./externalApiKey.service');
const {
  sanitizePayloadObject,
  applyFieldMapping,
  mapValidatedToLeadDoc,
} = require('./externalApi.mapper');
const {
  buildExternalLeadSchema,
  formatZodIssues,
} = require('./externalApi.validation');

/**
 * Resolves valid active assignees from an ApiClientKey's default assignment config.
 */
async function resolveDefaultAssignees(apiClient) {
  const { User } = getModels();
  const candidateIds = [];
  if (Array.isArray(apiClient.default_assign_users) && apiClient.default_assign_users.length > 0) {
    candidateIds.push(...apiClient.default_assign_users);
  } else if (apiClient.default_assign_to) {
    candidateIds.push(apiClient.default_assign_to);
  }

  const validIds = [...new Set(candidateIds.map(String).filter((id) => mongoose.Types.ObjectId.isValid(id)))];
  if (validIds.length === 0) {
    return { assigned_to: null, assigned_users: [], assignees: [] };
  }

  const activeUsers = await User.find({
    _id: { $in: validIds },
    is_active: true,
  })
    .select('_id name email')
    .lean();

  if (activeUsers.length === 0) {
    return { assigned_to: null, assigned_users: [], assignees: [] };
  }

  // Preserve original order so primary assignee stays first
  const byId = new Map(activeUsers.map((u) => [String(u._id), u]));
  const ordered = validIds.map((id) => byId.get(id)).filter(Boolean);
  return {
    assigned_to: ordered[0]._id,
    assigned_users: ordered.map((u) => u._id),
    assignees: ordered,
  };
}

/**
 * Checks for an existing duplicate lead according to the API key's deduplication policy.
 */
async function findExistingDuplicate({ validated, apiClient, idempotencyKey = '' }) {
  const { Lead } = getModels();
  const valCfg = apiClient.validation_config || {};
  const strategy = valCfg.dedupe_strategy || 'external_id_or_contact';

  // 1. Always honor explicit Idempotency-Key header
  if (idempotencyKey) {
    const byIdem = await Lead.findOne({
      'external_meta.api_key_id': apiClient._id,
      'external_meta.idempotency_key': idempotencyKey,
      deletedAt: null,
    })
      .select('_id lead_no status name createdAt')
      .lean();
    if (byIdem) return { lead: byIdem, matchedBy: 'idempotency_key' };
  }

  if (strategy === 'none') return null;

  // 2. External ID check
  if (
    validated.external_id &&
    (strategy === 'external_id' || strategy === 'external_id_or_contact')
  ) {
    const byExtId = await Lead.findOne({
      'external_meta.source_code': apiClient.source_code,
      'external_meta.external_id': validated.external_id,
      deletedAt: null,
    })
      .select('_id lead_no status name createdAt')
      .lean();
    if (byExtId) return { lead: byExtId, matchedBy: 'external_id' };
  }

  // 3. Same-source phone/email time-window check
  if (strategy === 'contact_window' || strategy === 'external_id_or_contact') {
    const windowHours = Math.min(Math.max(Number(valCfg.dedupe_window_hours) || 24, 1), 720);
    const since = new Date(Date.now() - windowHours * 3600 * 1000);
    const contactOr = [];
    if (validated.phone) contactOr.push({ phone: validated.phone });
    if (validated.email) contactOr.push({ email: validated.email });

    if (contactOr.length > 0) {
      const byContact = await Lead.findOne({
        'external_meta.source_code': apiClient.source_code,
        deletedAt: null,
        createdAt: { $gte: since },
        $or: contactOr,
      })
        .select('_id lead_no status name createdAt')
        .lean();
      if (byContact) return { lead: byContact, matchedBy: 'contact_window' };
    }
  }

  return null;
}

/**
 * Best-effort async notification dispatch for newly ingested leads.
 */
async function dispatchIngestionNotifications({ plainLead, assignees, sourceName }) {
  if (!Array.isArray(assignees) || assignees.length === 0) return;

  const primary = assignees[0];
  const coNames = assignees.slice(1).map((u) => u.name).filter(Boolean);

  for (let i = 0; i < assignees.length; i++) {
    const recipient = assignees[i];
    const isPrimary = i === 0;
    try {
      await notificationService.createForUser(recipient._id, {
        title: isPrimary ? `New ${sourceName} Lead Assigned` : `Tagged on New ${sourceName} Lead`,
        message: `Lead #${plainLead.lead_no} (${plainLead.name}) was received from ${sourceName}.`,
        type: 'info',
        module: 'lead_manager',
        entity_type: 'lead',
        entity_id: plainLead._id,
      });
    } catch (err) {
      logger.warn(`[ExternalApi] In-app notification failed for user ${recipient._id}: ${err.message}`);
    }

    if (recipient.email && typeof autoEmailService.sendLeadAssignmentEmail === 'function') {
      autoEmailService
        .sendLeadAssignmentEmail({
          lead: plainLead,
          recipientEmail: recipient.email,
          recipientName: recipient.name,
          actor: { name: `${sourceName} API` },
          subject: `[New ${sourceName} Lead] Lead #${plainLead.lead_no} — ${plainLead.name}`,
          badgeLabel: isPrimary ? 'NEW LEAD' : 'COLLABORATOR',
          headerSubtitle: `Inbound lead received via ${sourceName} API`,
          introText: `Lead <strong>#${plainLead.lead_no}</strong> (<strong>${plainLead.name}</strong>${plainLead.company_name ? ` — ${plainLead.company_name}` : ''}) was ingested via <strong>${sourceName}</strong> and assigned to you.`,
          portalHint: 'Log in to Lead Manager to review and follow up promptly.',
          coAssigneeNames: isPrimary ? coNames : [primary.name, ...coNames.filter((n) => n !== recipient.name)].filter(Boolean),
          notes: plainLead.requirement || '',
        })
        .catch((e) => logger.warn(`[ExternalApi] Assignment email failed: ${e.message}`));
    }
  }
}

/**
 * Ingests a single already-validated lead payload for an authenticated API key.
 */
async function ingestSingleLead({
  validated,
  apiClient,
  idempotencyKey = '',
  ipAddress = '',
  rawPayload = null,
  skipCacheInvalidate = false,
}) {
  const { Lead } = getModels();

  // 1. Sandbox / Test key: run dry-run without persisting a real Lead
  if (apiClient.environment === 'test') {
    const previewDoc = mapValidatedToLeadDoc({
      validated,
      apiClient,
      sourceDoc: { _id: apiClient.source_id, name: apiClient.source_name },
      companyId: apiClient.company_id,
      idempotencyKey,
      rawPayload: null,
    });

    return {
      outcome: 'DRY_RUN',
      httpStatus: 200,
      is_duplicate: false,
      dry_run: true,
      lead: null,
      preview: {
        name: previewDoc.name,
        phone: previewDoc.phone,
        email: previewDoc.email,
        company_name: previewDoc.company_name,
        source: previewDoc.source,
        department: previewDoc.department,
        priority: previewDoc.priority,
        tags: previewDoc.tags,
        external_id: validated.external_id || null,
      },
    };
  }

  // 2. Deduplication check
  const duplicate = await findExistingDuplicate({ validated, apiClient, idempotencyKey });
  if (duplicate) {
    return {
      outcome: 'DUPLICATE',
      httpStatus: 200,
      is_duplicate: true,
      matched_by: duplicate.matchedBy,
      lead: toPlain(duplicate.lead),
    };
  }

  // 3. Resolve master references
  const [sourceDoc, companyId, assignment] = await Promise.all([
    resolveOrCreateLeadSource(apiClient.source_name, apiClient.source_code),
    apiClient.company_id ? Promise.resolve(apiClient.company_id) : resolveDefaultCompanyId(),
    resolveDefaultAssignees(apiClient),
  ]);

  const mappedDoc = mapValidatedToLeadDoc({
    validated,
    apiClient,
    sourceDoc,
    companyId,
    idempotencyKey,
    rawPayload,
  });

  const status = assignment.assigned_to ? 'assigned' : 'new';
  const assigned_at = assignment.assigned_to ? new Date() : undefined;

  // 4. Race-safe Lead creation with retry for lead_no collisions
  let createdDoc = null;
  let attempts = 0;

  while (!createdDoc && attempts < 5) {
    attempts++;
    const lead_no = await generateLeadNo(new Date());
    try {
      createdDoc = await Lead.create({
        ...mappedDoc,
        lead_no,
        status,
        assigned_to: assignment.assigned_to,
        assigned_users: assignment.assigned_users,
        assigned_at,
        last_activity_at: new Date(),
      });
    } catch (err) {
      if (err.code === 11000) {
        // Distinguish external_id / idempotency_key race vs lead_no collision
        const keyPattern = err.keyPattern || {};
        if (keyPattern['external_meta.external_id'] || keyPattern['external_meta.idempotency_key']) {
          const winner = await findExistingDuplicate({ validated, apiClient, idempotencyKey });
          if (winner) {
            return {
              outcome: 'DUPLICATE',
              httpStatus: 200,
              is_duplicate: true,
              matched_by: winner.matchedBy,
              lead: toPlain(winner.lead),
            };
          }
        }
        if (attempts < 5) continue;
      }
      throw err;
    }
  }

  const plainLead = toPlain(createdDoc.toObject());

  // 5. Activity log (best-effort)
  await activityService
    .create({
      actor: assignment.assigned_to || undefined,
      entity_type: 'lead',
      entity_id: plainLead._id,
      action: 'created',
      message: `Lead #${plainLead.lead_no} (${plainLead.name}) ingested via External API (${apiClient.source_name} / ${apiClient.name})`,
      new_value: plainLead,
      ip_address: ipAddress,
    })
    .catch((e) => logger.warn(`[ExternalApi] Activity log failed: ${e.message}`));

  // 6. Notifications (best-effort, non-blocking)
  void dispatchIngestionNotifications({
    plainLead,
    assignees: assignment.assignees,
    sourceName: apiClient.source_name,
  });

  // 7. Cache invalidation
  if (!skipCacheInvalidate) {
    await cacheService.invalidateLead(plainLead._id);
  }

  return {
    outcome: 'CREATED',
    httpStatus: 201,
    is_duplicate: false,
    lead: plainLead,
  };
}

/**
 * Processes a batch of leads with per-row Zod validation and partial-success reporting.
 */
async function ingestBatchLeads({ rawLeads = [], apiClient, ipAddress = '' }) {
  const valCfg = apiClient.validation_config || {};
  const schema = buildExternalLeadSchema({
    strictUnknownFields: valCfg.strict_unknown_fields !== false,
    requireExternalId: Boolean(valCfg.require_external_id),
  });

  const results = [];
  const createdIds = [];
  let createdCount = 0;
  let duplicateCount = 0;
  let dryRunCount = 0;
  let failedCount = 0;

  for (let i = 0; i < rawLeads.length; i++) {
    const rawItem = rawLeads[i];
    if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) {
      failedCount++;
      results.push({
        index: i,
        status: 'VALIDATION_FAILED',
        errors: [{ path: `leads[${i}]`, code: 'invalid_type', message: 'Each lead item must be a JSON object' }],
      });
      continue;
    }

    const sanitized = sanitizePayloadObject(rawItem);
    const mapped = applyFieldMapping(sanitized, valCfg.field_mapping);
    const parsed = schema.safeParse(mapped);

    if (!parsed.success) {
      failedCount++;
      results.push({
        index: i,
        external_id: mapped.external_id || null,
        status: 'VALIDATION_FAILED',
        errors: formatZodIssues(parsed.error),
      });
      continue;
    }

    try {
      const itemResult = await ingestSingleLead({
        validated: parsed.data,
        apiClient,
        ipAddress,
        rawPayload: rawItem,
        skipCacheInvalidate: true,
      });

      if (itemResult.outcome === 'CREATED') {
        createdCount++;
        createdIds.push(itemResult.lead._id);
        results.push({
          index: i,
          status: 'CREATED',
          external_id: parsed.data.external_id || null,
          lead_id: itemResult.lead._id,
          lead_no: itemResult.lead.lead_no,
        });
      } else if (itemResult.outcome === 'DUPLICATE') {
        duplicateCount++;
        results.push({
          index: i,
          status: 'DUPLICATE',
          external_id: parsed.data.external_id || null,
          lead_id: itemResult.lead._id,
          lead_no: itemResult.lead.lead_no,
          matched_by: itemResult.matched_by,
        });
      } else if (itemResult.outcome === 'DRY_RUN') {
        dryRunCount++;
        results.push({
          index: i,
          status: 'DRY_RUN',
          external_id: parsed.data.external_id || null,
          preview: itemResult.preview,
        });
      }
    } catch (err) {
      failedCount++;
      logger.error(`[ExternalApi Batch] Item ${i} failed:`, err);
      results.push({
        index: i,
        external_id: parsed.data.external_id || null,
        status: 'ERROR',
        message: err.message || 'Failed to save lead',
      });
    }
  }

  if (createdIds.length > 0) {
    await cacheService.invalidateLeads(createdIds);
  }

  void recordKeyUsage(apiClient._id, {
    ipAddress,
    created: createdCount,
    duplicates: duplicateCount,
    errors: failedCount,
  });

  const summary = {
    total: rawLeads.length,
    created: createdCount,
    duplicate: duplicateCount,
    dry_run: dryRunCount,
    failed: failedCount,
  };

  let logStatus = 'CREATED';
  let httpStatus = 201;

  if (apiClient.environment === 'test') {
    logStatus = failedCount > 0 ? 'PARTIAL_BATCH' : 'DRY_RUN';
    httpStatus = failedCount > 0 && dryRunCount === 0 ? 400 : 200;
  } else if (failedCount === rawLeads.length) {
    logStatus = 'VALIDATION_FAILED';
    httpStatus = 400;
  } else if (failedCount > 0) {
    logStatus = 'PARTIAL_BATCH';
    httpStatus = 207;
  } else if (createdCount === 0 && duplicateCount > 0) {
    logStatus = 'DUPLICATE';
    httpStatus = 200;
  }

  return {
    httpStatus,
    logStatus,
    summary,
    createdIds,
    results,
  };
}

/**
 * Looks up minimal lead status by lead_id, lead_no, or external_id scoped strictly to the caller's API key.
 */
async function getScopedLeadStatus(ref, apiClient) {
  const { Lead } = getModels();
  const cleanRef = String(ref || '').trim();
  if (!cleanRef) {
    throw new ApiError(400, 'Lead reference parameter is required');
  }

  const orConditions = [
    { 'external_meta.external_id': cleanRef },
    { lead_no: cleanRef },
  ];
  if (mongoose.Types.ObjectId.isValid(cleanRef)) {
    orConditions.unshift({ _id: new mongoose.Types.ObjectId(cleanRef) });
  }

  const lead = await Lead.findOne({
    'external_meta.api_key_id': apiClient._id,
    deletedAt: null,
    $or: orConditions,
  })
    .select('_id lead_no status priority department source external_meta.external_id createdAt updatedAt')
    .lean();

  if (!lead) {
    throw new ApiError(404, 'Lead not found for this API key');
  }

  return {
    lead_id: String(lead._id),
    lead_no: lead.lead_no,
    external_id: lead.external_meta?.external_id || null,
    status: lead.status,
    priority: lead.priority,
    department: lead.department,
    source: lead.source,
    created_at: lead.createdAt,
    updated_at: lead.updatedAt,
  };
}

/* ============================================================================
 * ADMIN OBSERVABILITY (LOGS & STATS)
 * ========================================================================== */

/**
 * Paginated, filterable ingestion logs for Admin portal.
 */
async function listLogs({ page = 1, limit = 25, api_key, source_code, status, request_id, from, to } = {}) {
  const { ExternalLeadLog } = getModels();
  const query = {};

  if (api_key && mongoose.Types.ObjectId.isValid(api_key)) {
    query.api_key = new mongoose.Types.ObjectId(api_key);
  }
  if (source_code && source_code !== 'all') {
    query.source_code = String(source_code).trim().toLowerCase();
  }
  if (status && status !== 'all') {
    query.status = String(status).trim().toUpperCase();
  }
  if (request_id && String(request_id).trim()) {
    const escaped = String(request_id).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    query.$or = [
      { request_id: new RegExp(escaped, 'i') },
      { external_id: new RegExp(escaped, 'i') },
      { lead_no: new RegExp(escaped, 'i') },
    ];
  }
  if (from || to) {
    query.createdAt = {};
    if (from) query.createdAt.$gte = new Date(from);
    if (to) {
      const end = new Date(to);
      if (!Number.isNaN(end.getTime())) {
        query.createdAt.$lte = end;
      }
    }
  }

  const take = Math.min(Math.max(parseInt(limit, 10) || 25, 1), 100);
  const currentPage = Math.max(parseInt(page, 10) || 1, 1);
  const skip = (currentPage - 1) * take;

  const [logs, total] = await Promise.all([
    ExternalLeadLog.find(query)
      .populate('api_key', 'name source_name source_code key_prefix environment')
      .populate('lead', 'lead_no name company_name status department')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(take)
      .lean(),
    ExternalLeadLog.countDocuments(query),
  ]);

  return {
    logs: logs.map(toPlain),
    total,
    page: currentPage,
    limit: take,
    total_pages: Math.ceil(total / take) || 1,
  };
}

/**
 * Aggregated External API stats for the Admin Dashboard KPI strip.
 */
async function getStats({ days = 30 } = {}) {
  const { ApiClientKey, ExternalLeadLog } = getModels();
  const safeDays = Math.min(Math.max(parseInt(days, 10) || 30, 1), 365);
  const since = new Date(Date.now() - safeDays * 86400 * 1000);
  const now = new Date();

  const [keyCounts, statusBreakdown, sourceBreakdown] = await Promise.all([
    ApiClientKey.aggregate([
      { $match: { deletedAt: null } },
      {
        $group: {
          _id: null,
          total_keys: { $sum: 1 },
          active_keys: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ['$status', 'active'] },
                    {
                      $or: [
                        { $eq: ['$expires_at', null] },
                        { $gt: ['$expires_at', now] },
                      ],
                    },
                  ],
                },
                1,
                0,
              ],
            },
          },
          live_keys: { $sum: { $cond: [{ $eq: ['$environment', 'live'] }, 1, 0] } },
          test_keys: { $sum: { $cond: [{ $eq: ['$environment', 'test'] }, 1, 0] } },
          revoked_keys: { $sum: { $cond: [{ $eq: ['$status', 'revoked'] }, 1, 0] } },
          lifetime_requests: { $sum: '$stats.total_requests' },
          lifetime_leads_created: { $sum: '$stats.total_leads_created' },
        },
      },
    ]),
    ExternalLeadLog.aggregate([
      { $match: { createdAt: { $gte: since } } },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          avg_duration_ms: { $avg: '$duration_ms' },
        },
      },
    ]),
    ExternalLeadLog.aggregate([
      { $match: { createdAt: { $gte: since }, source_code: { $ne: '' } } },
      {
        $group: {
          _id: '$source_code',
          total: { $sum: 1 },
          created: { $sum: { $cond: [{ $eq: ['$status', 'CREATED'] }, 1, 0] } },
          duplicates: { $sum: { $cond: [{ $eq: ['$status', 'DUPLICATE'] }, 1, 0] } },
          failed: {
            $sum: {
              $cond: [
                { $in: ['$status', ['VALIDATION_FAILED', 'AUTH_FAILED', 'RATE_LIMITED', 'ERROR']] },
                1,
                0,
              ],
            },
          },
        },
      },
      { $sort: { total: -1 } },
      { $limit: 15 },
    ]),
  ]);

  const byStatus = {};
  let windowTotalRequests = 0;
  for (const row of statusBreakdown) {
    byStatus[row._id] = {
      count: row.count,
      avg_duration_ms: Math.round(row.avg_duration_ms || 0),
    };
    windowTotalRequests += row.count;
  }

  const kc = keyCounts[0] || {
    total_keys: 0,
    active_keys: 0,
    live_keys: 0,
    test_keys: 0,
    revoked_keys: 0,
    lifetime_requests: 0,
    lifetime_leads_created: 0,
  };

  return {
    window_days: safeDays,
    keys: {
      total: kc.total_keys,
      active: kc.active_keys,
      live: kc.live_keys,
      test: kc.test_keys,
      revoked: kc.revoked_keys,
    },
    lifetime: {
      total_requests: kc.lifetime_requests,
      total_leads_created: kc.lifetime_leads_created,
    },
    period: {
      total_requests: windowTotalRequests,
      created: byStatus.CREATED?.count || 0,
      duplicates: byStatus.DUPLICATE?.count || 0,
      dry_run: byStatus.DRY_RUN?.count || 0,
      validation_failed: byStatus.VALIDATION_FAILED?.count || 0,
      auth_failed: byStatus.AUTH_FAILED?.count || 0,
      rate_limited: byStatus.RATE_LIMITED?.count || 0,
      errors: byStatus.ERROR?.count || 0,
    },
    by_source: sourceBreakdown.map((s) => ({
      source_code: s._id,
      total: s.total,
      created: s.created,
      duplicates: s.duplicates,
      failed: s.failed,
    })),
  };
}

module.exports = {
  ingestSingleLead,
  ingestBatchLeads,
  getScopedLeadStatus,
  listLogs,
  getStats,
};
