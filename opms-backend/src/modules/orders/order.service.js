/**
 * @fileoverview Order CRUD, commercial recalculation, status transitions (via workflow), and soft-delete lifecycle.
 * @module modules/orders/order.service
 *
 * PATCH must not change `status` or other workflow-managed fields — use `POST .../transition` only.
 */
const mongoose = require('mongoose');
const { getModels } = require('../../data/mongoRegistry');
const { toPlain } = require('../../utils/mongoJson');
const { ApiError } = require('../../utils/ApiError');
const { generateOrderNo } = require('../../utils/generateOrderNo');
const { softDeleteActiveById, restoreSoftDeletedById, listDeletedLean } = require('../../utils/mongoSoftDelete');
const workflowService = require('../workflow/workflow.service');
const policy = require('./order.policy');
const activityService = require('../activity/activity.service');
const { ORDER_STATUS_VALUES } = require('../../constants/orderStatus');
const {
  hasAnyOpmsRole,
  hasOpmsRole,
  isOpmsAdmin,
} = require('../../middlewares/opmsAuth.middleware');
const ROLES = require('../../constants/roles');
const {
  ORDER_RETURN_STATUS,
  isReturnPending,
  isReturnReceivedAtWarehouse,
} = require('../../constants/orderReturnStatus');
const { syncPartyProductLastRatesFromOrder } = require('../../services/opms/partyProductLastRateSync');
const partyProductService = require('../../services/opms/partyProductService');
const partyOrderProductsRateService = require('../../services/opms/partyOrderProductsRateService');
const fulfillmentService = require('./orderFulfillment.service');
const orderQueue = require('../../queues/order.queue');
const assigneeService = require('./orderAssignee.service');
const {
  normalizePendingStage,
  findOrderIdsWithPendingApproval,
  findOrderIdsWithAnyPendingApproval,
  findOrderIdsWithDueSheetPending,
  findOrderIdsWithFinancePending,
  findOrderIdsWithAccountPending,
  isAnyPendingApprovalStatus,
  enrichOrdersWithApprovalPending,
  enrichOrdersWithDueSheetStatus,
  enrichOrdersWithFlagStatus,
  enrichOrdersParallel,
} = require('./orderApprovalPending.util');
const {
  ORDER_LINE_STATUS,
  ORDER_LINE_STATUS_VALUES,
  ORDER_WORKFLOW_STAGE,
  ORDER_LIFECYCLE_STATUS,
  ORDER_STATUS,
  APPROVAL_STATUS,
  FULFILLMENT_STATUS,
  ORDER_JOB_TYPES,
  normalizeFinanceApprovalStatus,
  normalizeWorkflowStage,
  deriveOrderPriorityFromExpectedDeliveryDate,
  applyDerivedPriorityToOrder,
} = require('./order.constants');
const {
  ASSIGNED_USER_ORDER_FIELDS,
  resolveWorkflowAssigneeUserId,
  applyOrderVisibilityFilter,
  applyOrderAccessFilter,
  appendOrderVisibilityAnd,
} = require('./orderAssignee.util');

/**
 * PATCH may only contain these plain fields. Everything else must go through `/transition`.
 * Blocks Mongo operators like `{ "$set": { status: … } }` (spread + doc.set bypassed blacklist).
 */
const PAYMENT_STATUS_VALUES = new Set(['unpaid', 'paid']);

const ORDER_PATCH_KEYS = new Set([
  'party',
  'billing_address',
  'shipping_address',
  'save_shipping_to_party',
  'order_date',
  'payment_status',
  'notes',
  'order_items',
  'discount_amount',
  'priority',
  'expected_delivery_date',
  'remarks',
  'assigned_sales_user',
  'performa',
  'order_performa',
]);

function assertSafePlainPatch(patch) {
  if (patch === null || patch === undefined) return;
  if (typeof patch !== 'object' || Array.isArray(patch)) {
    throw new ApiError(400, 'PATCH body must be a JSON object');
  }
  for (const key of Object.keys(patch)) {
    if (key.includes('$') || key.includes('.')) {
      throw new ApiError(
        400,
        `Invalid PATCH key "${key}". Mongo-style operators are not allowed; use POST /api/orders/:id/transition for status changes.`
      );
    }
    if (!ORDER_PATCH_KEYS.has(key)) {
      throw new ApiError(
        400,
        `Unsupported PATCH field "${key}". Allowed: ${[...ORDER_PATCH_KEYS].sort().join(', ')}. Use POST /api/orders/:id/transition for lifecycle (status).`
      );
    }
  }
}

/**
 * Apply only allowlisted PATCH fields to a live Mongoose document (never touch `status` / operators).
 */
function cleanOrderAddress(addr) {
  if (!addr || typeof addr !== 'object') return null;
  const cleaned = {
    label: addr.label != null ? String(addr.label).trim() : '',
    recipient_name: addr.recipient_name != null ? String(addr.recipient_name).trim() : '',
    phone: addr.phone != null ? String(addr.phone).trim() : '',
    gst_no: addr.gst_no != null ? String(addr.gst_no).trim().toUpperCase() : '',
    address_line_1: addr.address_line_1 != null ? String(addr.address_line_1).trim() : '',
    address_line_2: addr.address_line_2 != null ? String(addr.address_line_2).trim() : '',
    city: addr.city != null ? String(addr.city).trim() : '',
    state: addr.state != null ? String(addr.state).trim() : '',
    pincode: addr.pincode != null ? String(addr.pincode).trim() : '',
    country: addr.country != null ? String(addr.country).trim() : 'India',
  };
  return (cleaned.address_line_1 || cleaned.city || cleaned.state || cleaned.pincode) ? cleaned : null;
}

function applyWhitelistedPatchToMongooseDoc(doc, patch) {
  if (patch.party !== undefined) doc.set('party', patch.party || null);
  if (patch.billing_address !== undefined) {
    doc.set('billing_address', cleanOrderAddress(patch.billing_address));
  }
  if (patch.shipping_address !== undefined) {
    doc.set('shipping_address', cleanOrderAddress(patch.shipping_address));
  }
  if (patch.order_date !== undefined)
    doc.set('order_date', patch.order_date ? new Date(patch.order_date) : new Date());
  if (patch.payment_status !== undefined) doc.set('payment_status', patch.payment_status);
  if (patch.notes !== undefined) doc.set('notes', patch.notes);
  if (patch.discount_amount !== undefined) doc.set('discount_amount', Number(patch.discount_amount));
  if (patch.expected_delivery_date !== undefined) {
    doc.set('expected_delivery_date', patch.expected_delivery_date ? new Date(patch.expected_delivery_date) : null);
  }
  // Priority is derived from expected_delivery_date (manual priority patches are ignored when EDD is set).
  if (doc.expected_delivery_date) {
    doc.set(
      'priority',
      deriveOrderPriorityFromExpectedDeliveryDate(doc.expected_delivery_date, doc.priority || 'normal'),
    );
  } else if (patch.priority !== undefined) {
    doc.set('priority', patch.priority);
  }
  if (patch.remarks !== undefined) doc.set('remarks', patch.remarks);
  for (const key of ASSIGNED_USER_ORDER_FIELDS) {
    if (patch[key] !== undefined) doc.set(key, patch[key]);
  }
  if (patch.order_items !== undefined) {
    doc.set('order_items', normalizeItems(patch.order_items));
    doc.markModified('order_items');
  }
}

/**
 * Recompute monetary fields from `order.order_items` and header `discount_amount`.
 * Business rule: line taxable base = qty * unit_price − line discount; GST = taxable * gst_percent/100;
 * grand total = subtotal + gst − header discount; then derives payment_status / balance from paid_amount.
 * Mutates line objects and header totals in-place.
 *
 * @param {object} order
 * @returns {object} Same order reference for chaining.
 */

function recalcCommercials(order) {
  let subtotal = 0;
  let gstAmount = 0;
  const isPostFinance = [ORDER_WORKFLOW_STAGE.DISPATCH, ORDER_WORKFLOW_STAGE.COMPLETED].includes(
    normalizeWorkflowStage(order.workflow_stage),
  );

  for (const item of order.order_items || []) {
    const q = isPostFinance ? Number(item.approved_quantity ?? 0) : Number(item.ordered_quantity ?? item.quantity ?? 0);
    const lineGross = q * item.unit_price;
    let disc = Number(item.discount_amount || 0);
    const dp = Number(item.discount_percent || 0);
    if (dp > 0) {
      disc = (lineGross * dp) / 100;
      item.discount_amount = disc;
    }
    const taxable = Math.max(0, lineGross - disc);
    const gst = (taxable * (item.gst_percent ?? 0)) / 100;
    item.taxable_amount = taxable;
    item.gst_amount = gst;
    item.total_amount = taxable + gst;
    subtotal += taxable;
    gstAmount += gst;
  }
  order.subtotal = subtotal;
  order.gst_amount = gstAmount;
  order.grand_total = subtotal + gstAmount - (order.discount_amount || 0);
  return order;
}

/**
 * Recalculate line and header totals after returns are applied at order closure.
 * Uses settled net delivered_quantity on each line (gross delivered minus returned).
 */
function recalcCommercialsForClosure(order) {
  let subtotal = 0;
  let gstAmount = 0;

  for (const item of order.order_items || []) {
    const q = Math.max(0, Number(item.delivered_quantity || 0));

    const lineGross = q * Number(item.unit_price || 0);
    let disc = Number(item.discount_amount || 0);
    const dp = Number(item.discount_percent || 0);
    if (dp > 0) {
      disc = (lineGross * dp) / 100;
      item.discount_amount = disc;
    }
    const taxable = Math.max(0, lineGross - disc);
    const gst = (taxable * (item.gst_percent ?? 0)) / 100;
    item.taxable_amount = taxable;
    item.gst_amount = gst;
    item.total_amount = taxable + gst;
    subtotal += taxable;
    gstAmount += gst;
  }

  order.subtotal = subtotal;
  order.gst_amount = gstAmount;
  const extras =
    Number(order.extra_charges || 0) +
    Number(order.penalty_amount || 0) +
    Number(order.damage_charge || 0);
  order.grand_total = subtotal + gstAmount - Number(order.discount_amount || 0) + extras;
  return order;
}

function isOrderSettlementClosed(doc) {
  if (!doc) return false;
  return Boolean(doc.is_locked);
}

/** Full-delivery closure state used by the dispatch completion path. */
function applyOrderSettlementClosedState(doc, user, options = {}) {
  doc.status = ORDER_STATUS.DELIVERED;
  doc.lifecycle_status = ORDER_LIFECYCLE_STATUS.FULFILLED;
  doc.workflow_stage = ORDER_WORKFLOW_STAGE.COMPLETED;
  doc.current_action = 'delivered';
  doc.dispatch_status = options.dispatch_status || FULFILLMENT_STATUS.COMPLETED;
  doc.delivery_status = options.delivery_status || FULFILLMENT_STATUS.COMPLETED;
  doc.is_locked = true;
  doc.closed_at = new Date();
  doc.closed_by = user._id;
  doc.updated_by = user._id;
  doc.current_revision = Number(doc.current_revision || 1) + 1;
}

function refId(value) {
  if (value == null) return '';
  if (typeof value === 'object') return String(value._id ?? value.id ?? '');
  return String(value);
}

function aggregateReceivedReturnsByProduct(returns) {
  const map = {};
  for (const ret of returns) {
    if (!isReturnReceivedAtWarehouse(ret.return_status)) continue;
    for (const item of ret.return_items || []) {
      const pid = refId(item.product);
      if (!pid) continue;
      map[pid] = (map[pid] || 0) + Number(item.returned_quantity || 0);
    }
  }
  return map;
}

