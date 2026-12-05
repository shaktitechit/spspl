import type { ProductKitItemRecord } from "@/store/api/slices/productKitItemsApi";

export function idFromRef(ref: unknown): string {
  if (typeof ref === "string") return ref.trim();
  if (ref && typeof ref === "object" && "_id" in ref) {
    return String((ref as { _id: unknown })._id ?? "").trim();
  }
  if (ref && typeof ref === "object" && "id" in ref) {
    return String((ref as { id: unknown }).id ?? "").trim();
  }
  return "";
}

export function hasKitParent(ref: unknown): boolean {
  return Boolean(idFromRef(ref));
}

/** Resolve positive head_percentage baseline (defaults to 100). */
export function resolveHeadPercentage(raw: unknown): number {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : 100;
}

/** Resolve positive head_quantity baseline (defaults to 1). */
export function resolveHeadQuantity(raw: unknown): number {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : 1;
}

/** Kit component qty from kit line qty scaled by head kit percentage (default ÷ 100). */
export function kitBucketItemQty(
  kitQty: number,
  percentage: number,
  headPercentage = 100,
): number {
  const k = Number(kitQty);
  const pct = Number(percentage);
  const hp = resolveHeadPercentage(headPercentage);
  if (!Number.isFinite(k) || k <= 0 || !Number.isFinite(pct) || pct <= 0) {
    return 0;
  }
  return Math.round((k * pct) / hp);
}

export function kitComponentLabel(ref: unknown): {
  name: string;
  sku: string;
  hsn_code: string;
} {
  if (!ref) return { name: "—", sku: "", hsn_code: "" };
  if (typeof ref === "string") return { name: ref, sku: "", hsn_code: "" };
  if (typeof ref === "object") {
    const o = ref as {
      product_name?: string;
      _id?: string;
      sku?: string;
      hsn_code?: string;
    };
    return {
      name: String(o.product_name || o._id || "—"),
      sku: String(o.sku || ""),
      hsn_code: String(o.hsn_code || ""),
    };
  }
  return { name: "—", sku: "", hsn_code: "" };
}

export function pickKitList(raw: unknown): ProductKitItemRecord[] {
  if (Array.isArray(raw)) return raw as ProductKitItemRecord[];
  if (raw && typeof raw === "object") {
    const o = raw as Record<string, unknown>;
    if (Array.isArray(o.items)) return o.items as ProductKitItemRecord[];
    if (Array.isArray(o.data)) return o.data as ProductKitItemRecord[];
  }
  return [];
}

/** Map kit product id → composition record. */
export function buildKitCompositionMap(
  raw: unknown,
): Map<string, ProductKitItemRecord> {
  const map = new Map<string, ProductKitItemRecord>();
  for (const row of pickKitList(raw)) {
    const kitId = idFromRef(row.kit);
    if (kitId) map.set(kitId, row);
  }
  return map;
}

export function isKitProductId(
  productId: string,
  compositionByKitId: Map<string, ProductKitItemRecord>,
  productTypeById?: Map<string, string>,
): boolean {
  if (!productId) return false;
  if (productTypeById?.has(productId)) {
    return String(productTypeById.get(productId) || "").toLowerCase() === "kit";
  }
  return compositionByKitId.has(productId);
}

/** Build productId -> lowercase product_type lookup from catalog product records. */
export function buildProductTypeMap(
  products: ReadonlyArray<Record<string, unknown>>,
): Map<string, string> {
  const map = new Map<string, string>();
  for (const p of products) {
    const id = idFromRef(p._id ?? p.id);
    const t = typeof p.product_type === "string" ? p.product_type.trim().toLowerCase() : "";
    if (id && t) map.set(id, t);
  }
  return map;
}

export type ExpandableKitLine = {
  product: string;
  product_name?: string;
  ordered_quantity: number;
  approved_quantity?: number;
  free_quantity?: number;
};

