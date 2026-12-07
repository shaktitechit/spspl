/**
 * @fileoverview Order workflow engine backed by OrderWorkflow history.
 * @module modules/workflow/workflow.service
 */
const mongoose = require('mongoose');
const { getModels } = require('../../data/mongoRegistry');
const { toPlain } = require('../../utils/mongoJson');
const { ApiError } = require('../../utils/ApiError');
const rules = require('./workflow.rules');
const activityService = require('../activity/activity.service');
const notificationHelper = require('../../utils/notificationHelper');
const flagService = require('../flags/flag.service');
const workflowQueue = require('../../queues/workflow.queue');
const {
  getOpmsAccessRoles,
  primaryOpmsRole,
  hasOpmsAccess,
} = require('../../middlewares/opmsAuth.middleware');
const {
  WORKFLOW_JOB_TYPES,
  ORDER_STATUS,
  transitionSpec,
  workflowActionLabel,
  deriveOrderPatches,
  currentOrderStatus,
  normalizeOrderStatus,
  normalizeWorkflowStageValue,
} = require('./workflow.constants');
const { ORDER_LIFECYCLE_STATUS, ORDER_WORKFLOW_STAGE, normalizeOrderWorkflowFields } = require('../orders/order.constants');

function workflowRole(roleOrDept) {
  return ['sales', 'admin', 'super_admin', 'finance', 'account', 'dispatch'].includes(roleOrDept)
    ? (roleOrDept === 'super_admin' ? 'admin' : roleOrDept)
    : 'admin';
}

function currentLegacyStatus(order) {
  return currentOrderStatus(order);
}

function resolveActorIdentity(dbUser, actorUser) {
  const base = dbUser ? { ...dbUser } : {};
  if (actorUser && typeof actorUser === 'object') {
    if (Array.isArray(actorUser.portals)) base.portals = actorUser.portals;
    if (actorUser.email) base.email = actorUser.email;
    if (actorUser.name) base.name = actorUser.name;
  }
  return base;
}