/** Map received return qty to order line ids via dispatch item linkage. */
function aggregateReceivedReturnsByOrderLine(returns, dispatches) {
  const byLine = {};
  const dispatchById = {};
  for (const dispatch of dispatches || []) {
    dispatchById[refId(dispatch._id ?? dispatch)] = dispatch;
  }

  for (const ret of returns) {
    if (!isReturnReceivedAtWarehouse(ret.return_status)) continue;
    const dispatch = dispatchById[refId(ret.dispatch)];
    if (!dispatch) continue;

    for (const retItem of ret.return_items || []) {
      const productId = refId(retItem.product);
      const qty = Number(retItem.returned_quantity || 0);
      if (!productId || qty <= 0) continue;

      const matching = (dispatch.dispatch_items || []).filter(
        (di) => refId(di.product) === productId,
      );

      if (matching.length === 1) {
        const key = String(matching[0].order_item_id);
        byLine[key] = (byLine[key] || 0) + qty;
        continue;
      }

      if (matching.length > 1) {
        const totalDisp = matching.reduce(
          (sum, di) => sum + Number(di.dispatched_quantity || 0),
          0,
        );
        let allocated = 0;
        matching.forEach((di, idx) => {
          const key = String(di.order_item_id);
          let share;
          if (idx === matching.length - 1) {
            share = qty - allocated;
          } else if (totalDisp > 0) {
            share = Math.round((Number(di.dispatched_quantity || 0) / totalDisp) * qty);
          } else {
            share = Math.floor(qty / matching.length);
          }
          allocated += share;
          byLine[key] = (byLine[key] || 0) + share;
        });
      }
    }
  }

  return byLine;
}

function grossAcceptedQty(line) {
  const delivered = Number(line.delivered_quantity || 0);
  const dispatched = Number(line.dispatched_quantity || 0);
  const approved = Number(line.approved_quantity || 0);
  if (delivered > 0) return delivered;
  if (dispatched > 0) return dispatched;
  return approved;
}

function orderLineId(line) {
  return String(line._id ?? line.id ?? '');
}

function allocateProductReturnsAcrossLines(orderItems, qtyByProduct) {
  const byLine = {};
  const linesByProduct = {};

  for (const line of orderItems || []) {
    const pid = refId(line.product);
    const lineId = orderLineId(line);
    if (!pid || !lineId) continue;
    if (!linesByProduct[pid]) linesByProduct[pid] = [];
    linesByProduct[pid].push({ lineId, gross: grossAcceptedQty(line) });
  }

  for (const [pid, totalReturned] of Object.entries(qtyByProduct || {})) {
    const lines = linesByProduct[pid] || [];
    if (lines.length === 0 || totalReturned <= 0) continue;

    if (lines.length === 1) {
      byLine[lines[0].lineId] = (byLine[lines[0].lineId] || 0) + totalReturned;
      continue;
    }

    const totalGross = lines.reduce((sum, row) => sum + row.gross, 0);
    let allocated = 0;
    lines.forEach((row, idx) => {
      let share;
      if (idx === lines.length - 1) {
        share = totalReturned - allocated;
      } else if (totalGross > 0) {
        share = Math.round((row.gross / totalGross) * totalReturned);
      } else {
        share = Math.floor(totalReturned / lines.length);
      }
      allocated += share;
      byLine[row.lineId] = (byLine[row.lineId] || 0) + share;
    });
  }

  return byLine;
}

function mergeReturnAllocationsToLines(orderItems, returns, dispatches) {
  const fromDispatch = aggregateReceivedReturnsByOrderLine(returns, dispatches);
  const byProduct = aggregateReceivedReturnsByProduct(returns);
  const remainingByProduct = {};

  for (const [pid, total] of Object.entries(byProduct)) {
    let allocated = 0;
    for (const line of orderItems || []) {
      if (refId(line.product) !== pid) continue;
      allocated += fromDispatch[orderLineId(line)] || 0;
    }
    const remaining = total - allocated;
    if (remaining > 0) remainingByProduct[pid] = remaining;
  }

  const fromRemainder = allocateProductReturnsAcrossLines(orderItems, remainingByProduct);
  const merged = { ...fromDispatch };
  for (const [lineId, qty] of Object.entries(fromRemainder)) {
    merged[lineId] = (merged[lineId] || 0) + qty;
  }
  return merged;
}

/** Apply warehouse returns to a line: persist returned qty and settle delivered to net billable. */
function applyReturnSettlementToLine(line, returnedQty) {
  const gross = grossAcceptedQty(line);
  const returned = Math.max(0, Math.min(Number(returnedQty || 0), gross));
  const netQty = Math.max(0, gross - returned);

  line.returned_quantity = returned;
  line.delivered_quantity = netQty;

  if (returned > 0 && netQty === 0) {
    line.line_status = ORDER_LINE_STATUS.CANCELLED;
  } else if (netQty > 0 && netQty >= gross) {
    line.line_status = ORDER_LINE_STATUS.FULFILLED;
  } else if (returned > 0 || netQty < gross) {
    line.line_status = ORDER_LINE_STATUS.PARTIAL;
  } else {
    line.line_status = ORDER_LINE_STATUS.FULFILLED;
  }

  return line;
}

async function syncDispatchDeliveredAfterSettlement(orderId, settledLines) {
  const { OrderDispatch } = getModels();
  const lineById = {};
  for (const line of settledLines) {
    lineById[String(line._id)] = line;
  }

  const dispatches = await OrderDispatch.find({
    order: orderId,
    deletedAt: null,
    dispatch_status: { $ne: 'cancelled' },
  });

  for (const dispatch of dispatches) {
    let changed = false;
    for (const item of dispatch.dispatch_items || []) {
      const settled = lineById[String(item.order_item_id)];
      if (!settled) continue;
      const target = Number(settled.delivered_quantity || 0);
      if (Number(item.delivered_quantity || 0) !== target) {
        item.delivered_quantity = target;
        changed = true;
      }
      const returnTarget = Number(settled.returned_quantity || 0);
      if (Number(item.returned_quantity || 0) !== returnTarget) {
        item.returned_quantity = returnTarget;
        changed = true;
      }
    }
    if (changed) await dispatch.save();
  }
}

/**
 * Close order after full delivery with no returns: sync delivered qty on lines,
 * recalculate settled totals, and lock the order.
 */
async function closeAfterFullDelivery(id, body, user) {
  if (
    !hasAnyOpmsRole(user, [
      ROLES.DISPATCH,
      ROLES.ACCOUNT,
      ROLES.ADMIN,
      ROLES.SUPER_ADMIN,
    ])
  ) {
    throw new ApiError(403, 'Not authorized to close order after delivery');
  }

  const { remarks } = body || {};
  const { Order, OrderReturn, TransportShipment, OrderWorkflow, OrderStatusHistory } = getModels();

  let doc = await Order.findById(id);
  if (!doc) throw new ApiError(404, 'Order not found');

  if (isOrderSettlementClosed(doc)) {
    return toPlain(doc.toObject());
  }

  if (String(doc.lifecycle_status || '') === ORDER_LIFECYCLE_STATUS.CANCELLED) {
    return toPlain(doc.toObject());
  }

  const returnCount = await OrderReturn.countDocuments({ order: id, deletedAt: null });
  if (returnCount > 0) {
    throw new ApiError(
      400,
      'Order has return records; close via account after warehouse return receipt',
    );
  }

  await fulfillmentService.recalculateFromExecutions(id, user);
  doc = await Order.findById(id);
  if (!doc) throw new ApiError(404, 'Order not found');

  const shipments = await TransportShipment.find({
    order: id,
    deletedAt: null,
    shipment_status: { $nin: ['delivery_failed', 'returned'] },
  }).lean();

  if (shipments.length === 0) {
    throw new ApiError(400, 'No active transport shipments exist for this order');
  }

  const allShipmentsDelivered = shipments.every((s) => s.shipment_status === 'delivered');
  if (!allShipmentsDelivered) {
    throw new ApiError(400, 'All transport shipments must be marked delivered before closing');
  }

  const fullyDelivered = (doc.order_items || []).every((line) => {
    const q = fulfillmentService.lineQuantities(line);
    return Number(line.delivered_quantity || 0) >= q.dispatchCap && q.dispatchCap > 0;
  });

  if (!fullyDelivered) {
    throw new ApiError(400, 'Order lines are not fully delivered yet');
  }

  const nextItems = (doc.order_items || []).map((line) => {
    const item = line.toObject ? line.toObject() : { ...line };
    item.returned_quantity = 0;
    item.line_status = ORDER_LINE_STATUS.FULFILLED;
    return item;
  });

  doc.order_items = nextItems;
  const plainForRecalc = doc.toObject();
  recalcCommercialsForClosure(plainForRecalc);
  doc.order_items = plainForRecalc.order_items;
  doc.subtotal = plainForRecalc.subtotal;
  doc.gst_amount = plainForRecalc.gst_amount;
  doc.grand_total = plainForRecalc.grand_total;
  doc.markModified('order_items');

  await syncDispatchDeliveredAfterSettlement(id, nextItems);

  const fromStatus = doc.status || ORDER_STATUS.DELIVERED;
  const fromLifecycle = doc.lifecycle_status || ORDER_LIFECYCLE_STATUS.FULFILLED;
  const fromStage = normalizeWorkflowStage(doc.workflow_stage) || ORDER_WORKFLOW_STAGE.DISPATCH;

  applyOrderSettlementClosedState(doc, user, {
    dispatch_status: FULFILLMENT_STATUS.COMPLETED,
    delivery_status: FULFILLMENT_STATUS.COMPLETED,
  });
  if (remarks) {
    doc.closure_remarks = String(remarks).trim();
  }

  await doc.save();

  await OrderStatusHistory.create({
    order: id,
    from_status: fromStatus,
    to_status: ORDER_STATUS.DELIVERED,
    changed_by: user._id,
    remarks: remarks || 'Order delivered',
  });

  await OrderWorkflow.create({
    order: id,
    action_by: user._id,
    role: dept === 'super_admin' ? 'admin' : dept,
    action: 'delivered',
    from_stage: fromStage,
    to_stage: ORDER_WORKFLOW_STAGE.COMPLETED,
    to_status: ORDER_STATUS.DELIVERED,
    remarks: remarks || '',
    revision_number: doc.current_revision,
  });

  await activityService.create({
    actor: user._id,
    entity_type: 'order',
    entity_id: String(doc._id),
    action: 'status_changed',
    message: `Order ${doc.order_no} delivered`,
    old_value: { lifecycle_status: fromLifecycle, status: fromStatus },
    new_value: {
      lifecycle_status: ORDER_LIFECYCLE_STATUS.FULFILLED,
      status: doc.status,
      grand_total: doc.grand_total,
    },
  });

  return toPlain(doc.toObject());
}



/**
 * Map API line payloads into mongoose subdocuments with normalized numbers.
 * Preserves `_id` when patching existing lines so updates do not blindly replace embedded doc ids.
 */
function normalizeItems(items) {
  return (items || []).map((line) => {
    const orderedQuantity = Number(line.ordered_quantity ?? line.quantity ?? 0);
    const o = {
      product: line.product,
      product_name: line.product_name,
      sku: line.sku || '',
      brand: line.brand || '',
      manufacturer: line.manufacturer || '',
      product_group: (() => {
        const pg = line.product_group;
        if (pg == null) return '';
        if (typeof pg === 'object') {
          if (typeof pg.toHexString === 'function') return pg.toHexString();
          return String(pg._id ?? pg.id ?? pg.name ?? '').trim();
        }
        const s = String(pg).trim();
        return s === '[object Object]' ? '' : s;
      })(),
      unit: line.unit || '',
      hsn_code: line.hsn_code || '',
      gst_percent: Number(line.gst_percent ?? 0),
      ordered_quantity: orderedQuantity,
      approved_quantity: Number(line.approved_quantity ?? orderedQuantity ?? 0),
      dispatched_quantity: Number(line.dispatched_quantity || 0),
      delivered_quantity: Number(line.delivered_quantity || 0),
      returned_quantity: Number(line.returned_quantity || 0),
      free_quantity: Number(line.free_quantity ?? line.free_qty ?? 0),
      unit_price: Number.isFinite(Number(line.unit_price)) ? Number(line.unit_price) : 0,
      applied_rate_type: line.applied_rate_type || 'MANUAL',
      pricing_reference: line.pricing_reference || undefined,
      pricing_validity_start: line.pricing_validity_start ? new Date(line.pricing_validity_start) : undefined,
      pricing_validity_end: line.pricing_validity_end ? new Date(line.pricing_validity_end) : undefined,
      manual_price_override: line.manual_price_override === true,
      approval_required: line.approval_required === true,
      approval_reason: line.approval_reason || '',
      approved_by: line.approved_by || undefined,
      approved_at: line.approved_at ? new Date(line.approved_at) : undefined,
      discount_percent: Number.isFinite(Number(line.discount_percent)) ? Number(line.discount_percent) : 0,
      discount_amount: Number.isFinite(Number(line.discount_amount)) ? Number(line.discount_amount) : 0,
      taxable_amount: 0,
      gst_amount: 0,
      total_amount: 0,
      line_status: ORDER_LINE_STATUS_VALUES.includes(String(line.line_status || '').toLowerCase())
        ? String(line.line_status).toLowerCase()
        : ORDER_LINE_STATUS.ACTIVE,
      kit_parent_product: line.kit_parent_product || undefined,
      remarks: line.remarks || '',
    };
    if (line._id && mongoose.Types.ObjectId.isValid(String(line._id))) {
      o._id = line._id;
    }
    return o;
  });
}