export type ExpandedKitBucket = {
  product: string;
  product_name: string;
  sku: string;
  ordered_quantity: number;
  approved_quantity: number;
  free_quantity: number;
  kit_parent_product: string;
  remarks: string;
  unit_price: number;
  gst_percent: number;
  discount_percent: number;
  discount_amount: number;
  applied_rate_type: string;
  manual_price_override: boolean;
  taxable_amount: number;
  gst_amount: number;
  total_amount: number;
  order_item_id?: string;
};

/**
 * Expand commercial kit lines into zero-priced individual bucket rows
 * for order_items / approval_items payloads.
 */
export function expandKitBucketLines(
  lines: ExpandableKitLine[],
  compositionByKitId: Map<string, ProductKitItemRecord>,
  options: {
    orderItems?: Record<string, unknown>[];
    productTypeById?: Map<string, string>;
  } = {},
): ExpandedKitBucket[] {
  const orderItems = options.orderItems ?? [];
  const expanded: ExpandedKitBucket[] = [];

  for (const line of lines) {
    const productId = idFromRef(line.product);
    if (!productId) continue;
    if (!isKitProductId(productId, compositionByKitId, options.productTypeById)) {
      continue;
    }

    const kitQty = Number(
      line.approved_quantity ?? line.ordered_quantity ?? 0,
    );
    if (!(kitQty > 0)) continue;

    const composition = compositionByKitId.get(productId);
    const headPct = resolveHeadPercentage(composition?.head_percentage);
    const comps = (composition?.items ?? []).filter((c) => c.is_active !== false);
    for (const comp of comps) {
      const individualId = idFromRef(comp.individual);
      if (!individualId) continue;
      const pct = Number(comp.percentage) || 0;
      const qty = kitBucketItemQty(kitQty, pct, headPct);
      if (qty < 1) continue;
      const freeQty = kitBucketItemQty(Number(line.free_quantity || 0), pct, headPct);
      const label = kitComponentLabel(comp.individual);
      const existing = orderItems.find((oi) => {
        return (
          idFromRef(oi.product) === individualId &&
          idFromRef(oi.kit_parent_product) === productId
        );
      });

      expanded.push({
        product: individualId,
        product_name: label.name,
        sku: label.sku,
        ordered_quantity: qty,
        approved_quantity: qty,
        free_quantity: freeQty,
        kit_parent_product: productId,
        remarks: `Kit bucket of ${line.product_name || "kit"}`,
        unit_price: 0,
        gst_percent: 0,
        discount_percent: 0,
        discount_amount: 0,
        applied_rate_type: "MANUAL",
        manual_price_override: true,
        taxable_amount: 0,
        gst_amount: 0,
        total_amount: 0,
        order_item_id: existing
          ? String(existing._id ?? existing.id ?? "")
          : undefined,
      });
    }
  }

  return expanded;
}

/** Serialize an expanded kit bucket row for `order_items` create/patch payloads. */
export function toOrderItemBucketPayload(
  b: ExpandedKitBucket,
): Record<string, unknown> {
  return {
    product: b.product,
    product_name: b.product_name,
    sku: b.sku || "",
    brand: "",
    manufacturer: "",
    product_group: "",
    unit: "",
    ordered_quantity: b.ordered_quantity,
    free_quantity: b.free_quantity,
    allocated_quantity: 0,
    dispatched_quantity: 0,
    delivered_quantity: 0,
    cancelled_quantity: 0,
    unit_price: 0,
    discount_percent: 0,
    discount_amount: 0,
    gst_percent: 0,
    applied_rate_type: "MANUAL",
    taxable_amount: 0,
    gst_amount: 0,
    total_amount: 0,
    remarks: b.remarks,
    kit_parent_product: b.kit_parent_product,
    manual_price_override: true,
    ...(b.order_item_id ? { _id: b.order_item_id } : {}),
  };
}