async function transitionOrderStatus(params) {
  const conn = mongoose.connection;
  const isStandalone = conn && conn.client && conn.client.topology && conn.client.topology.description && conn.client.topology.description.type === 'Single';

  const runWithOrWithoutSession = async (session) => {
    const {
      orderId,
      nextStatus,
      userId,
      remarks,
      rejectionReason,
      ip_address: ipAddress,
      user_agent: userAgent,
      _systemCall,
      actorUser,
    } = params;

    const {
      User,
      Order,
      OrderFlag,
      OrderStatusHistory,
      OrderWorkflow,
      OrderDispatch,
      TransportShipment,
    } = getModels();

    const actorQuery = User.findOne({ _id: userId, is_active: { $ne: false } });
    if (session) actorQuery.session(session);
    const actor = await actorQuery.lean();
    const dbUser = actor ? toPlain(actor) : null;
    if (!dbUser || !dbUser.is_active) throw new ApiError(401, 'Unauthorized');

    const user = resolveActorIdentity(dbUser, actorUser);
    const actorRoles = getOpmsAccessRoles(user);
    const actorPrimaryRole = primaryOpmsRole(user);
    if (!_systemCall && !hasOpmsAccess(user)) {
      throw new ApiError(
        403,
        'Your user has no opms portal access_roles; assign portal access before using workflow transitions.'
      );
    }

    const docQuery = Order.findById(orderId);
    if (session) docQuery.session(session);
    const doc = await docQuery;
    if (!doc) throw new ApiError(404, 'Order not found');

    const requestedStatus = String(nextStatus);
    const canonicalStatus = normalizeOrderStatus(requestedStatus);
    const fromStatus = currentOrderStatus(doc);
    const fromCanonical = normalizeOrderStatus(fromStatus);

    if (fromCanonical === canonicalStatus) {
      if (_systemCall) {
        normalizeOrderWorkflowFields(doc);
        if (doc.isModified()) {
          await doc.save(session ? { session } : {});
        }
        return toPlain(doc.toObject());
      }
      if (normalizeOrderStatus(doc.status) === canonicalStatus && requestedStatus === String(doc.status || '')) {
        throw new ApiError(400, 'Order is already in this status');
      }
    }

    if (!_systemCall && !rules.isTransitionAllowed(fromCanonical, canonicalStatus)) {
      throw new ApiError(400, `Transition from "${fromStatus}" to "${requestedStatus}" is not allowed`);
    }
    if (!_systemCall && !rules.rolesAllowTransition(actorRoles, fromCanonical, canonicalStatus)) {
      throw new ApiError(403, 'Your opms portal role cannot perform this transition', {
        access_roles: actorRoles,
        order_status: fromStatus,
        next_status: requestedStatus,
      });
    }

    const lifecycleLockStatuses = new Set([
      ORDER_STATUS.ON_HOLD,
      ORDER_STATUS.CANCELLED,
      ORDER_STATUS.FINANCE_REJECTED,
      ORDER_STATUS.ACCOUNT_REJECTED,
    ]);
    if (!_systemCall && lifecycleLockStatuses.has(canonicalStatus)) {
      const submittedDispatchQuery = OrderDispatch.findOne({
        order: orderId,
        deletedAt: null,
        dispatch_status: { $in: ['submitted', 'transport_created'] },
      }).select('_id dispatch_status');
      if (session) submittedDispatchQuery.session(session);
      const submittedDispatch = await submittedDispatchQuery.lean();
      if (submittedDispatch) {
        throw new ApiError(
          409,
          'Cannot hold, cancel, or reject an order after a dispatch batch has been created and submitted',
          {
            dispatch_id: String(submittedDispatch._id),
            dispatch_status: submittedDispatch.dispatch_status,
          },
        );
      }
    }

    if (canonicalStatus === ORDER_STATUS.FINANCE_REJECTED) {
      const reason = rejectionReason ?? remarks;
      if (!reason || !String(reason).trim()) {
        throw new ApiError(400, 'Finance rejection must include rejection_reason');
      }
    }

    const blockingFlagsQuery = OrderFlag.find({
      order: orderId,
      status: 'open',
      blocks_order: true,
    });
    if (session) blockingFlagsQuery.session(session);
    const blockingFlags = await blockingFlagsQuery.lean();

    for (const flag of blockingFlags) {
      if (rules.flagBlocksTransition(flag.flag_type, canonicalStatus)) {
        throw new ApiError(409, `Open blocking flag "${flag.flag_type}" prevents this transition`);
      }
    }

    const spec = transitionSpec(requestedStatus);
    const previousStage = normalizeWorkflowStageValue(doc.workflow_stage);
    const patches = deriveOrderPatches(requestedStatus, spec.canonicalStatus);

    let draftDispatchIdsToCancel = [];
    if (canonicalStatus === ORDER_STATUS.CANCELLED) {
      const draftDispatchesQuery = OrderDispatch.find({
        order: orderId,
        dispatch_status: 'draft',
        deletedAt: null,
      }).select('_id');
      if (session) draftDispatchesQuery.session(session);
      const draftDispatches = await draftDispatchesQuery.lean();
      draftDispatchIdsToCancel = draftDispatches.map((d) => d._id);
    }

    if (
      rules.ROLLBACK_ELIGIBLE_STATUSES.has(canonicalStatus)
      && !rules.ROLLBACK_ELIGIBLE_STATUSES.has(fromCanonical)
    ) {
      const anySubmittedQuery = OrderDispatch.findOne({
        order: orderId,
        deletedAt: null,
        dispatch_status: { $in: ['submitted', 'transport_created'] },
      }).select('_id');
      if (session) anySubmittedQuery.session(session);
      const anySubmitted = await anySubmittedQuery.lean();
      const hasDispatchedQty = (doc.order_items || []).some(
        (item) => Number(item?.dispatched_quantity || 0) > 0,
      );
      const hasDispatchProgress = ['partial', 'completed'].includes(String(doc.dispatch_status || ''));

      doc.rollback_snapshot = {
        status: fromStatus,
        lifecycle_status: doc.lifecycle_status,
        workflow_stage: previousStage,
        current_action: doc.current_action,
        process_stage: doc.process_stage,
        finance_approval_status: doc.finance_approval_status,
        account_approval_status: doc.account_approval_status,
        admin_approval_status: doc.admin_approval_status,
        dispatch_status: doc.dispatch_status,
        pending_with_role: doc.pending_with_role,
        current_department: doc.current_department,
        had_submitted_dispatch: Boolean(anySubmitted || hasDispatchedQty || hasDispatchProgress),
        cancelled_dispatch_ids: draftDispatchIdsToCancel,
        captured_from_status: fromStatus,
        captured_at: new Date(),
        captured_by: userId,
      };
    }

    doc.status = spec.canonicalStatus;
    doc.lifecycle_status = spec.lifecycle_status;
    doc.workflow_stage = spec.workflow_stage;
    doc.current_action = patches.current_action || spec.current_action;
    doc.current_revision = Number(doc.current_revision || 1) + 1;
    doc.updated_by = userId;
    if (spec.dispatch_status) doc.dispatch_status = spec.dispatch_status;
    if (spec.delivery_status) doc.delivery_status = spec.delivery_status;
    if (patches.dispatch_status) doc.dispatch_status = patches.dispatch_status;
    if (patches.finance_approval_status) doc.finance_approval_status = patches.finance_approval_status;
    if (patches.account_approval_status) doc.account_approval_status = patches.account_approval_status;
    if (patches.pending_with_role) doc.pending_with_role = patches.pending_with_role;
    if (patches.current_department) doc.current_department = patches.current_department;
    if (remarks !== undefined) doc.remarks = remarks;

    await doc.save(session ? { session } : {});

    if (canonicalStatus === ORDER_STATUS.CANCELLED) {
      await OrderDispatch.updateMany(
        { order: orderId, dispatch_status: { $ne: 'cancelled' }, deletedAt: null },
        { $set: { dispatch_status: 'cancelled' } },
        session ? { session } : {},
      );
    }

    if (canonicalStatus === ORDER_STATUS.DELIVERED) {
      await TransportShipment.updateMany(
        { order: orderId, shipment_status: { $nin: ['delivered', 'delivery_failed', 'returned'] }, deletedAt: null },
        { $set: { shipment_status: 'delivered', actual_delivery_date: new Date() } },
        session ? { session } : {},
      );
    } else if (canonicalStatus === ORDER_STATUS.IN_TRANSIT) {
      await TransportShipment.updateMany(
        { order: orderId, shipment_status: { $nin: ['delivered', 'delivery_failed', 'returned', 'in_transit'] }, deletedAt: null },
        { $set: { shipment_status: 'in_transit' } },
        session ? { session } : {},
      );
    }

    await OrderWorkflow.create(
      [
        {
          order: orderId,
          action_by: userId,
          role: workflowRole(actorPrimaryRole || 'admin'),
          action: workflowActionLabel(requestedStatus, spec),
          from_stage: previousStage,
          to_stage: spec.workflow_stage,
          from_status: fromStatus,
          to_status: spec.canonicalStatus,
          reason_code: rejectionReason ? 'rejection' : undefined,
          remarks: remarks || '',
          revision_number: doc.current_revision,
          ip_address: ipAddress,
          user_agent: userAgent,
          metadata: {
            requested_status: requestedStatus,
            canonical_status: spec.canonicalStatus,
          },
        },
      ],
      session ? { session } : {},
    );

    await OrderStatusHistory.create(
      [
        {
          order: orderId,
          from_status: fromStatus,
          to_status: spec.canonicalStatus,
          changed_by: userId,
          remarks: remarks || '',
        },
      ],
      session ? { session } : {},
    );

    await activityService.create(
      {
        actor: userId,
        entity_type: 'order',
        entity_id: orderId,
        action: 'status_changed',
        message: `Order moved ${fromStatus} -> ${spec.canonicalStatus}`,
        old_value: { status: fromStatus },
        new_value: {
          status: spec.canonicalStatus,
          requested_status: requestedStatus,
          workflow_stage: spec.workflow_stage,
          lifecycle_status: spec.lifecycle_status,
        },
        ip_address: ipAddress,
        user_agent: userAgent,
      },
      session ? { session } : {},
    );

    const latestOrderQuery = Order.findById(orderId).lean();
    if (session) latestOrderQuery.session(session);
    const latestOrder = await latestOrderQuery;
    const finalOrder = latestOrder ? toPlain(latestOrder) : null;

    return {
      finalOrder,
      notificationPayload: {
        order: finalOrder,
        fromStatus,
        nextStatus: spec.canonicalStatus,
        actorId: userId,
      },
    };
  };

  let finalOrder = null;
  let notificationPayload = null;

  if (isStandalone) {
    const res = await runWithOrWithoutSession(null);
    finalOrder = res.finalOrder;
    notificationPayload = res.notificationPayload;
  } else {
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const res = await runWithOrWithoutSession(session);
        finalOrder = res.finalOrder;
        notificationPayload = res.notificationPayload;
      });
    } finally {
      session.endSession();
    }
  }

  if (notificationPayload) {
    await notificationHelper.notifyOrderTransition(notificationPayload);
  }

  if (!params._systemCall) {
    try {
      const { sendWorkflowEmail } = require('../../utils/workflowEmail.helper');
      const emailScopeMap = {
        [ORDER_STATUS.ON_HOLD]: 'on_hold',
        [ORDER_STATUS.CANCELLED]: 'cancelled',
        [ORDER_STATUS.DELIVERED]: 'delivered',
        [ORDER_STATUS.IN_TRANSIT]: 'in_transit',
        [ORDER_STATUS.FINANCE_REJECTED]: 'finance_rejected',
        [ORDER_STATUS.ACCOUNT_REJECTED]: 'account_rejected',
      };
      const scope = emailScopeMap[notificationPayload?.nextStatus];
      if (scope) {
        await sendWorkflowEmail({
          orderId: params.orderId,
          scope,
          emailOptions: params.email_options,
          actorUser: params.actorUser,
          remarks: params.remarks || params.rejectionReason,
        });
      }
    } catch (_wfEmailErr) {
      const { logger } = require('../../config/logger');
      if (logger) {
        logger.error(`[workflow.transitionOrderStatus] Email notification error: ${_wfEmailErr?.message}`);
      }
    }
  }

  await workflowQueue.enqueuePostTransition({
    orderId: params.orderId,
    fromStatus: notificationPayload?.fromStatus,
    nextStatus: notificationPayload?.nextStatus,
    actorId: params.userId,
  });

  return finalOrder;
}