/** @param {unknown} raw Express query `exclude_status` (comma-separated workflow statuses). */
function parseExcludeStatuses(raw) {
  if (raw == null || raw === '') return [];
  const s = Array.isArray(raw) ? raw.join(',') : String(raw);
  const parts = s.split(',').map((x) => x.trim()).filter(Boolean);
  const allowed = new Set(ORDER_STATUS_VALUES);
  const out = [];
  for (const p of parts) {
    if (!allowed.has(p)) {
      throw new ApiError(400, `Invalid exclude_status token "${p}"`);
    }
    out.push(p);
  }
  return out;
}

/** Sales: own/assigned orders. Other depts: all submitted+ orders. Super admin: all. */
function applyVisibilityFilter(q, user) {
  applyOrderVisibilityFilter(q, user);
}

function applyAccessFilter(q, user) {
  applyOrderAccessFilter(q, user);
}

async function buildBaseQuery(query = {}, user) {
  const q = {};
  const { status, customer, party, exclude_status, search, priority, tab, dateFrom, dateTo, billing_status, billingDateFrom, billingDateTo, product } = query;

  if (tab) {
    const s = String(tab).toLowerCase();
    if (s === 'pending_admin_approval') {
      const pendingOrderIds = await findOrderIdsWithPendingApproval('admin', getModels());
      q._id = { $in: pendingOrderIds };
    } else if (s === 'due_sheet_pending') {
      // Finance review + OrderApproval.is_due_sheet_uploaded is not true.
      const dueSheetPendingIds = await findOrderIdsWithDueSheetPending(getModels());
      q._id = { $in: dueSheetPendingIds };
    } else if (s === 'pending_finance_approval') {
      // Finance review + OrderApproval.is_due_sheet_uploaded is true.
      const financePendingIds = await findOrderIdsWithFinancePending(getModels());
      q._id = { $in: financePendingIds };
    } else if (s === 'pending_account_approval') {
      // Finance-approved / account-review + OrderApproval.is_account_approved is false.
      const accountPendingIds = await findOrderIdsWithAccountPending(getModels());
      q._id = { $in: accountPendingIds };
    } else if (s === 'open_dispatched') {
      // Dispatch Pending: past approval queues, no submitted dispatch yet.
      // Draft dispatches do not advance Order.status into transport statuses.
      const [adminPending, financePending, accountPending] = await Promise.all([
        findOrderIdsWithPendingApproval('admin', getModels()),
        findOrderIdsWithPendingApproval('finance', getModels()),
        findOrderIdsWithPendingApproval('account', getModels()),
      ]);
      const nonDispatchPendingIds = new Set([...adminPending, ...financePending, ...accountPending]);

      q.status = {
        $nin: [
          'draft',
          'submitted',
          'pending_review',
          'on_hold',
          'cancelled',
          'finance_rejected',
          'account_rejected',
          'delivered',
          'dispatch_created',
          'transport_pending',
          'transport_assigned',
          'in_transit',
        ],
      };
      q._id = { $nin: [...nonDispatchPendingIds] };
      // Submitted qty sets dispatch_status to partial/completed → Transport Pending.
      q.dispatch_status = { $ne: 'completed' };
    } else if (s === 'transport_pending') {
      // Submitted / awaiting transport (client exclusive buckets also use shipments).
      q.status = {
        $in: [
          'dispatch_created',
          'transport_pending',
          'dispatch',
        ],
      };
      q.delivery_status = { $ne: 'completed' };
      q.lifecycle_status = { $ne: 'fulfilled' };
    } else if (s === 'in_transit') {
      q.status = {
        $in: [
          'in_transit',
          'transport_assigned',
        ],
      };
      q.delivery_status = { $ne: 'completed' };
      q.lifecycle_status = { $ne: 'fulfilled' };
    } else if (s === 'return_pending') {
      // Legacy tab — returns are no longer a list workflow bucket.
      q._id = { $in: [] };
    } else if (s === 'closed_delivered') {
      q.$or = [
        { status: 'delivered' },
        { is_locked: true },
        { delivery_status: 'completed' },
        { lifecycle_status: 'fulfilled' }
      ];
    } else if (s === 'on_hold') {
      q.status = 'on_hold';
    } else if (s === 'cancelled') {
      q.status = 'cancelled';
    } else if (s === 'rejected') {
      q.$or = [{ finance_approval_status: 'rejected' }, { status: 'finance_rejected' }];
    } else if (s === 'draft') {
      q.$or = [{ status: 'draft' }, { lifecycle_status: 'draft' }, { process_stage: 'draft' }];
    }
  } else if (status) {
    const s = String(status).toLowerCase();
    const pendingStage = normalizePendingStage(s);
    if (isAnyPendingApprovalStatus(s)) {
      const pendingOrderIds = await findOrderIdsWithAnyPendingApproval(getModels());
      q._id = { $in: pendingOrderIds };
    } else if (pendingStage) {
      const pendingOrderIds = await findOrderIdsWithPendingApproval(pendingStage, getModels());
      q._id = { $in: pendingOrderIds };
    } else if (s === 'rejected') {
      q.$or = [{ finance_approval_status: 'rejected' }, { status: 'finance_rejected' }];
    } else if (s === 'draft') {
      q.$or = [{ status: 'draft' }, { lifecycle_status: 'draft' }, { process_stage: 'draft' }];
    } else if (s === 'closed') {
      q.is_locked = true;
    } else if (s === 'open') {
      q.status = {
        $nin: [
          ORDER_STATUS.DRAFT,
          ORDER_STATUS.CANCELLED,
          ORDER_STATUS.FINANCE_REJECTED,
          ORDER_STATUS.SUBMITTED,
          ORDER_STATUS.ON_HOLD,
          ORDER_STATUS.DELIVERED,
        ],
      };
      q.is_locked = { $ne: true };
      q.workflow_stage = { $nin: [ORDER_WORKFLOW_STAGE.ADMIN_REVIEW, ORDER_WORKFLOW_STAGE.COMPLETED] };
      q.delivery_status = { $ne: FULFILLMENT_STATUS.COMPLETED };
      q.lifecycle_status = { $ne: ORDER_LIFECYCLE_STATUS.FULFILLED };
      q.finance_approval_status = { $ne: APPROVAL_STATUS.REJECTED };
    } else if (
      s === ORDER_STATUS.DRAFT ||
      s === ORDER_STATUS.SUBMITTED ||
      s === ORDER_STATUS.SALES_APPROVED ||
      s === ORDER_STATUS.FINANCE_REVIEW ||
      s === ORDER_STATUS.CANCELLED ||
      s === ORDER_STATUS.ON_HOLD ||
      s === ORDER_STATUS.DISPATCH ||
      s === ORDER_STATUS.IN_TRANSIT ||
      s === ORDER_STATUS.DELIVERED
    ) {
      q.status = status;
    } else if (s === 'dispatch_review' || s === 'dispatch_execution' || s === ORDER_STATUS.DISPATCH) {
      q.workflow_stage = ORDER_WORKFLOW_STAGE.DISPATCH;
    } else if (s === ORDER_STATUS.FINANCE_APPROVED) {
      q.finance_approval_status = APPROVAL_STATUS.APPROVED;
    } else if (s === ORDER_STATUS.FINANCE_REJECTED) {
      q.finance_approval_status = APPROVAL_STATUS.REJECTED;
    } else if (s === 'dispatch_pending') {
      q.dispatch_status = FULFILLMENT_STATUS.PENDING;
    } else if (s === 'dispatch_created') {
      q.dispatch_status = FULFILLMENT_STATUS.COMPLETED;
    } else if (s === 'fully_delivered' || s === ORDER_STATUS.DELIVERED) {
      q.delivery_status = FULFILLMENT_STATUS.COMPLETED;
    } else {
      q.status = status;
    }
  } else {
    const excluded = parseExcludeStatuses(exclude_status);
    if (excluded.length) q.status = { $nin: excluded };
  }
  if (customer) q.customer = customer;
  if (party) q.party = party;
  if (product) q['order_items.product'] = product;

  if (billing_status) {
    const split = String(billing_status).split(',').map(s => s.trim().toLowerCase());
    if (split.includes('unbilled')) {
      q.$or = [
        { billing_status: { $in: split } },
        { billing_status: { $exists: false } },
        { billing_status: null }
      ];
    } else {
      q.billing_status = split.length > 1 ? { $in: split } : split[0];
    }
  }

  if (priority && priority !== 'all') {
    q.priority = String(priority).toLowerCase();
  }

  if (dateFrom || dateTo) {
    q.order_date = {};
    if (dateFrom) q.order_date.$gte = new Date(dateFrom);
    if (dateTo) q.order_date.$lte = new Date(dateTo);
  }

  if (billingDateFrom || billingDateTo) {
    q.billing_date = {};
    if (billingDateFrom) q.billing_date.$gte = new Date(billingDateFrom);
    if (billingDateTo) {
      const bTo = new Date(billingDateTo);
      bTo.setHours(23, 59, 59, 999);
      q.billing_date.$lte = bTo;
    }
  }

  const andConditions = [];
  appendOrderVisibilityAnd(andConditions, user);

  if (search && String(search).trim()) {
    const searchRegex = new RegExp(String(search).trim(), 'i');
    const PartyModel = getModels().Party;
    const matchingParties = await PartyModel.find({
      party_name: searchRegex
    }).select('_id').lean();
    const partyIds = matchingParties.map(p => p._id);

    andConditions.push({
      $or: [
        { order_no: searchRegex },
        { order_number: searchRegex },
        { party: { $in: partyIds } }
      ]
    });
  }

  if (andConditions.length > 0) {
    q.$and = andConditions;
  }

  q.deletedAt = null;
  return q;
}

const LIST_VIEW_SELECT = [
  '_id',
  'order_no',
  'order_number',
  'order_date',
  'expected_delivery_date',
  'billing_date',
  'dispatched_at',
  'dispatch_date',
  'priority',
  'delivery_priority',
  'party',
  'customer',
  'lead',
  'assigned_sales_user',
  'lifecycle_status',
  'workflow_stage',
  'status',
  'current_action',
  'current_department',
  'pending_with_role',
  'admin_approval_status',
  'finance_approval_status',
  'account_approval_status',
  'allocation_status',
  'dispatch_status',
  'delivery_status',
  'payment_status',
  'billing_status',
  'subtotal',
  'discount_amount',
  'taxable_amount',
  'gst_amount',
  'grand_total',
  'remarks',
  'internal_notes',
  'closure_remarks',
  'has_open_flags',
  'open_flag_count',
  'highest_flag_severity',
  'deletedAt',
  'createdAt',
  'updatedAt',
  'order_items',
].join(' ');

/** Active orders only (no trash filter here). Optional filters: status, exclude_status ($nin), customer, or party ObjectId. */
async function list(query = {}, user) {
  if (query.paginate === 'true' || query.paginate === true) {
    const { listOrdersPage } = require('./orderListPage.service');
    return listOrdersPage(query, user, buildBaseQuery);
  }

  const q = await buildBaseQuery(query, user);
  const isListView = query.view === 'list' || query.fields === 'list';

  const mapListedOrders = async (rows) => {
    const plainRows = rows.map((r) => applyDerivedPriorityToOrder(toPlain(r)));
    return enrichOrdersParallel(plainRows, getModels());
  };

  let findQuery = getModels().Order.find(q).sort({ createdAt: -1 });
  if (isListView) {
    findQuery = findQuery
      .select(LIST_VIEW_SELECT)
      .populate({ path: 'party', select: 'name code sra sra_from_date legal_name trade_name party_name contact_person mobile email gst_no', options: { withDeleted: true } })
      .populate('assigned_sales_user', 'name username email phone mobile department');
  }

  const rows = await findQuery.lean();
  return mapListedOrders(rows);
}

