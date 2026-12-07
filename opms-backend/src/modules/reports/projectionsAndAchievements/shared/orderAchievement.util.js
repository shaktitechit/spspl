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

const OBJECT_ID_HEX_RE = /^[a-f0-9]{24}$/i;

/**
 * Extracts a clean product-group identifier or name string, discarding corrupted
 * values such as `"[object Object]"`, `"undefined"`, `"null"`, or whitespace.
 */
function sanitizeProductGroupValue(value) {
  if (value == null) return '';
  if (typeof value === 'object') {
    if (typeof value.toHexString === 'function') {
      return value.toHexString();
    }
    if (value._id != null) return sanitizeProductGroupValue(value._id);
    if (value.id != null) return sanitizeProductGroupValue(value.id);
    if (value.name != null) return sanitizeProductGroupValue(value.name);
    return '';
  }
  const str = String(value).trim();
  if (
    !str ||
    str === '[object Object]' ||
    str.toLowerCase() === 'undefined' ||
    str.toLowerCase() === 'null'
  ) {
    return '';
  }
  return str;
}

/**
 * Resolves the tracked ProductGroup ID for an order line.
 * Prefers the authoritative `Product.product_group` from the product catalog
 * (avoiding stale or `"[object Object]"` snapshots on `order_items`), falling
 * back to `item.product_group` when needed.
 */
function resolveMatchedProductGroupId(item, productGroups, productToGroupMap) {
  if (!item || !Array.isArray(productGroups) || productGroups.length === 0) {
    return null;
  }

  const productId = refId(item.product);
  const catalogPg = productId && productToGroupMap ? productToGroupMap.get(productId) : null;
  const candidates = [];
  const pushUnique = (val) => {
    const clean = sanitizeProductGroupValue(val);
    if (clean && !candidates.includes(clean)) {
      candidates.push(clean);
    }
  };

  pushUnique(catalogPg);
  pushUnique(item.product_group);

  if (candidates.length === 0) return null;

  // Pass 1: exact ID or exact case-insensitive label match
  for (const cand of candidates) {
    const lower = cand.toLowerCase();
    const exact = productGroups.find(
      (pg) => String(pg.id) === cand || String(pg.label || '').trim().toLowerCase() === lower
    );
    if (exact) return exact.id;
  }

  // Pass 2: safe substring match for legacy text labels (skip hex ObjectIds and tiny tokens)
  for (const cand of candidates) {
    if (OBJECT_ID_HEX_RE.test(cand)) continue;
    const lower = cand.toLowerCase();
    if (lower.length < 3) continue;

    let bestMatch = null;
    let bestScore = -1;
    for (const pg of productGroups) {
      const label = String(pg.label || '').trim().toLowerCase();
      if (label.length < 3) continue;
      if (label.includes(lower) || lower.includes(label)) {
        const score = Math.min(label.length, lower.length);
        if (score > bestScore) {
          bestScore = score;
          bestMatch = pg;
        }
      }
    }
    if (bestMatch) return bestMatch.id;
  }

  return null;
}

/**
 * Strips all-zero cells from a `monthlyProductGroups` map so report responses stay
 * compact (preventing huge chunked JSON payloads when tracking many parties & groups).
 */
function pruneMonthlyProductGroups(monthlyProductGroups) {
  if (!monthlyProductGroups || typeof monthlyProductGroups !== 'object') {
    return {};
  }
  const pruned = {};
  for (const [monthKey, pgMap] of Object.entries(monthlyProductGroups)) {
    if (!pgMap || typeof pgMap !== 'object') continue;
    let nonZeroMap = null;
    for (const [pgId, metric] of Object.entries(pgMap)) {
      if (!metric) continue;
      if (
        metric.quantity ||
        metric.value ||
        metric.projectedQuantity ||
        metric.projectedValue
      ) {
        if (!nonZeroMap) nonZeroMap = {};
        nonZeroMap[pgId] = metric;
      }
    }
    if (nonZeroMap) {
      pruned[monthKey] = nonZeroMap;
    }
  }
  return pruned;
}

function getDateFieldForDataType(dataType) {
  return dataType === 'billed' ? 'billing_date' : 'order_date';
}

function parseQueryDateBoundary(raw, isEnd = false) {
  if (!raw) return null;
  const str = String(raw).trim();
  if (!str) return null;
  const ymdMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (ymdMatch) {
    const year = parseInt(ymdMatch[1], 10);
    const monthIdx = parseInt(ymdMatch[2], 10) - 1;
    const day = parseInt(ymdMatch[3], 10);
    return isEnd
      ? new Date(Date.UTC(year, monthIdx, day, 23, 59, 59, 999))
      : new Date(Date.UTC(year, monthIdx, day, 0, 0, 0, 0));
  }
  const parsed = new Date(str);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Resolves the effective `[startDate, endDate]` window by intersecting optional
 * `date_from` / `date_to` (or `dateFrom` / `dateTo`) query parameters with the
 * selected Financial Year boundaries.
 */
function resolveEffectiveDateRange(fyStartDate, fyEndDate, query = {}) {
  const rawFrom = query.date_from || query.dateFrom || '';
  const rawTo = query.date_to || query.dateTo || '';
  const parsedFrom = parseQueryDateBoundary(rawFrom, false);
  const parsedTo = parseQueryDateBoundary(rawTo, true);

  let effectiveStartDate = fyStartDate;
  let effectiveEndDate = fyEndDate;

  if (parsedFrom && parsedFrom.getTime() > effectiveStartDate.getTime()) {
    effectiveStartDate = parsedFrom;
  }
  if (parsedTo && parsedTo.getTime() < effectiveEndDate.getTime()) {
    effectiveEndDate = parsedTo;
  }

  const isDateFiltered = Boolean(parsedFrom || parsedTo);
  const isEmptyRange = effectiveStartDate.getTime() > effectiveEndDate.getTime();

  return {
    effectiveStartDate,
    effectiveEndDate,
    isDateFiltered,
    isEmptyRange,
    dateFrom: parsedFrom ? String(rawFrom).trim() : null,
    dateTo: parsedTo ? String(rawTo).trim() : null,
  };
}

module.exports = {
  ORDER_ACHIEVEMENT_SELECT,
  buildOrderDateFilter,
  shouldIncludeOrderForReport,
  resolveOrderEventDate,
  isDateWithinRange,
  getDateFieldForDataType,
  resolveEffectiveDateRange,
  resolveLineQuantity,
  computeOrderLineAchievement,
  sanitizeProductGroupValue,
  resolveMatchedProductGroupId,
  pruneMonthlyProductGroups,
};