/** Serialize an expanded kit bucket row for `approval_items` on create/approve. */
export function toApprovalItemBucketPayload(
  b: ExpandedKitBucket,
): Record<string, unknown> {
  return {
    product: b.product,
    ordered_quantity: b.ordered_quantity,
    approved_quantity: b.approved_quantity,
    approved_unit_price: 0,
    ordered_unit_price: 0,
    free_quantity: b.free_quantity,
    discount_percent: 0,
    discount_amount: 0,
    gst_percent: 0,
    applied_rate_type: "MANUAL",
    approved_total_amount: 0,
    approval_status: "fully_approved",
    remarks: b.remarks,
    kit_parent_product: b.kit_parent_product,
    manual_price_override: true,
    rate_mapped: true,
  };
}

/** Preview BOM rows under a kit line in create/edit UI. */
export function previewKitBuckets(
  kitProductId: string,
  kitQty: number,
  freeQty: number,
  compositionByKitId: Map<string, ProductKitItemRecord>,
): Array<{
  productId: string;
  name: string;
  sku: string;
  percentage: number;
  quantity: number;
  free_quantity: number;
}> {
  const composition = compositionByKitId.get(kitProductId);
  if (!composition) return [];
  const headPct = resolveHeadPercentage(composition.head_percentage);
  const out: Array<{
    productId: string;
    name: string;
    sku: string;
    percentage: number;
    quantity: number;
    free_quantity: number;
  }> = [];
  for (const comp of composition.items ?? []) {
    if (comp.is_active === false) continue;
    const individualId = idFromRef(comp.individual);
    if (!individualId) continue;
    const pct = Number(comp.percentage) || 0;
    const label = kitComponentLabel(comp.individual);
    out.push({
      productId: individualId,
      name: label.name,
      sku: label.sku,
      percentage: pct,
      quantity: kitBucketItemQty(kitQty, pct, headPct),
      free_quantity: kitBucketItemQty(freeQty, pct, headPct),
    });
  }
  return out;
}

/** Keep existing kit bucket rows when rewriting commercial order_items. */
export function preserveKitBucketItems(
  detailItems: Record<string, unknown>[] | undefined,
  commercialItems: Record<string, unknown>[],
): Record<string, unknown>[] {
  if (!Array.isArray(detailItems)) return commercialItems;
  const buckets = detailItems
    .filter((item) => hasKitParent(item.kit_parent_product))
    .map((item) => {
      const o: Record<string, unknown> = {
        product: idFromRef(item.product),
        product_name: String(item.product_name ?? ""),
        sku: String(item.sku ?? ""),
        brand: String(item.brand ?? ""),
        manufacturer: String(item.manufacturer ?? ""),
        product_group: String(item.product_group ?? ""),
        unit: String(item.unit ?? ""),
        quantity: Number(item.ordered_quantity ?? item.quantity ?? 0),
        ordered_quantity: Number(item.ordered_quantity ?? item.quantity ?? 0),
        approved_quantity: Number(item.approved_quantity ?? 0),
        unit_price: Number(item.unit_price ?? 0),
        discount_amount: Number(item.discount_amount ?? 0),
        gst_percent: Number(item.gst_percent ?? 0),
        applied_rate_type: item.applied_rate_type || "MANUAL",
        kit_parent_product: idFromRef(item.kit_parent_product),
        remarks: String(item.remarks ?? ""),
        manual_price_override: true,
      };
      const id = idFromRef(item._id);
      if (id) o._id = id;
      return o;
    });
  return [...commercialItems, ...buckets];
}

/**
 * Partition `order_items` into commercial parent lines, kit bucket child lines
 * grouped by parent kit product ID, and any orphan bucket lines.
 */
export function partitionOrderItemsWithKitBuckets<
  T extends Record<string, unknown>,