/** Lightweight workflow context for tab classification (avoids fetching full transports/dispatches). */
async function getWorkflowContext() {
  const { TransportShipment, OrderDispatch } = getModels();

  const [
    activeTransportOrderIds,
    transportCreatedOrderIds,
    dispatchTransportOrderIds,
    submittedDispatchOrderIds,
  ] = await Promise.all([
    TransportShipment
      ? TransportShipment.distinct('order', {
          deletedAt: null,
          shipment_status: { $nin: ['returned', 'cancelled', 'delivery_failed', 'delivered'] },
        })
      : Promise.resolve([]),

    TransportShipment
      ? TransportShipment.distinct('order', {
          deletedAt: null,
          shipment_status: { $nin: ['returned', 'cancelled'] },
        })
      : Promise.resolve([]),

    OrderDispatch
      ? OrderDispatch.distinct('order', {
          deletedAt: null,
          dispatch_status: 'transport_created',
        })
      : Promise.resolve([]),

    OrderDispatch
      ? OrderDispatch.distinct('order', {
          deletedAt: null,
          dispatch_status: 'submitted',
        })
      : Promise.resolve([]),
  ]);

  return {
    activeTransportOrderIds: (activeTransportOrderIds || []).map(String),
    transportCreatedOrderIds: (transportCreatedOrderIds || []).map(String),
    dispatchTransportOrderIds: (dispatchTransportOrderIds || []).map(String),
    submittedDispatchOrderIds: (submittedDispatchOrderIds || []).map(String),
  };
}

async function getWorkflowStats(query = {}, user) {
  const { workflowTabStats } = require('./orderListPage.service');
  return workflowTabStats(query, user, buildBaseQuery);
}

async function getById(id, user) {
  const q = { _id: id };
  applyAccessFilter(q, user);
  const row = await getModels().Order.findOne(q)
    .populate('created_by', 'name username email phone mobile department')
    .populate('updated_by', 'name username email phone mobile department')
    .populate('assigned_sales_user', 'name username email phone mobile department')
    .populate({ path: 'party', select: 'name code sra sra_from_date legal_name trade_name party_name contact_person mobile email gst_no billing_address shipping_address', options: { withDeleted: true } })
    .lean();
  if (!row) throw new ApiError(404, 'Order not found');
  const plain = applyDerivedPriorityToOrder(toPlain(row));
  const enrichedPending = await enrichOrdersWithApprovalPending([plain], getModels());
  const enrichedDueSheet = await enrichOrdersWithDueSheetStatus(enrichedPending, getModels());
  const enrichedFlag = await enrichOrdersWithFlagStatus(enrichedDueSheet, getModels());
  const result = enrichedFlag[0];
  if (result) {
    if (!result.billing_address || !result.billing_address.address_line_1) {
      if (result.party && typeof result.party === 'object' && result.party.billing_address) {
        result.billing_address = result.party.billing_address;
      }
    }
    if (!result.shipping_address || !result.shipping_address.address_line_1) {
      if (result.party && typeof result.party === 'object' && result.party.shipping_address) {
        result.shipping_address = result.party.shipping_address;
      }
    }
    try {
      const orderPerformaService = require('./orderPerforma.service');
      result.order_performa = await orderPerformaService.getOrderPerforma(result._id, user);
    } catch (_e) {
      // Non-blocking
    }
  }
  return result;
}

async function resolveNegotiatedRates(orderItems, partyId) {
  const { resolveRateForPartyProduct } = require('../../services/opms/partyOrderProductsRateService');
  for (const item of orderItems) {
    if (!item.product) continue;
    const appliedRateType = item.applied_rate_type || 'SR';
    const rateInfo = await resolveRateForPartyProduct(
      partyId,
      item.product,
      appliedRateType,
    );
    if (rateInfo.hasRate && rateInfo.rateId) {
      item.unit_price = rateInfo.currentMappedRate;
      item.pricing_reference = rateInfo.rateId;
      item.pricing_validity_start = rateInfo.validityStart;
      item.pricing_validity_end = rateInfo.validityEnd;
      item.manual_price_override = false;
    } else if (item.unit_price == null || Number.isNaN(Number(item.unit_price)) || Number(item.unit_price) === 0) {
      item.unit_price = 0;
      item.pricing_reference = undefined;
      item.pricing_validity_start = undefined;
      item.pricing_validity_end = undefined;
      item.manual_price_override = false;
    }
  }
}

/**
 * Draft creation: assigns order number, default sales owner, clears payment/dispatch KPI fields.
 * Caller must satisfy pricing-edit policy (only meaningful while status is draft for new orders).
 */
async function create(body, user) {
  policy.assertMayEditOrderPricing(user, { status: ORDER_STATUS.DRAFT });
  if (!body.party) throw new ApiError(400, 'party is required');

  const partyDoc = await getModels().Party.findOne({ _id: body.party, deletedAt: null }).lean();
  if (!partyDoc) throw new ApiError(400, 'Party not found');

  const billing_address = cleanOrderAddress(body.billing_address) || cleanOrderAddress(partyDoc.billing_address);
  const shipping_address =
    cleanOrderAddress(body.shipping_address) ||
    cleanOrderAddress(partyDoc.shipping_address) ||
    cleanOrderAddress((partyDoc.shipping_addresses || []).find((a) => a.is_default)) ||
    billing_address;

  if (body.save_shipping_to_party === true && shipping_address) {
    try {
      await getModels().Party.updateOne(
        { _id: body.party },
        { $push: { shipping_addresses: { ...shipping_address, is_default: false } } }
      );
    } catch (_e) {}
  }

  const order_items = normalizeItems(body.order_items);
  if (order_items.length === 0) throw new ApiError(400, 'order_items required');

  if (!isOpmsAdmin(user) && !hasAnyOpmsRole(user, [ROLES.SALES, ROLES.COORDINATOR, ROLES.SUPER_ADMIN, ROLES.FINANCE, ROLES.ACCOUNT])) {
    await resolveNegotiatedRates(order_items, body.party);
  }

  const paymentStatus = body.payment_status ?? 'unpaid';
  if (!PAYMENT_STATUS_VALUES.has(paymentStatus)) throw new ApiError(400, 'Invalid payment_status');

  const orderNo = await generateOrderNo(body.party, body.order_date);

  let payload = {
    order_no: orderNo,
    party: body.party,
    billing_address,
    shipping_address,
    order_date: body.order_date ? new Date(body.order_date) : new Date(),
    billing_date: body.billing_date ? new Date(body.billing_date) : null,
    payment_status: paymentStatus,
    internal_notes: body.notes != null ? String(body.notes) : '',
    order_items,
    discount_amount: Number(body.discount_amount || 0),
    expected_delivery_date: body.expected_delivery_date ? new Date(body.expected_delivery_date) : null,
    priority: deriveOrderPriorityFromExpectedDeliveryDate(
      body.expected_delivery_date,
      body.priority || 'normal',
    ),
    assigned_sales_user: body.assigned_sales_user || user._id,
    current_assignee: body.assigned_sales_user || user._id,
    current_department: 'sales',
    pending_with_role: 'sales',
    process_stage: 'draft',
    lifecycle_status: 'draft',
    status: 'draft',
    workflow_stage: 'sales',
    current_action: 'drafted',
    current_revision: 1,
    dispatch_status: 'pending',
    allocation_status: 'pending',
    delivery_status: 'pending',
    finance_approval_status: 'pending',
    account_approval_status: 'pending',
    remarks: body.remarks || '',
    created_by: user._id,
    updated_by: user._id,
    has_open_flags: false,
    open_flag_count: 0,
    highest_flag_severity: 'none',
  };

  recalcCommercials(payload);

  const doc = await getModels().Order.create(payload);
  const plain = toPlain(doc.toObject());

  // Prefer queue; fall back inline so create still works if Redis is down/read-only.
  try {
    await orderQueue.enqueue({
      type: 'sync_party_rates',
      payload: { orderId: plain._id },
    });
  } catch (_queueErr) {
    await processOrderJob({
      type: 'sync_party_rates',
      payload: { orderId: plain._id },
    });
  }

  await activityService.create({
    actor: user._id,
    entity_type: 'order',
    entity_id: plain._id,
    action: 'created',
    message: `Order ${plain.order_no} drafted`,
    new_value: { order_no: plain.order_no },
  });

  try {
    const orderPerformaService = require('./orderPerforma.service');
    const perf = await orderPerformaService.saveOrderPerforma(
      plain._id,
      body.performa || body.order_performa || {},
      user
    );
    plain.order_performa = perf;
  } catch (perfErr) {
    const { logger } = require('../../config/logger');
    if (logger) logger.warn(`[create] Failed to save performa for order ${plain._id}: ${perfErr?.message}`);
  }

  const submitOnCreate = body.submit_on_create === true || body.submit_on_create === 'true';
  if (submitOnCreate) {
    // Synchronous submit + approval: admin create must not depend on Redis/workers
    // for the path the UI reports as "created and approved".
    await processOrderJob({
      type: ORDER_JOB_TYPES.SUBMIT_ORDER,
      payload: {
        orderId: plain._id,
        userId: user._id,
        remarks: body.submit_remarks || 'Initial submission upon creation',
        portals: Array.isArray(user.portals) ? user.portals : [],
        actorUser: { _id: user._id, portals: user.portals || [] },
      },
    });

    if (body.approval_items || body.approved_total_amount !== undefined) {
      const orderApprovalService = require('../orderApproval/orderApproval.service');
      await orderApprovalService.create(
        {
          order: plain._id,
          approve_immediately: body.approve_immediately,
          approve_finance_only: body.approve_finance_only,
          approve_account_only: body.approve_account_only,
          replace_snapshot: true,
          approval_notes:
            body.approval_notes ||
            body.submit_remarks ||
            'Initial approval on admin order creation',
          approved_total_amount: body.approved_total_amount,
          approval_items: body.approval_items,
          contact_number: body.contact_number,
          contact_name: body.contact_name,
        },
        user,
      );

      // After admin approval: order received (client + sales) + due sheet pending
      const approvedImmediately =
        body.approve_immediately === true || body.approve_immediately === 'true';
      if (approvedImmediately) {
        await shootPostAdminApprovalEmails(plain._id, body.email_options).catch((err) => {
          const { logger } = require('../../config/logger');
          if (logger) {
            logger.error(
              `[create] Error queuing post-admin-approval emails for order ${plain._id}: ${err?.message}`,
              { error: err },
            );
          }
        });
      }
    }

    const refreshed = await getModels().Order.findById(plain._id).lean();
    if (refreshed) {
      const perfSnapshot = plain.order_performa;
      Object.assign(plain, toPlain(refreshed));
      if (perfSnapshot && typeof perfSnapshot === 'object') {
        plain.order_performa = perfSnapshot;
      }
    }
    plain.submitted = true;
  }

  return plain;
}

/**
 * Partial patch: merges header fields and optionally replaces line items.
 * Business rules:
 * - Dispatch users cannot change commercial fields (see policy).
 * - Line items, header discount, and party change require sales or admin AND pricing must still be editable
 *   (blocked after finance approval per workflow.rules / policy).
 * - Workflow fields (`status`, `dispatch_status`, `paid_amount`, flag rollups) are snapshotted before edits
 *   and written back after recalc — `doc.set(wholePlainObject)` is not used (avoids Mongoose merge quirks / bypass).
 */
