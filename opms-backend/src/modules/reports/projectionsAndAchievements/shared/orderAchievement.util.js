/**
 * @fileoverview Shared order achievement computation for Party Performance & Sales Rep Performance.
 * Aligns Approved vs Billed inclusion, event date bucketing, kit shell/bucket handling,
 * and With GST vs Without GST line pricing with OPMS dashboard (`ordersSummary.service.js`)
 * and commercial calculations (`order.service.js`).
 * @module modules/reports/projectionsAndAchievements/shared/orderAchievement.util
 */
const { deriveOrderWorkflowStatus } = require('../../../orders/orderListPage.service');

const ORDER_ACHIEVEMENT_SELECT = [
  'order_no',
  'order_date',
  'billing_date',
  'dispatched_at',
  'dispatch_date',
  'createdAt',
  'status',
  'lifecycle_status',
  'workflow_stage',
  'current_action',
  'dispatch_status',
  'delivery_status',
  'closed_at',
  'billing_status',
  'deletedAt',
  'party',
  'assigned_sales_user',
  'created_by',
  'order_items',
  'grand_total',
].join(' ');

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function refId(value) {
  if (value == null || value === '') return '';
  if (typeof value === 'object') return String(value._id ?? value.id ?? '');
  return String(value);
}

/**
 * Builds a MongoDB date-range filter clause safe to compose inside `$and`.
 */
function buildOrderDateFilter(dataType, startDate, endDate) {
  if (dataType === 'billed') {
    return {
      $or: [
        { billing_date: { $gte: startDate, $lte: endDate } },
        { dispatched_at: { $gte: startDate, $lte: endDate } },
        { dispatch_date: { $gte: startDate, $lte: endDate } },
      ],
    };
  }
  return {
    $or: [
      { order_date: { $gte: startDate, $lte: endDate } },
      { order_date: null, createdAt: { $gte: startDate, $lte: endDate } },
      { order_date: { $exists: false }, createdAt: { $gte: startDate, $lte: endDate } },
    ],
  };
}

/**
 * Determines whether an order counts toward achievements for the given dataType ('approved' | 'billed').
 * Mirrors `shouldInclude` in `ordersSummary.service.js`.
 */
function shouldIncludeOrderForReport(order, dataType) {
  if (!order || order.deletedAt != null) return false;
  const status = deriveOrderWorkflowStatus(order);
  if (
    status === 'draft' ||
    status === 'deleted' ||
    status === 'cancelled' ||
    status === 'finance_rejected' ||
    status === 'rejected' ||
    status === 'on_hold'
  ) {
    return false;
  }

  if (dataType === 'billed') {
    return Boolean(order.billing_date || order.dispatched_at || order.dispatch_date);
  }

  return true;
}

/**
 * Resolves the date used to bucket an order into a Financial Year & month.
 * - 'billed': billing_date || dispatched_at || dispatch_date
 * - 'approved': order_date || createdAt
 */
function resolveOrderEventDate(order, dataType) {
  const raw =
    dataType === 'billed'
      ? order.billing_date || order.dispatched_at || order.dispatch_date
      : order.order_date || order.createdAt;
  if (!raw) return null;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
}

function isDateWithinRange(dateObj, startDate, endDate) {
  if (!dateObj) return false;
  const ts = dateObj.getTime();
  return ts >= startDate.getTime() && ts <= endDate.getTime();
}

function isKitBucketLine(item) {
  return Boolean(refId(item?.kit_parent_product));
}

function isKitShellLine(item, allItems, productTypeMap) {
  if (!item || refId(item.kit_parent_product)) return false;
  if (String(item.product_type || '').toLowerCase() === 'kit') return true;
  const productId = refId(item.product);
  if (productId && productTypeMap && String(productTypeMap.get(productId) || '').toLowerCase() === 'kit') {
    return true;
  }
  if (!productId) return false;
  return (allItems || []).some((other) => refId(other?.kit_parent_product) === productId);
}

/**
 * Resolves the active commercial/fulfillment quantity for an order line.
 * - 'approved': item.approved_quantity
 * - 'billed': explicit dispatched_quantity (> 0) else fallback approved/ordered quantity
 */
function resolveLineQuantity(item, dataType) {
  if (dataType === 'billed') {
    const explicit = num(
      item.dispatched_quantity ?? item.dispatch_quantity ?? item.billed_dispatched_quantity
    );
    if (explicit > 0) return explicit;
    return num(item.approved_quantity ?? item.ordered_quantity ?? item.quantity);
  }
  return num(item.approved_quantity);
}

/**
 * Computes `{ quantity, value }` contribution for a single order item under
 * the configured `dataType` ('approved' | 'billed') and `gstMode` ('with_gst' | 'without_gst').
 *
 * Kit rules:
 * - Quantity excludes kit shells (commercial-only wrapper).
 * - Value excludes kit buckets (fulfillment-only children; commercial value sits on shell).
 */
function computeOrderLineAchievement(item, allItems, dataType, gstMode, productTypeMap) {
  if (!item || item.line_status === 'cancelled') {
    return { quantity: 0, value: 0 };
  }

  const rawQty = resolveLineQuantity(item, dataType);
  if (rawQty <= 0) {
    return { quantity: 0, value: 0 };
  }

  const shell = isKitShellLine(item, allItems, productTypeMap);
  const bucket = isKitBucketLine(item);

  const quantity = shell ? 0 : rawQty;

  let value = 0;
  if (!bucket) {
    const unitPrice = num(item.unit_price ?? item.approved_unit_price ?? item.rate);
    const gross = rawQty * unitPrice;

    let discount = 0;
    const discountPct = num(item.discount_percent);
    const discountAmt = num(item.discount_amount);
    if (discountPct > 0) {
      discount = (gross * discountPct) / 100;
    } else if (discountAmt > 0) {
      const refQty = num(item.ordered_quantity ?? item.quantity ?? item.approved_quantity);
      discount = refQty > 0 ? (discountAmt * rawQty) / refQty : discountAmt;
    }

    const taxable = Math.max(0, gross - discount);
    const gstPct = num(item.gst_percent ?? item.tax_percent);
    value = gstMode === 'without_gst' ? taxable : taxable * (1 + gstPct / 100);
  }

  return { quantity, value };
}

module.exports = {
  ORDER_ACHIEVEMENT_SELECT,
  buildOrderDateFilter,
  shouldIncludeOrderForReport,
  resolveOrderEventDate,
  isDateWithinRange,
  resolveLineQuantity,
  computeOrderLineAchievement,
};