/**
 * Roll back a cancelled or rejected order to its pre-terminal state.
 * Blocked if a dispatch batch was already created and submitted.
 */
async function rollbackOrderStatus(params) {
  const conn = mongoose.connection;
  const isStandalone =
    conn &&
    conn.client &&
    conn.client.topology &&
    conn.client.topology.description &&
    conn.client.topology.description.type === 'Single';

  const runWithOrWithoutSession = async (session) => {
    const {
      orderId,
      userId,
      reason,
      targetStatus,
      ip_address: ipAddress,
      user_agent: userAgent,
      actorUser,
    } = params;

    const trimmedReason = String(reason || '').trim();
    if (!trimmedReason) {
      throw new ApiError(400, 'Rollback reason is required');
    }

    const {
      User,
      Order,
      OrderStatusHistory,
      OrderWorkflow,
      OrderDispatch,
      TransportShipment,
    } = getModels();

    const actorQuery = User.findOne({ _id: userId, is_active: { $ne: false } });
    if (session) actorQuery.session(session);
    const actor = await actorQuery.lean();
    const dbUser = actor ? toPlain(actor) : null;
    if (!dbUser || !dbUser.is_active) throw new ApiError(401, 'Unauthorized');

    const user = resolveActorIdentity(dbUser, actorUser);
    const actorRoles = getOpmsAccessRoles(user);
    const actorPrimaryRole = primaryOpmsRole(user);
    if (!hasOpmsAccess(user)) {
      throw new ApiError(
        403,
        'Your user has no opms portal access_roles; assign portal access before rolling back orders.',
      );
    }

    const docQuery = Order.findById(orderId);
    if (session) docQuery.session(session);
    const doc = await docQuery;
    if (!doc || doc.deletedAt) throw new ApiError(404, 'Order not found');

    const fromStatus = currentOrderStatus(doc);
    const fromCanonical = normalizeOrderStatus(fromStatus);

    if (!rules.ROLLBACK_ELIGIBLE_STATUSES.has(fromCanonical)) {
      throw new ApiError(
        409,
        `Only cancelled or rejected orders can be rolled back (current status: "${fromStatus}")`,
      );
    }

    if (!rules.rolesAllowRollback(actorRoles, fromCanonical)) {
      throw new ApiError(403, 'Your opms portal role cannot roll back this order', {
        access_roles: actorRoles,
        order_status: fromStatus,
      });
    }

    // Hard guard: disallow rollback if dispatch was created and submitted before cancel/reject
    if (doc.rollback_snapshot?.had_submitted_dispatch) {
      throw new ApiError(
        409,
        'Cannot roll back an order after a dispatch batch was created and submitted',
      );
    }

    const submittedDispatchQuery = OrderDispatch.findOne({
      order: orderId,
      deletedAt: null,
      dispatch_status: { $in: ['submitted', 'transport_created'] },
    }).select('_id dispatch_status');
    if (session) submittedDispatchQuery.session(session);
    const submittedDispatch = await submittedDispatchQuery.lean();
    if (submittedDispatch) {
      throw new ApiError(
        409,
        'Cannot roll back an order after a dispatch batch has been created and submitted',
        {
          dispatch_id: String(submittedDispatch._id),
          dispatch_status: submittedDispatch.dispatch_status,
        },
      );
    }

    const hasDispatchedQty = (doc.order_items || []).some(
      (item) => Number(item?.dispatched_quantity || 0) > 0,
    );
    if (hasDispatchedQty || ['partial', 'completed'].includes(String(doc.dispatch_status || ''))) {
      throw new ApiError(
        409,
        'Cannot roll back an order that already has dispatched quantities',
      );
    }

    const shipmentQuery = TransportShipment.findOne({
      order: orderId,
      deletedAt: null,
      shipment_status: { $ne: 'cancelled' },
    }).select('_id shipment_status');
    if (session) shipmentQuery.session(session);
    const activeShipment = await shipmentQuery.lean();
    if (activeShipment) {
      throw new ApiError(
        409,
        'Cannot roll back an order with an active transport shipment',
      );
    }

    const snapshot = doc.rollback_snapshot && doc.rollback_snapshot.status
      ? doc.rollback_snapshot
      : null;
    const isAdminOrSuper = actorRoles.some((r) => r === 'admin' || r === 'super_admin');

    let resolvedTargetStatus = null;
    if (targetStatus && String(targetStatus).trim()) {
      if (!isAdminOrSuper) {
        throw new ApiError(403, 'Only admin or super_admin can specify a custom rollback target status');
      }
      resolvedTargetStatus = normalizeOrderStatus(String(targetStatus).trim());
    } else if (snapshot?.status) {
      resolvedTargetStatus = normalizeOrderStatus(snapshot.status);
    } else {
      // Legacy fallback: look up latest OrderWorkflow before entering the terminal state
      const wfQuery = OrderWorkflow.findOne({
        order: orderId,
        to_status: fromCanonical,
      }).sort({ createdAt: -1 });
      if (session) wfQuery.session(session);
      const lastWf = await wfQuery.lean();
      if (lastWf?.from_status && !rules.ROLLBACK_ELIGIBLE_STATUSES.has(normalizeOrderStatus(lastWf.from_status))) {
        resolvedTargetStatus = normalizeOrderStatus(lastWf.from_status);
      } else {
        const histQuery = OrderStatusHistory.findOne({
          order: orderId,
          to_status: fromCanonical,
        }).sort({ createdAt: -1 });
        if (session) histQuery.session(session);
        const lastHist = await histQuery.lean();
        if (lastHist?.from_status && !rules.ROLLBACK_ELIGIBLE_STATUSES.has(normalizeOrderStatus(lastHist.from_status))) {
          resolvedTargetStatus = normalizeOrderStatus(lastHist.from_status);
        }
      }
    }

    if (!resolvedTargetStatus) {
      throw new ApiError(
        409,
        'Unable to determine previous pre-terminal status for rollback',
      );
    }

    if (rules.ROLLBACK_BLOCKED_TARGET_STATUSES.has(resolvedTargetStatus)) {
      throw new ApiError(
        409,
        `Cannot roll back order to "${resolvedTargetStatus}"`,
      );
    }

    const spec = transitionSpec(resolvedTargetStatus);
    const previousStage = normalizeWorkflowStageValue(doc.workflow_stage);
    const useSnapshotFields = Boolean(
      snapshot && normalizeOrderStatus(snapshot.status) === spec.canonicalStatus,
    );

    doc.status = spec.canonicalStatus;
    doc.lifecycle_status = useSnapshotFields && snapshot.lifecycle_status
      ? snapshot.lifecycle_status
      : spec.lifecycle_status;
    doc.workflow_stage = useSnapshotFields && snapshot.workflow_stage
      ? snapshot.workflow_stage
      : spec.workflow_stage;
    doc.current_action = useSnapshotFields && snapshot.current_action
      ? snapshot.current_action
      : spec.current_action;

    if (useSnapshotFields) {
      if (snapshot.process_stage !== undefined) doc.process_stage = snapshot.process_stage;
      if (snapshot.finance_approval_status) doc.finance_approval_status = snapshot.finance_approval_status;
      if (snapshot.account_approval_status) doc.account_approval_status = snapshot.account_approval_status;
      if (snapshot.admin_approval_status) doc.admin_approval_status = snapshot.admin_approval_status;
      if (snapshot.dispatch_status) doc.dispatch_status = snapshot.dispatch_status;
      if (snapshot.pending_with_role) doc.pending_with_role = snapshot.pending_with_role;
      if (snapshot.current_department) doc.current_department = snapshot.current_department;
    }

    if (fromCanonical === ORDER_STATUS.FINANCE_REJECTED && doc.finance_approval_status === 'rejected') {
      doc.finance_approval_status = 'pending';
    }
    if (fromCanonical === ORDER_STATUS.ACCOUNT_REJECTED && doc.account_approval_status === 'rejected') {
      doc.account_approval_status = 'pending';
    }

    const cancelledDispatchIds =
      fromCanonical === ORDER_STATUS.CANCELLED && Array.isArray(snapshot?.cancelled_dispatch_ids)
        ? snapshot.cancelled_dispatch_ids
        : [];

    doc.current_revision = Number(doc.current_revision || 1) + 1;
    doc.updated_by = userId;
    doc.remarks = trimmedReason;
    doc.last_rollback_at = new Date();
    doc.last_rollback_by = userId;
    doc.last_rollback_reason = trimmedReason;
    doc.rollback_count = Number(doc.rollback_count || 0) + 1;
    doc.rollback_snapshot = undefined;

    await doc.save(session ? { session } : {});

    if (cancelledDispatchIds.length > 0) {
      await OrderDispatch.updateMany(
        {
          _id: { $in: cancelledDispatchIds },
          order: orderId,
          dispatch_status: 'cancelled',
          deletedAt: null,
        },
        { $set: { dispatch_status: 'draft' } },
        session ? { session } : {},
      );
    }

    await OrderWorkflow.create(
      [
        {
          order: orderId,
          action_by: userId,
          role: workflowRole(actorPrimaryRole || 'admin'),
          action: 'rolled_back',
          from_stage: previousStage,
          to_stage: doc.workflow_stage,
          from_status: fromStatus,
          to_status: doc.status,
          reason_code: 'rollback',
          remarks: trimmedReason,
          revision_number: doc.current_revision,
          ip_address: ipAddress,
          user_agent: userAgent,
          metadata: {
            rollback_from: fromStatus,
            rollback_to: doc.status,
            restored_dispatch_ids: cancelledDispatchIds.map(String),
          },
        },
      ],
      session ? { session } : {},
    );

    await OrderStatusHistory.create(
      [
        {
          order: orderId,
          from_status: fromStatus,
          to_status: doc.status,
          changed_by: userId,
          remarks: `Rollback: ${trimmedReason}`,
        },
      ],
      session ? { session } : {},
    );

    await activityService.create(
      {
        actor: userId,
        entity_type: 'order',
        entity_id: orderId,
        action: 'status_changed',
        message: `Order rolled back ${fromStatus} -> ${doc.status}`,
        old_value: { status: fromStatus },
        new_value: {
          status: doc.status,
          workflow_stage: doc.workflow_stage,
          lifecycle_status: doc.lifecycle_status,
          rollback_reason: trimmedReason,
        },
        ip_address: ipAddress,
        user_agent: userAgent,
      },
      session ? { session } : {},
    );

    const latestOrderQuery = Order.findById(orderId).lean();
    if (session) latestOrderQuery.session(session);
    const latestOrder = await latestOrderQuery;
    const finalOrder = latestOrder ? toPlain(latestOrder) : null;

    return {
      finalOrder,
      notificationPayload: {
        order: finalOrder,
        fromStatus,
        nextStatus: doc.status,
        actorId: userId,
      },
    };
  };

  let finalOrder = null;
  let notificationPayload = null;

  if (isStandalone) {
    const res = await runWithOrWithoutSession(null);
    finalOrder = res.finalOrder;
    notificationPayload = res.notificationPayload;
  } else {
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const res = await runWithOrWithoutSession(session);
        finalOrder = res.finalOrder;
        notificationPayload = res.notificationPayload;
      });
    } finally {
      session.endSession();
    }
  }

  if (notificationPayload) {
    await notificationHelper.notifyOrderTransition(notificationPayload);
  }

  try {
    const { sendWorkflowEmail } = require('../../utils/workflowEmail.helper');
    await sendWorkflowEmail({
      orderId: params.orderId,
      scope: 'rollback',
      emailOptions: params.email_options,
      actorUser: params.actorUser,
      remarks: params.reason,
    });
  } catch (_wfEmailErr) {
    const { logger } = require('../../config/logger');
    if (logger) {
      logger.error(`[workflow.rollbackOrderStatus] Email notification error: ${_wfEmailErr?.message}`);
    }
  }

  await workflowQueue.enqueuePostTransition({
    orderId: params.orderId,
    fromStatus: notificationPayload?.fromStatus,
    nextStatus: notificationPayload?.nextStatus,
    actorId: params.userId,
  });

  return finalOrder;
}