async function update(id, patch, user) {
  const p =
    patch && typeof patch === 'object' && !Array.isArray(patch) ? patch : {};
  assertSafePlainPatch(p);

  const q = { _id: id };
  applyAccessFilter(q, user);
  const doc = await getModels().Order.findOne(q);
  if (!doc) throw new ApiError(404, 'Order not found');

  const order = toPlain(doc.toObject());
  policy.assertDispatchMayNotChangeCommercials(user, p);

  if (p.order_items) {
    if (
      !hasAnyOpmsRole(user, [
        ROLES.SALES,
        ROLES.COORDINATOR,
        ROLES.ADMIN,
        ROLES.SUPER_ADMIN,
        ROLES.FINANCE,
        ROLES.ACCOUNT,
      ])
    ) {
      throw new ApiError(403, 'Only sales, admin, super_admin, finance, or account may edit order line items');
    }
    policy.assertMayEditOrderPricing(user, order);
  }

  if (p.discount_amount !== undefined) {
    policy.assertMayEditOrderPricing(user, order);
  }

  if (p.party !== undefined && String(p.party || '') !== String(order.party || '')) {
    if (
      !hasAnyOpmsRole(user, [
        ROLES.SALES,
        ROLES.COORDINATOR,
        ROLES.ADMIN,
        ROLES.SUPER_ADMIN,
        ROLES.FINANCE,
        ROLES.ACCOUNT,
      ])
    ) {
      throw new ApiError(403, 'Only sales, admin, finance, or account may change party on an order');
    }
    policy.assertMayEditOrderPricing(user, order);
    if (p.party) {
      const partyOk = await getModels().Party.exists({ _id: p.party, deletedAt: null });
      if (!partyOk) throw new ApiError(400, 'Party not found');
    }
  }

  if (p.payment_status !== undefined) {
    if (hasAnyOpmsRole(user, [ROLES.SALES, ROLES.COORDINATOR]) && !isOpmsAdmin(user)) {
      policy.assertMayEditOrderPricing(user, order);
    }
    if (
      !hasAnyOpmsRole(user, [
        ROLES.SALES,
        ROLES.COORDINATOR,
        ROLES.ADMIN,
        ROLES.SUPER_ADMIN,
        ROLES.FINANCE,
        ROLES.ACCOUNT,
      ])
    ) {
      throw new ApiError(403, 'Insufficient access to edit payment_status');
    }
  }

  if (
    p.order_date !== undefined &&
    !hasAnyOpmsRole(user, [ROLES.ADMIN, ROLES.SUPER_ADMIN, ROLES.FINANCE, ROLES.ACCOUNT, ROLES.COORDINATOR])
  ) {
    policy.assertMayEditOrderPricing(user, order);
  }

  if (
    p.assigned_sales_user !== undefined &&
    String(p.assigned_sales_user || '') !== String(order.assigned_sales_user || '')
  ) {
    if (
      hasOpmsRole(user, ROLES.SALES) &&
      !isOpmsAdmin(user) &&
      !hasAnyOpmsRole(user, [ROLES.COORDINATOR, ROLES.ADMIN, ROLES.SUPER_ADMIN])
    ) {
      throw new ApiError(403, 'Assigned sales user cannot be edited by sales users');
    }
  }

  const lockedWorkflow = {
    status: doc.get('status'),
    dispatch_status: doc.get('dispatch_status'),
    has_open_flags: doc.get('has_open_flags'),
    open_flag_count: doc.get('open_flag_count'),
    highest_flag_severity: doc.get('highest_flag_severity'),
  };

  applyWhitelistedPatchToMongooseDoc(doc, p);

  const recalcBase = doc.toObject();

  if (
    p.order_items &&
    !hasAnyOpmsRole(user, [
      ROLES.ADMIN,
      ROLES.SUPER_ADMIN,
      ROLES.SALES,
      ROLES.COORDINATOR,
      ROLES.FINANCE,
      ROLES.ACCOUNT,
    ])
  ) {
    await resolveNegotiatedRates(recalcBase.order_items, p.party || order.party);
  }

  recalcCommercials(recalcBase);

  doc.set('order_items', recalcBase.order_items);
  doc.markModified('order_items');
  doc.set('subtotal', recalcBase.subtotal);
  doc.set('gst_amount', recalcBase.gst_amount);
  doc.set('grand_total', recalcBase.grand_total);

  doc.set('status', lockedWorkflow.status);
  doc.set('dispatch_status', lockedWorkflow.dispatch_status);
  doc.set('has_open_flags', lockedWorkflow.has_open_flags);
  doc.set('open_flag_count', lockedWorkflow.open_flag_count);
  doc.set('highest_flag_severity', lockedWorkflow.highest_flag_severity);

  doc.set('updated_by', user._id);
  await doc.save();
  const out = toPlain(doc.toObject());

  await orderQueue.enqueue({
    type: 'sync_party_rates',
    payload: { orderId: out._id },
  });

  if (p.save_shipping_to_party === true && out.shipping_address && out.party) {
    try {
      await getModels().Party.updateOne(
        { _id: out.party },
        { $push: { shipping_addresses: { ...out.shipping_address, is_default: false } } }
      );
    } catch (_e) {}
  }

  if (p.performa || p.order_performa) {
    const orderPerformaService = require('./orderPerforma.service');
    out.order_performa = await orderPerformaService.saveOrderPerforma(
      out._id,
      p.performa || p.order_performa,
      user
    );
  }

  return out;
}

/**
 * Status move only: all graph checks, department gates, flags, invoice/collection side effects live in workflow.
 */
async function transition(id, body, user, reqMeta) {
  await getById(id, user);
  return workflowService.transitionOrderStatus({
    orderId: id,
    nextStatus: body.next_status,
    userId: user._id,
    remarks: body.remarks,
    rejectionReason: body.rejection_reason,
    ip_address: reqMeta.ip,
    user_agent: reqMeta.ua,
    actorUser: user,
    email_options: body.email_options,
  });
}

async function rollback(id, body, user, reqMeta) {
  await getById(id, user);
  return workflowService.rollbackOrderStatus({
    orderId: id,
    userId: user._id,
    reason: body.reason,
    targetStatus: body.target_status,
    ip_address: reqMeta.ip,
    user_agent: reqMeta.ua,
    actorUser: user,
    email_options: body.email_options,
  });
}

async function syncOrderPrioritiesFromEdd() {
  const { Order } = getModels();
  const cursor = Order.find({
    deletedAt: null,
    expected_delivery_date: { $ne: null },
    status: { $nin: [ORDER_STATUS.CLOSED, ORDER_STATUS.CANCELLED] },
  })
    .select('_id expected_delivery_date priority')
    .lean()
    .cursor();

  let scanned = 0;
  let updated = 0;
  const ops = [];

  const flush = async () => {
    if (ops.length === 0) return;
    const result = await Order.bulkWrite(ops, { ordered: false });
    updated += result.modifiedCount || 0;
    ops.length = 0;
  };

  for await (const row of cursor) {
    scanned += 1;
    const nextPriority = deriveOrderPriorityFromExpectedDeliveryDate(
      row.expected_delivery_date,
      row.priority || 'normal',
    );
    if (nextPriority === row.priority) continue;

    ops.push({
      updateOne: {
        filter: { _id: row._id },
        update: { $set: { priority: nextPriority } },
      },
    });

    if (ops.length >= 200) {
      await flush();
    }
  }

  await flush();
  return { scanned, updated };
}

/**
 * Super-admin bulk sales transfer: reassign `assigned_sales_user` (and optionally
 * `created_by` + linked `UnbilledOrder.created_by`) from one user to another.
 */
async function bulkTransferSales(body, user, reqMeta = {}) {
  if (!user || !hasOpmsRole(user, ROLES.SUPER_ADMIN)) {
    throw new ApiError(403, 'Only super_admin can perform bulk sales transfer');
  }

  const { Order, UnbilledOrder, User, ActivityLog } = getModels();
  const fromId = String(body.from_user_id).trim();
  const toId = String(body.to_user_id).trim();
  const fromObjectId = new mongoose.Types.ObjectId(fromId);
  const toObjectId = new mongoose.Types.ObjectId(toId);

  const [fromUser, toUser] = await Promise.all([
    User.findById(fromObjectId).select('_id name username email').lean(),
    User.findById(toObjectId).select('_id name username email is_active deletedAt').lean(),
  ]);

  if (!toUser || toUser.deletedAt) {
    throw new ApiError(404, 'Target sales user not found');
  }
  if (toUser.is_active === false) {
    throw new ApiError(400, 'Target sales user is inactive');
  }

  const scope = body.scope === undefined ? 'all' : String(body.scope).trim();
  const includeClosedDelivered = body.include_closed_delivered === true;
  const includeCancelled = body.include_cancelled === true;
  const includeOnHold = body.include_on_hold === true;
  const includeDrafts = body.include_drafts !== false;
  const transferCreatedBy = body.transfer_created_by !== false;
  const transferUnbilled = body.transfer_unbilled !== false;
  const remarks = typeof body.remarks === 'string' ? body.remarks.trim() : '';

  const filter = { deletedAt: null };
  if (transferCreatedBy) {
    filter.$or = [
      { assigned_sales_user: fromObjectId },
      { created_by: fromObjectId },
    ];
  } else {
    filter.assigned_sales_user = fromObjectId;
  }

  const excludedStatuses = [];
  if (!includeClosedDelivered) {
    excludedStatuses.push(ORDER_STATUS.CLOSED, ORDER_STATUS.DELIVERED);
  }
  if (!includeCancelled) {
    excludedStatuses.push(ORDER_STATUS.CANCELLED);
  }
  if (!includeOnHold) {
    excludedStatuses.push(ORDER_STATUS.ON_HOLD);
  }
  if (!includeDrafts) {
    excludedStatuses.push(ORDER_STATUS.DRAFT);
  }
  if (excludedStatuses.length > 0) {
    filter.status = { $nin: excludedStatuses };
  }

  if (scope === 'selected') {
    filter._id = {
      $in: body.order_ids.map((id) => new mongoose.Types.ObjectId(String(id))),
    };
  }

  const affectedOrders = await Order.find(filter)
    .select('_id order_no status assigned_sales_user created_by')
    .lean();

  if (affectedOrders.length === 0) {
    return {
      matchedCount: 0,
      modifiedCount: 0,
      unbilledModifiedCount: 0,
      from_user_id: fromId,
      to_user_id: toId,
      order_ids: [],
    };
  }

  const affectedIds = affectedOrders.map((o) => o._id);

  await Order.updateMany(
    {
      _id: { $in: affectedIds },
      $or: [
        { assigned_sales_user: fromObjectId },
        { assigned_sales_user: null },
        { assigned_sales_user: { $exists: false } },
      ],
    },
    { $set: { assigned_sales_user: toObjectId, updated_by: user._id } },
  );

  if (transferCreatedBy) {
    await Order.updateMany(
      { _id: { $in: affectedIds }, created_by: fromObjectId },
      { $set: { created_by: toObjectId, updated_by: user._id } },
    );
  }

  let unbilledModifiedCount = 0;
  if (transferUnbilled && transferCreatedBy && UnbilledOrder) {
    const unbilledRes = await UnbilledOrder.updateMany(
      {
        deletedAt: null,
        order: { $in: affectedIds },
        created_by: fromObjectId,
      },
      { $set: { created_by: toObjectId, updated_by: user._id } },
    );
    unbilledModifiedCount = unbilledRes.modifiedCount || 0;
  }

  const fromLabel = fromUser?.name || fromUser?.username || fromUser?.email || fromId;
  const toLabel = toUser.name || toUser.username || toUser.email || toId;
  const baseMessage = `Sales rep transferred from ${fromLabel} to ${toLabel}`;
  const logMessage = remarks ? `${baseMessage} (${remarks})` : baseMessage;

  if (ActivityLog) {
    const logs = affectedOrders.map((ord) => ({
      actor: user._id,
      entity_type: 'order',
      entity_id: ord._id,
      action: 'sales_rep_transferred',
      message: logMessage,
      old_value: {
        assigned_sales_user: ord.assigned_sales_user ? String(ord.assigned_sales_user) : null,
        created_by: ord.created_by ? String(ord.created_by) : null,
      },
      new_value: {
        assigned_sales_user: toId,
        ...(transferCreatedBy ? { created_by: toId } : {}),
      },
      ip_address: reqMeta.ip,
      user_agent: reqMeta.ua,
    }));
    await ActivityLog.insertMany(logs, { ordered: false }).catch(() => {});
  }

  return {
    matchedCount: affectedIds.length,
    modifiedCount: affectedIds.length,
    unbilledModifiedCount,
    from_user_id: fromId,
    to_user_id: toId,
    order_ids: affectedIds.map(String),
  };
}