>(
  items: ReadonlyArray<T>,
): {
  parentItems: T[];
  bucketsByParent: Map<string, T[]>;
  orphanBuckets: T[];
} {
  const parentItems: T[] = [];
  const bucketsByParent = new Map<string, T[]>();

  for (const line of items) {
    const parentId = idFromRef(line.kit_parent_product);
    if (!parentId) {
      parentItems.push(line);
      continue;
    }
    const list = bucketsByParent.get(parentId) ?? [];
    list.push(line);
    bucketsByParent.set(parentId, list);
  }

  const parentIds = new Set(
    parentItems.map((line) => idFromRef(line.product)).filter(Boolean),
  );
  const orphanBuckets: T[] = [];
  for (const [parentId, rows] of bucketsByParent) {
    if (!parentIds.has(parentId)) {
      orphanBuckets.push(...rows);
    }
  }

  return { parentItems, bucketsByParent, orphanBuckets };
}

/**
 * Serialize a draft `order_items` row for order submission, preserving
 * zero-priced kit bucket metadata (`kit_parent_product`, `manual_price_override`).
 */
export function serializeSubmitOrderItem(
  line: Record<string, unknown>,
): Record<string, unknown> {
  const kitParent = idFromRef(line.kit_parent_product);
  const isBucket = Boolean(kitParent);
  const item: Record<string, unknown> = {
    product: idFromRef(line.product),
    product_name: String(line.product_name ?? "—"),
    sku: typeof line.sku === "string" ? line.sku : "",
    ordered_quantity: Number(line.ordered_quantity ?? line.quantity ?? 0),
    free_quantity: Number(line.free_quantity ?? line.free_qty ?? 0),
    unit_price: isBucket ? 0 : Number(line.unit_price ?? 0),
    discount_percent: isBucket ? 0 : Number(line.discount_percent ?? 0),
    discount_amount: isBucket ? 0 : Number(line.discount_amount ?? 0),
    gst_percent: isBucket ? 0 : Number(line.gst_percent ?? 18),
    applied_rate_type: isBucket
      ? "MANUAL"
      : !line.applied_rate_type || line.applied_rate_type === "MANUAL"
        ? "SR"
        : String(line.applied_rate_type),
    remarks: typeof line.remarks === "string" ? line.remarks.trim() : "",
    ...(isBucket
      ? {
          kit_parent_product: kitParent,
          manual_price_override: true,
        }
      : {}),
  };
  const id = line._id ?? line.id;
  if (id) item._id = String(id);
  return item;
}

/**
 * Serialize an `approval_items` row for order submission, preserving
 * zero-priced kit bucket metadata (`kit_parent_product`, `manual_price_override`, `rate_mapped`).
 */
export function serializeSubmitApprovalItem(
  line: Record<string, unknown>,
  lineTotal: number,
): Record<string, unknown> {
  const kitParent = idFromRef(line.kit_parent_product);
  const isBucket = Boolean(kitParent);
  const qty = Number(line.ordered_quantity ?? line.quantity ?? 0);
  const item: Record<string, unknown> = {
    product: idFromRef(line.product),
    ordered_quantity: qty,
    approved_quantity: qty,
    approved_unit_price: isBucket ? 0 : Number(line.unit_price ?? 0),
    ordered_unit_price: isBucket ? 0 : Number(line.unit_price ?? 0),
    free_quantity: Number(line.free_quantity ?? line.free_qty ?? 0),
    discount_percent: isBucket ? 0 : Number(line.discount_percent ?? 0),
    discount_amount: isBucket ? 0 : Number(line.discount_amount ?? 0),
    gst_percent: isBucket ? 0 : Number(line.gst_percent ?? 18),
    applied_rate_type: isBucket
      ? "MANUAL"
      : !line.applied_rate_type || line.applied_rate_type === "MANUAL"
        ? "SR"
        : String(line.applied_rate_type),
    approved_total_amount: isBucket ? 0 : lineTotal,
    approval_status: "fully_approved",
    remarks: typeof line.remarks === "string" ? line.remarks.trim() : "",
    ...(isBucket
      ? {
          kit_parent_product: kitParent,
          manual_price_override: true,
          rate_mapped: true,
        }
      : {}),
  };
  const id = line._id ?? line.id;
  if (id) item.order_item_id = String(id);
  return item;
}