async function processWorkflowJob({ type, payload = {} }) {
  switch (type) {
    case 'submit_transition': {
      const orderId = payload.orderId;
      if (!orderId) throw new Error('submit_transition requires orderId');
      await transitionOrderStatus({
        orderId,
        nextStatus: ORDER_STATUS.SUBMITTED,
        userId: payload.userId,
        remarks: payload.remarks,
        ip_address: payload.ip_address,
        user_agent: payload.user_agent,
        actorUser: payload.actorUser || (payload.portals ? { portals: payload.portals } : undefined),
      });
      return { orderId };
    }
    case WORKFLOW_JOB_TYPES.RECOMPUTE_FLAG_AGGREGATES: {
      const orderId = payload.orderId;
      if (!orderId) throw new Error('recompute_flag_aggregates requires orderId');
      await flagService.recomputeOrderFlagAggregates(orderId);
      return { orderId };
    }
    case WORKFLOW_JOB_TYPES.POST_TRANSITION: {
      const orderId = payload.orderId;
      if (!orderId) throw new Error('post_transition requires orderId');

      await flagService.recomputeOrderFlagAggregates(orderId);
      const { scheduleProcessStageRefresh } = require('../orders/processStage.jobs');
      await scheduleProcessStageRefresh(orderId, 'workflow_post_transition');
      return {
        orderId,
        fromStatus: payload.fromStatus,
        nextStatus: payload.nextStatus,
        actorId: payload.actorId,
      };
    }
    default:
      throw new Error(`Unknown workflow job type: ${type}`);
  }
}

module.exports = {
  transitionOrderStatus,
  rollbackOrderStatus,
  currentLegacyStatus,
  currentOrderStatus,
  processWorkflowJob,
};