async function processOrderJob({ type, payload = {} }) {
  switch (type) {
    case 'sync_party_rates': {
      const orderId = payload.orderId;
      if (!orderId) throw new Error('sync_party_rates requires orderId');
      const doc = await getModels().Order.findById(orderId).lean();
      if (!doc) return { orderId, skipped: true };
      await syncPartyProductLastRatesFromOrder(getModels, toPlain(doc));
      return { orderId };
    }
    case 'recalculate_fulfillment': {
      const orderId = payload.orderId;
      if (!orderId) throw new Error('recalculate_fulfillment requires orderId');
      const actor = payload.userId
        ? await getModels().User.findById(payload.userId).lean()
        : null;
      const user = actor ? toPlain(actor) : null;
      await fulfillmentService.recalculateFromExecutions(orderId, user);
      const { scheduleProcessStageRefresh } = require('./processStage.jobs');
      await scheduleProcessStageRefresh(orderId, 'recalculate_fulfillment');
      return { orderId };
    }
    case 'post_transport_shipment': {
      const transportService = require('../transport/transport.service');
      return transportService.processPostTransportShipmentJob(payload);
    }
    case 'post_shipment_delivery': {
      const orderDeliveryService = require('../orderDelivery/orderDelivery.service');
      return orderDeliveryService.processPostShipmentDeliveryJob(payload);
    }
    case 'post_order_return': {
      const orderReturnService = require('../orderReturn/orderReturn.service');
      return orderReturnService.processPostOrderReturnJob(payload);
    }
    case ORDER_JOB_TYPES.SUBMIT_ORDER:
    case 'submit_order': {
      const orderId = payload.orderId;
      const userId = payload.userId;
      if (!orderId) throw new Error('submit_order requires orderId');
      if (!userId) throw new Error('submit_order requires userId');
      const order = await workflowService.transitionOrderStatus({
        orderId,
        nextStatus: ORDER_STATUS.SUBMITTED,
        userId,
        remarks: payload.remarks || 'Initial submission upon creation',
        ip_address: payload.ip_address,
        user_agent: payload.user_agent,
        actorUser: payload.actorUser || (payload.portals ? { portals: payload.portals } : undefined),
      });
      return { orderId, status: order?.status || ORDER_STATUS.SUBMITTED };
    }
    case ORDER_JOB_TYPES.SYNC_ORDER_PRIORITIES:
    case 'sync_order_priorities': {
      return syncOrderPrioritiesFromEdd();
    }
    default:
      throw new Error(`Unknown order job type: ${type}`);
  }
}

/** Chronological audit of status changes (OrderStatusHistory), after verifying the order exists. */
async function history(id, user) {
  await getById(id, user);
  const rows = await getModels().OrderStatusHistory.find({ order: id })
    .populate('changed_by', 'username name')
    .sort({ createdAt: 1 })
    .lean();
  return rows.map((r) => toPlain(r));
}

const ORDER_NF = 'Order not found';

/** Trash list: soft-deleted orders with optional same filters as `list`. */
async function listDeleted(query = {}, user) {
  const q = {};
  const { status, customer, party, exclude_status } = query;
  if (status) {
    q.status = status;
  } else {
    const excluded = parseExcludeStatuses(exclude_status);
    if (excluded.length) q.status = { $nin: excluded };
  }
  if (customer) q.customer = customer;
  if (party) q.party = party;
  await applyVisibilityFilter(q, user);
  const rows = await listDeletedLean(getModels().Order, q);
  return rows.map((r) => toPlain(r));
}

/** Soft-delete active order; records activity (record remains recoverable). */
async function softDelete(id, user) {
  await getById(id, user);
  const doc = await softDeleteActiveById(getModels().Order, id, { notFoundMessage: ORDER_NF });
  const plain = toPlain(doc.toObject());
  await activityService.create({
    actor: user._id,
    entity_type: 'order',
    entity_id: plain._id,
    action: 'deleted',
    message: `Order ${plain.order_no} soft-deleted`,
  });
  return plain;
}

/** Restore from trash; activity log for compliance trail. */
async function restore(id, user) {
  const q = { _id: id };
  applyAccessFilter(q, user);
  const checkAccess = await getModels().Order.findOne(q).withDeleted().lean();
  if (!checkAccess) throw new ApiError(404, ORDER_NF);

  const doc = await restoreSoftDeletedById(getModels().Order, id, { notFoundMessage: ORDER_NF });
  const plain = toPlain(doc.toObject());
  await activityService.create({
    actor: user._id,
    entity_type: 'order',
    entity_id: plain._id,
    action: 'restored',
    message: `Order ${plain.order_no} restored`,
  });
  return plain;
}

async function fulfillment(id, user) {
  await getById(id, user);
  return fulfillmentService.getSnapshot(id);
}

async function assignees(id, user) {
  const q = { _id: id };
  applyAccessFilter(q, user);
  const exists = await getModels().Order.exists(q);
  if (!exists) throw new ApiError(404, 'Order not found');
  return assigneeService.listByOrder(id);
}

async function submitOrder(id, body, user, reqMeta) {
  const orderApprovalService = require('../orderApproval/orderApproval.service');
  await orderApprovalService.syncOrderItemsForAdminApproval(id, body.order_items, user);

  // Perform workflow status transition synchronously so status changes to 'submitted' immediately
  const workflowService = require('../workflow/workflow.service');
  await workflowService.transitionOrderStatus({
    orderId: id,
    nextStatus: ORDER_STATUS.SUBMITTED,
    userId: user._id,
    remarks: body.remarks,
    ip_address: reqMeta.ip,
    user_agent: reqMeta.ua,
    actorUser: user,
  });

  const approvalBody = {
    order: id,
    approve_immediately: false,
    replace_snapshot: true,
    approval_notes: body.remarks,
    approved_total_amount: body.approved_total_amount,
    approval_items: body.approval_items,
    contact_number: body.contact_number,
    contact_name: body.contact_name,
    order_items: body.order_items,
  };

  // Prefer synchronous approval creation so submit does not succeed without a batch.
  let approvalCreated = false;
  let approvalError = null;
  try {
    await orderApprovalService.create(approvalBody, user);
    approvalCreated = true;
  } catch (err) {
    const { logger } = require('../../config/logger');
    approvalError = err?.message || 'Failed to create order approval';
    if (logger) {
      logger.error(`[submitOrder] Synchronous approval creation failed for order ${id}: ${err?.message}`, { error: err });
    }
    // Background retry as a best-effort fallback.
    try {
      const orderApprovalQueue = require('../../queues/orderApproval.queue');
      await orderApprovalQueue.enqueue({
        type: 'create_order_approval',
        payload: { body: approvalBody, user },
      });
    } catch (_queueErr) {
      // ignore queue failure; client can retry create
    }
  }

  // Trigger Admin Approval Pending email in background queue
  const { shouldSendWorkflowEmail } = require('../../utils/workflowEmail.helper');
  const emailOptions = body.email_options || {};
  if (shouldSendWorkflowEmail(emailOptions)) {
    try {
      const { Order, Party, User, Role } = getModels();
      const orderDoc = await Order.findById(id).lean();
      if (orderDoc) {
        const partyDoc = orderDoc.party ? await Party.findById(orderDoc.party).lean() : null;

        // Find recipient admin email (active admin user or fallback process.env.ADMIN_EMAIL / default)
        let recipientEmail =
          Array.isArray(emailOptions.recipients) && emailOptions.recipients.length > 0
            ? emailOptions.recipients
            : process.env.ADMIN_EMAIL || process.env.SMTP_FROM || 'it@spspl.com';

        // Query total pending admin approvals count & list for email summary
        const pendingApprovalOrderIds = await findOrderIdsWithPendingApproval('admin', getModels());
        const totalPendingCount = pendingApprovalOrderIds.length;

        let pendingOrdersRows = '';
        if (totalPendingCount > 0) {
          const otherPendingIds = pendingApprovalOrderIds.filter((oid) => String(oid) !== String(id));
          const pendingDocs = await Order.find({ _id: { $in: otherPendingIds } })
            .populate('party')
            .limit(5)
            .lean();

          pendingOrdersRows = pendingDocs
            .map((p, idx) => {
              const pOrderNo = p.order_no || String(p._id);
              const pCustName = p.party?.party_name || p.customer_name || 'N/A';
              const pOrderDate = p.order_date
                ? new Date(p.order_date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
                : 'N/A';
              const pExpDate = p.expected_delivery_date
                ? new Date(p.expected_delivery_date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
                : 'N/A';
              const pPriority = String(p.priority || 'normal').toUpperCase();
              const pPriorityClass = pPriority === 'URGENT' ? 'badge-priority-urgent' : pPriority === 'HIGH' ? 'badge-priority-high' : 'badge-priority-normal';

              return `<tr>
        <td class="text-center">${idx + 1}</td>
        <td class="font-semibold" style="color: #1e40af;">#${pOrderNo}</td>
        <td>${pCustName}</td>
        <td class="text-center">${pOrderDate}</td>
        <td class="text-center">${pExpDate}</td>
        <td class="text-center"><span class="${pPriorityClass}">${pPriority}</span></td>
      </tr>`;
            })
            .join('\n');
        }

        if (!pendingOrdersRows) {
          pendingOrdersRows = `<tr><td colspan="6" class="text-center" style="padding: 12px; color: #64748b;">No other orders currently pending admin approval.</td></tr>`;
        }

        const { shootAutoEmail, EMAIL_TEMPLATES } = require('../../utils/emailHelper');

        const formattedOrderDate = orderDoc.order_date
          ? new Date(orderDoc.order_date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
          : 'N/A';
        const formattedDeliveryDate = orderDoc.expected_delivery_date
          ? new Date(orderDoc.expected_delivery_date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
          : 'N/A';

        const priorityUpper = String(orderDoc.priority || 'normal').toUpperCase();
        const priorityClass = priorityUpper === 'URGENT' ? 'badge-priority-urgent' : priorityUpper === 'HIGH' ? 'badge-priority-high' : 'badge-priority-normal';
        const priorityBadge = `<span class="${priorityClass}">${priorityUpper}</span>`;

        await shootAutoEmail({
          recipient: recipientEmail,
          templateName: EMAIL_TEMPLATES.ADMIN_APPROVAL_PENDING,
          templateParams: {
            recipient: recipientEmail,
            subject: `Action Required: Admin Approval Pending for Order #${orderDoc.order_no || id}`,
            companyName: process.env.COMPANY_NAME || '',
            logoUrl: process.env.COMPANY_LOGO_URL || '',
            adminPersonName: 'Admin Team',
            orderNo: orderDoc.order_no || String(id),
            customerName: partyDoc?.party_name || orderDoc.customer_name || 'N/A',
            orderDate: formattedOrderDate,
            expectedDeliveryDate: formattedDeliveryDate,
            priorityBadge,
            totalPendingCount: totalPendingCount > 0 ? totalPendingCount : 1,
            pendingOrdersRows,
            year: new Date().getFullYear(),
          },
        });
      }
    } catch (_emailErr) {
      const { logger } = require('../../config/logger');
      if (logger) {
        logger.error(`[submitOrder] Error queuing admin approval pending email for order ${id}: ${_emailErr?.message}`, { error: _emailErr });
      }
    }
  }

  return {
    success: true,
    orderId: id,
    approval_created: approvalCreated,
    approval_error: approvalError,
  };
}

function parseDateOrNull(v) {
  if (v == null || v === '') return null;
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Live-sync a single Google Sheet row into an existing Order.
 * Lookup by Mongo `_id` or unique `order_no`. Creates are not supported
 * (orders require line items + party). Status / workflow fields are ignored.
 */
async function syncFromGoogleSheet(row) {
  const { Order, Party } = getModels();

  if (!row || typeof row !== 'object') {
    throw new ApiError(400, 'Invalid row payload');
  }

  const rawId = row._id || row.id || row.order_id;
  const isMongoId = rawId && mongoose.Types.ObjectId.isValid(String(rawId));
  const orderNoRaw = row.order_no || row.order_number || row.order_ref;
  const orderNo = orderNoRaw != null ? String(orderNoRaw).trim() : '';

  let doc = null;
  if (isMongoId) {
    doc = await Order.findOne({ _id: rawId, deletedAt: null });
  }
  if (!doc && orderNo) {
    doc = await Order.findOne({ order_no: orderNo, deletedAt: null });
  }

  if (!doc) {
    throw new ApiError(
      404,
      orderNo || rawId
        ? `Order not found for ${orderNo || rawId}. Export from Virtual Sheet first, then edit existing rows.`
        : 'Order ID or Order Number is required to sync',
    );
  }

  const PRIORITY_VALUES = new Set(['low', 'normal', 'high', 'urgent']);
  const PAYMENT_VALUES = new Set(['unpaid', 'partial', 'paid']);

  const payload = {};

  const priorityRaw = row.priority != null ? String(row.priority).trim().toLowerCase() : undefined;
  if (priorityRaw && PRIORITY_VALUES.has(priorityRaw)) {
    payload.priority = priorityRaw;
  }

  if (row.expected_delivery_date !== undefined || row.expected_delivery !== undefined) {
    const eddRaw = row.expected_delivery_date ?? row.expected_delivery;
    if (eddRaw !== '' && eddRaw != null) {
      const edd = parseDateOrNull(eddRaw);
      if (edd) payload.expected_delivery_date = edd;
    }
  }

  if (row.order_date !== undefined && row.order_date !== '' && row.order_date != null) {
    const od = parseDateOrNull(row.order_date);
    if (od) payload.order_date = od;
  }

  if (row.remarks !== undefined || row.notes !== undefined) {
    payload.remarks = String(row.remarks ?? row.notes ?? '').trim();
  }

  const paymentRaw =
    row.payment_status != null ? String(row.payment_status).trim().toLowerCase() : undefined;
  if (paymentRaw && PAYMENT_VALUES.has(paymentRaw)) {
    payload.payment_status = paymentRaw;
  }

  // Optional party reassignment by ObjectId or party_name
  const partyIdRaw = row.party || row.party_id;
  if (partyIdRaw && mongoose.Types.ObjectId.isValid(String(partyIdRaw))) {
    const partyOk = await Party.exists({ _id: partyIdRaw, deletedAt: null });
    if (partyOk) payload.party = partyIdRaw;
  } else if (row.party_name || row.party_name_label) {
    const name = String(row.party_name || row.party_name_label).trim();
    if (name) {
      const partyDoc = await Party.findOne({
        party_name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
        deletedAt: null,
      }).select('_id');
      if (partyDoc) payload.party = partyDoc._id;
    }
  }

  applyWhitelistedPatchToMongooseDoc(doc, payload);

  const recalcBase = doc.toObject();
  recalcCommercials(recalcBase);
  doc.set('order_items', recalcBase.order_items);
  doc.markModified('order_items');
  doc.set('subtotal', recalcBase.subtotal);
  doc.set('gst_amount', recalcBase.gst_amount);
  doc.set('grand_total', recalcBase.grand_total);

  await doc.save();
  return applyDerivedPriorityToOrder(toPlain(doc.toObject()));
}

const SUPER_SHEET_STATUS_TO_STAGE = Object.freeze({
  draft: ORDER_WORKFLOW_STAGE.SALES,
  submitted: ORDER_WORKFLOW_STAGE.SALES,
  coordinator_review: ORDER_WORKFLOW_STAGE.COORDINATOR_REVIEW || 'coordinator_review',
  sales_approved: ORDER_WORKFLOW_STAGE.ADMIN_REVIEW,
  finance_review: ORDER_WORKFLOW_STAGE.FINANCE_REVIEW,
  finance_approved: ORDER_WORKFLOW_STAGE.ACCOUNT_REVIEW,
  finance_rejected: ORDER_WORKFLOW_STAGE.FINANCE_REVIEW,
  account_review: ORDER_WORKFLOW_STAGE.ACCOUNT_REVIEW,
  account_approved: ORDER_WORKFLOW_STAGE.DISPATCH,
  account_rejected: ORDER_WORKFLOW_STAGE.ACCOUNT_REVIEW,
  dispatch: ORDER_WORKFLOW_STAGE.DISPATCH,
  in_transit: ORDER_WORKFLOW_STAGE.DISPATCH,
  delivered: ORDER_WORKFLOW_STAGE.DISPATCH,
  closed: ORDER_WORKFLOW_STAGE.COMPLETED,
  cancelled: ORDER_WORKFLOW_STAGE.CANCELLED,
  on_hold: ORDER_WORKFLOW_STAGE.ON_HOLD,
});

const SUPER_SHEET_STATUS_TO_LIFECYCLE = Object.freeze({
  draft: ORDER_LIFECYCLE_STATUS.DRAFT,
  submitted: ORDER_LIFECYCLE_STATUS.ACTIVE,
  coordinator_review: ORDER_LIFECYCLE_STATUS.ACTIVE,
  sales_approved: ORDER_LIFECYCLE_STATUS.ACTIVE,
  finance_review: ORDER_LIFECYCLE_STATUS.ACTIVE,
  finance_approved: ORDER_LIFECYCLE_STATUS.ACTIVE,
  finance_rejected: ORDER_LIFECYCLE_STATUS.ACTIVE,
  account_review: ORDER_LIFECYCLE_STATUS.ACTIVE,
  account_approved: ORDER_LIFECYCLE_STATUS.ACTIVE,
  account_rejected: ORDER_LIFECYCLE_STATUS.ACTIVE,
  dispatch: ORDER_LIFECYCLE_STATUS.ACTIVE,
  in_transit: ORDER_LIFECYCLE_STATUS.PARTIALLY_FULFILLED,
  delivered: ORDER_LIFECYCLE_STATUS.FULFILLED,
  closed: ORDER_LIFECYCLE_STATUS.FULFILLED,
  cancelled: ORDER_LIFECYCLE_STATUS.CANCELLED,
  on_hold: ORDER_LIFECYCLE_STATUS.ON_HOLD,
});

/**
 * Super-admin live sheet bypass: update any Order / order_items field
 * without workflow transition rules / department gates.
 */
async function superSheetUpdate(id, body, user) {
  if (!user || !hasOpmsRole(user, ROLES.SUPER_ADMIN)) {
    throw new ApiError(403, 'Only super_admin can use the orders sheet bypass');
  }
  if (!id || !mongoose.Types.ObjectId.isValid(String(id))) {
    throw new ApiError(400, 'Valid order id is required');
  }
  const patch = body && typeof body === 'object' && !Array.isArray(body) ? body : {};

  const doc = await getModels().Order.findOne({ _id: id, deletedAt: null });
  if (!doc) throw new ApiError(404, 'Order not found');

  const BLOCKED_KEYS = new Set(['_id', 'id', '__v', 'createdAt', 'updatedAt', 'deletedAt']);
  const DATE_KEYS = new Set([
    'order_date',
    'expected_delivery_date',
    'billing_date',
    'closed_at',
    'pricing_validity_start',
    'pricing_validity_end',
    'approved_at',
  ]);
  const BOOL_KEYS = new Set([
    'is_locked',
    'has_open_flags',
    'manual_price_override',
    'approval_required',
  ]);
  const NUMBER_KEYS = new Set([
    'current_revision',
    'subtotal',
    'discount_amount',
    'taxable_amount',
    'gst_amount',
    'grand_total',
    'extra_charges',
    'penalty_amount',
    'damage_charge',
    'open_flag_count',
  ]);
  const OBJECT_ID_KEYS = new Set([
    'party',
    'customer',
    'current_assignee',
    'assigned_sales_user',
    'closed_by',
    'created_by',
    'updated_by',
    'last_finance_approval',
    'last_admin_approval',
    'last_account_approval',
  ]);
  const ENUM_SETS = {
    status: new Set(ORDER_STATUS_VALUES),
    lifecycle_status: new Set(Object.values(ORDER_LIFECYCLE_STATUS)),
    workflow_stage: new Set(Object.values(ORDER_WORKFLOW_STAGE)),
    priority: new Set(['low', 'normal', 'high', 'urgent']),
    payment_status: new Set(['unpaid', 'partial', 'paid']),
    current_department: new Set(['super_admin', 'sales', 'coordinator', 'admin', 'finance', 'account', 'dispatch']),
    pending_with_role: new Set(['super_admin', 'sales', 'coordinator', 'admin', 'finance', 'account', 'dispatch']),
    finance_approval_status: new Set(['pending', 'partial', 'approved', 'rejected', 'full']),
    admin_approval_status: new Set(['pending', 'partial', 'approved', 'rejected', 'full']),
    account_approval_status: new Set(['pending', 'partial', 'approved', 'rejected', 'full']),
    allocation_status: new Set(['pending', 'partial', 'completed']),
    dispatch_status: new Set(['pending', 'partial', 'completed']),
    delivery_status: new Set(['pending', 'partial', 'completed']),
    highest_flag_severity: new Set(['none', 'low', 'medium', 'high', 'critical']),
  };

  const statusProvided = patch.status !== undefined && patch.status !== null && patch.status !== '';

  for (const [key, raw] of Object.entries(patch)) {
    if (BLOCKED_KEYS.has(key)) continue;
    if (key === 'order_items') continue; // handled below
    if (key.includes('$') || key.includes('.')) {
      throw new ApiError(400, `Invalid PATCH key "${key}"`);
    }

    let value = raw;

    if (ENUM_SETS[key]) {
      if (value === '' || value == null) continue;
      value = String(value).trim().toLowerCase();
      if (!ENUM_SETS[key].has(value)) {
        throw new ApiError(400, `Invalid ${key} "${raw}"`);
      }
    } else if (DATE_KEYS.has(key)) {
      if (value === '' || value == null) value = null;
      else {
        const d = parseDateOrNull(value);
        if (!d) throw new ApiError(400, `Invalid date for ${key}`);
        value = d;
      }
    } else if (BOOL_KEYS.has(key)) {
      value =
        value === true ||
        value === 'true' ||
        value === 1 ||
        value === '1' ||
        value === 'yes';
    } else if (NUMBER_KEYS.has(key)) {
      if (value === '' || value == null) value = 0;
      else value = Number(value);
      if (!Number.isFinite(value)) throw new ApiError(400, `Invalid number for ${key}`);
    } else if (OBJECT_ID_KEYS.has(key)) {
      if (value === '' || value == null) value = null;
      else {
        const sid = String(value).trim();
        if (!mongoose.Types.ObjectId.isValid(sid)) {
          throw new ApiError(400, `Invalid ObjectId for ${key}`);
        }
        value = sid;
      }
    } else if (typeof value === 'string') {
      value = value.trim();
    }

    doc.set(key, value);
  }

  if (Array.isArray(patch.order_items)) {
    doc.set('order_items', normalizeItems(patch.order_items));
    doc.markModified('order_items');
  }

  // When status changes and stage/lifecycle not explicitly set, map defaults
  if (statusProvided) {
    const nextStatus = String(doc.status).toLowerCase();
    if (patch.workflow_stage === undefined || patch.workflow_stage === null || patch.workflow_stage === '') {
      const mappedStage = SUPER_SHEET_STATUS_TO_STAGE[nextStatus];
      if (mappedStage) doc.set('workflow_stage', mappedStage);
    }
    if (patch.lifecycle_status === undefined || patch.lifecycle_status === null || patch.lifecycle_status === '') {
      const mappedLife = SUPER_SHEET_STATUS_TO_LIFECYCLE[nextStatus];
      if (mappedLife) doc.set('lifecycle_status', mappedLife);
    }
    if (nextStatus === ORDER_STATUS.CLOSED && !doc.closed_at) {
      doc.set('closed_at', new Date());
      if (!doc.closed_by) doc.set('closed_by', user._id);
    }
    if (nextStatus !== ORDER_STATUS.CLOSED && patch.closed_at === undefined) {
      // leave closed_at as patched; only clear if status left closed without explicit closed_at
      if (patch.status !== undefined) doc.set('closed_at', doc.closed_at);
    }
  }

  const recalcBase = doc.toObject();
  recalcCommercials(recalcBase);
  // Prefer sheet-provided totals when explicitly patched; otherwise use recalc
  if (patch.subtotal === undefined) doc.set('subtotal', recalcBase.subtotal);
  if (patch.gst_amount === undefined) doc.set('gst_amount', recalcBase.gst_amount);
  if (patch.grand_total === undefined) doc.set('grand_total', recalcBase.grand_total);
  if (patch.taxable_amount === undefined && recalcBase.taxable_amount != null) {
    doc.set('taxable_amount', recalcBase.taxable_amount);
  }
  doc.set('order_items', recalcBase.order_items);
  doc.markModified('order_items');
  doc.set('updated_by', user._id);

  await doc.save();

  if (Array.isArray(patch.order_items)) {
    try {
      const orderApprovalService = require('../orderApproval/orderApproval.service');
      await orderApprovalService.syncApprovalsFromOrderSuperSheet(doc._id);
    } catch (_err) {
      // Soft-fail sync so order save still succeeds; sheet can reload approvals.
    }
  }

  await activityService.create({
    actor: user._id,
    entity_type: 'order',
    entity_id: String(doc._id),
    action: 'updated',
    message: `Super-admin sheet bypass update on order ${doc.order_no}`,
    new_value: {
      status: doc.status,
      workflow_stage: doc.workflow_stage,
      lifecycle_status: doc.lifecycle_status,
      via: 'super_sheet',
      keys: Object.keys(patch),
    },
  }).catch(() => undefined);

  return applyDerivedPriorityToOrder(toPlain(doc.toObject()));
}

function formatInr(amount) {
  const n = Number(amount);
  const safe = Number.isFinite(n) ? n : 0;
  return `₹${safe.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatEmailDate(value) {
  if (!value) return 'N/A';
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return 'N/A';
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatPartyAddress(party, customerName) {
  const addr = party?.shipping_address || party?.billing_address || null;
  if (!addr || typeof addr !== 'object') {
    return customerName || 'N/A';
  }
  const parts = [
    customerName,
    addr.address_line_1,
    addr.address_line_2,
    addr.city,
    addr.state,
    addr.pincode,
    addr.country,
  ]
    .map((p) => (p != null ? String(p).trim() : ''))
    .filter(Boolean);
  return parts.length ? parts.join(', ') : customerName || 'N/A';
}

function buildClientItemsRows(orderItems = []) {
  return (orderItems || [])
    .map((item) => {
      const name = item.product_name || 'Item';
      const qty = Number(item.ordered_quantity ?? item.quantity ?? 0) || 0;
      const free = Number(item.free_quantity ?? 0) || 0;
      return `<tr>
                <td class="font-semibold">${name}</td>
                <td class="text-center">${qty}</td>
                <td class="text-center">${free}</td>
              </tr>`;
    })
    .join('\n');
}

function buildSalesItemsRows(orderItems = []) {
  return (orderItems || [])
    .map((item, idx) => {
      const name = item.product_name || 'Item';
      const qty = Number(item.ordered_quantity ?? item.quantity ?? 0) || 0;
      const free = Number(item.free_quantity ?? 0) || 0;
      const freeHtml =
        free > 0
          ? ` <span style="font-size: 11px; color: #0f766e;">(+${free} Free)</span>`
          : '';
      return `<tr>
                <td class="text-center">${idx + 1}</td>
                <td class="font-semibold">${name}</td>
                <td class="text-center">${qty}${freeHtml}</td>
              </tr>`;
    })
    .join('\n');
}

/**
 * After admin approves on create: enqueue order_received (client),
 * order_received_sales (sales), and due_sheet_pending (accounts custom email).
 */
async function shootPostAdminApprovalEmails(orderId, emailOptions = {}) {
  const { shouldSendWorkflowEmail } = require('../../utils/workflowEmail.helper');
  if (!shouldSendWorkflowEmail(emailOptions)) {
    return;
  }

  const { Order, Party, User } = getModels();
  const { shootAutoEmail, EMAIL_TEMPLATES } = require('../../utils/emailHelper');

  const orderDoc = await Order.findById(orderId).lean();
  if (!orderDoc) return;

  const partyDoc = orderDoc.party ? await Party.findById(orderDoc.party).lean() : null;
  const salesUser = orderDoc.assigned_sales_user
    ? await User.findById(orderDoc.assigned_sales_user).lean()
    : null;

  const customerName = partyDoc?.party_name || orderDoc.customer_name || 'N/A';
  const orderNo = orderDoc.order_no || String(orderId);
  const orderDate = formatEmailDate(orderDoc.order_date);
  const expectedDeliveryDate = formatEmailDate(orderDoc.expected_delivery_date);
  const shippingAddress = formatPartyAddress(partyDoc, customerName);
  const companyName = process.env.COMPANY_NAME || '';
  const year = new Date().getFullYear();
  const customEmail =
    process.env.ADMIN_EMAIL || process.env.SMTP_FROM || '';

  const explicitRecipients =
    Array.isArray(emailOptions?.recipients) && emailOptions.recipients.length > 0
      ? emailOptions.recipients
      : null;

  // Collect all known party emails (primary + contacts)
  const partyEmails = [];
  if (partyDoc?.email) partyEmails.push(partyDoc.email.trim());
  if (Array.isArray(partyDoc?.contacts)) {
    partyDoc.contacts.forEach((c) => {
      if (c?.email && !partyEmails.some((pe) => pe.toLowerCase() === c.email.trim().toLowerCase())) {
        partyEmails.push(c.email.trim());
      }
    });
  }

  // Party / Customer policy: No auto send to party unless explicitly requested
  const allowParty =
    (emailOptions?.send_to_party === true || emailOptions?.sendToParty === true) &&
    partyEmails.length > 0;

  // Filter party emails out of internal team recipient list
  const knownPartyEmailsSet = new Set(partyEmails.map((e) => e.toLowerCase()));
  const internalRecipients = explicitRecipients
    ? explicitRecipients.filter((r) => !knownPartyEmailsSet.has(r.trim().toLowerCase()))
    : null;

  const salesEmail = internalRecipients && internalRecipients.length > 0 ? internalRecipients : (salesUser?.email || customEmail);
  const dueSheetEmail =
    internalRecipients && internalRecipients.length > 0 ? internalRecipients : (process.env.ACCOUNT_EMAIL || process.env.DUE_SHEET_EMAIL || customEmail);

  const clientItemsRows =
    buildClientItemsRows(orderDoc.order_items) ||
    `<tr><td colspan="8" class="text-center" style="padding: 12px; color: #64748b;">No items</td></tr>`;
  const salesItemsRows =
    buildSalesItemsRows(orderDoc.order_items) ||
    `<tr><td colspan="3" class="text-center" style="padding: 12px; color: #64748b;">No items</td></tr>`;

  // Due-sheet pending bucket (same filters as orders tab=due_sheet_pending):
  // finance_review workflow + OrderApproval.is_due_sheet_uploaded is not true.
  const dueSheetPendingIds = await findOrderIdsWithDueSheetPending(getModels());
  const otherDueSheetPendingIds = dueSheetPendingIds.filter(
    (id) => String(id) !== String(orderId),
  );
  const pendingDueSheetDocs = await Order.find({
    _id: { $in: otherDueSheetPendingIds },
    deletedAt: null,
  })
    .populate('party')
    .sort({ order_date: -1 })
    .limit(5)
    .lean();

  const totalPendingCount = dueSheetPendingIds.includes(String(orderId))
    ? dueSheetPendingIds.length
    : dueSheetPendingIds.length + 1;
  let pendingOrdersRows = pendingDueSheetDocs
    .map((p, idx) => {
      const pOrderNo = p.order_no || String(p._id);
      const pCustName = p.party?.party_name || p.customer_name || 'N/A';
      const pOrderDate = formatEmailDate(p.order_date);
      const pExpDate = formatEmailDate(p.expected_delivery_date);
      const pPriority = String(p.priority || 'normal').toUpperCase();
      const pPriorityClass =
        pPriority === 'URGENT'
          ? 'badge-priority-urgent'
          : pPriority === 'HIGH'
            ? 'badge-priority-high'
            : 'badge-priority-normal';
      return `<tr>
      <td class="text-center">${idx + 1}</td>
      <td class="font-semibold" style="color: #1e40af;">#${pOrderNo}</td>
      <td>${pCustName}</td>
      <td class="text-center">${pOrderDate}</td>
      <td class="text-center">${pExpDate}</td>
      <td class="text-center"><span class="${pPriorityClass}">${pPriority}</span></td>
    </tr>`;
    })
    .join('\n');

  if (!pendingOrdersRows) {
    pendingOrdersRows = `<tr><td colspan="6" class="text-center" style="padding: 12px; color: #64748b;">No other orders currently pending due sheet.</td></tr>`;
  }

  const priorityUpper = String(orderDoc.priority || 'normal').toUpperCase();
  const priorityClass =
    priorityUpper === 'URGENT'
      ? 'badge-priority-urgent'
      : priorityUpper === 'HIGH'
        ? 'badge-priority-high'
        : 'badge-priority-normal';
  const priorityBadge = `<span class="${priorityClass}">${priorityUpper}</span>`;

  if (allowParty) {
    const chosenPartyRecipients = explicitRecipients
      ? explicitRecipients.filter((r) => knownPartyEmailsSet.has(r.trim().toLowerCase()))
      : [];
    const finalPartyRecipients = chosenPartyRecipients.length > 0 ? chosenPartyRecipients : partyEmails;

    await shootAutoEmail({
      recipient: finalPartyRecipients,
      templateName: EMAIL_TEMPLATES.ORDER_RECEIVED,
      templateParams: {
        recipient: partyDoc.email,
        subject: `Order Confirmation - #${orderNo}`,
        companyName,
        customerName: partyDoc?.contact_person || customerName,
        orderNo,
        orderDate,
        itemsRows: clientItemsRows,
        shippingAddress,
        year,
      },
    });
  }

  await shootAutoEmail({
    recipient: salesEmail,
    templateName: EMAIL_TEMPLATES.ORDER_RECEIVED_SALES,
    templateParams: {
      recipient: salesEmail,
      subject: `New Order Notification - #${orderNo}`,
      companyName,
      salesPersonName: salesUser?.name || 'Sales Team',
      customerName,
      orderNo,
      orderDate,
      itemsRows: salesItemsRows,
      shippingAddress,
      year,
    },
  });

  await shootAutoEmail({
    recipient: dueSheetEmail,
    templateName: EMAIL_TEMPLATES.DUE_SHEET_PENDING,
    templateParams: {
      recipient: dueSheetEmail,
      subject: `Action Required: Due Sheet Pending for Approved Order #${orderNo}`,
      companyName,
      accountPersonName: 'Accounts Team',
      approvedOrderNo: orderNo,
      orderNo,
      customerName,
      orderDate,
      expectedDeliveryDate,
      priorityBadge,
      totalPendingCount,
      pendingOrdersRows,
      year,
    },
  });
}

const { getOpmsCache, withInvalidation } = require('../../utils/opmsCache');

const invOrder = (fn) =>
  withInvalidation(fn, {
    prefixes: ['order:', 'orderlist:', 'dash:', 'finance:'],
  });

module.exports = {
  buildBaseQuery,
  list: (...args) => {
    const cache = getOpmsCache();
    const uid = String(args[1]?._id || args[1]?.id || 'anon');
    return cache.getOrSet(
      `order:list:${uid}:${cache.hashQuery(args[0])}`,
      () => list(...args),
      45
    );
  },
  getWorkflowContext,
  getWorkflowStats: (...args) => {
    const cache = getOpmsCache();
    const uid = String(args[1]?._id || args[1]?.id || 'anon');
    return cache.getOrSet(
      `order:wfstats:${uid}:${cache.hashQuery(args[0])}`,
      () => getWorkflowStats(...args),
      45
    );
  },
  getById: (...args) => {
    const id = String(args[0] || '');
    const uid = String(args[1]?._id || args[1]?.id || 'anon');
    return getOpmsCache().getOrSet(`order:item:${id}:${uid}`, () => getById(...args), 120);
  },
  create: invOrder(create),
  update: invOrder(update),
  transition: invOrder(transition),
  rollback: invOrder(rollback),
  submitOrder: invOrder(submitOrder),
  history,
  fulfillment,
  assignees,
  closeAfterFullDelivery: invOrder(closeAfterFullDelivery),
  recalcCommercials: invOrder(recalcCommercials),
  normalizeItems,
  listDeleted,
  softDelete: invOrder(softDelete),
  restore: invOrder(restore),
  resolveWorkflowAssigneeUserId,
  applyReturnSettlementToLine: invOrder(applyReturnSettlementToLine),
  grossAcceptedQty,
  syncDispatchDeliveredAfterSettlement: invOrder(syncDispatchDeliveredAfterSettlement),
  syncOrderPrioritiesFromEdd: invOrder(syncOrderPrioritiesFromEdd),
  processOrderJob: invOrder(processOrderJob),
  syncFromGoogleSheet: invOrder(syncFromGoogleSheet),
  superSheetUpdate: invOrder(superSheetUpdate),
  bulkTransferSales: invOrder(bulkTransferSales),
  shootPostAdminApprovalEmails,
};
