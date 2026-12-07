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

const MONGO_ID_RE = /^[0-9a-fA-F]{24}$/;

export function resolveUnitLabel(
  rawUnit: unknown,
  unitNameById?: Map<string, string>,
): string {
  if (!rawUnit) return "";
  if (typeof rawUnit === "object") {
    const o = rawUnit as { name?: unknown; _id?: unknown; id?: unknown };
    if (typeof o.name === "string" && o.name.trim()) {
      return o.name.trim();
    }
    const id = idFromRef(rawUnit);
    return id ? unitNameById?.get(id) ?? "" : "";
  }
  if (typeof rawUnit === "string") {
    const trimmed = rawUnit.trim();
    if (!trimmed) return "";
    if (unitNameById?.has(trimmed)) return unitNameById.get(trimmed) ?? "";
    if (MONGO_ID_RE.test(trimmed)) return "";
    return trimmed;
  }
  return "";
}

export function kitComponentLabel(
  ref: unknown,
  unitNameById?: Map<string, string>,
): {
  name: string;
  sku: string;
  hsn_code: string;
  unit: string;
} {
  if (!ref) return { name: "—", sku: "", hsn_code: "", unit: "" };
  if (typeof ref === "string") return { name: ref, sku: "", hsn_code: "", unit: "" };
  if (typeof ref === "object") {
    const o = ref as {
      product_name?: string;
      _id?: string;
      sku?: string;
      hsn_code?: string;
      unit?: unknown;
    };
    return {
      name: String(o.product_name || o._id || "—"),
      sku: String(o.sku || ""),
      hsn_code: String(o.hsn_code || ""),
      unit: resolveUnitLabel(o.unit, unitNameById),
    };
  }
  return { name: "—", sku: "", hsn_code: "", unit: "" };
}

export function pickKitList(raw: unknown): ProductKitItemRecord[] {
  if (Array.isArray(raw)) return raw as ProductKitItemRecord[];
  if (raw && typeof raw === "object") {
    const o = raw as Record<string, unknown>;
    if (Array.isArray(o.items)) return o.items as ProductKitItemRecord[];
    if (Array.isArray(o.data)) return o.items as ProductKitItemRecord[] ?? (o.data as ProductKitItemRecord[]);
  }
  return [];
}

/** Map kit product id → composition record. */
export function buildKitCompositionMap(
  raw: unknown,
): Map<string, ProductKitItemRecord> {
  const map = new Map<string, ProductKitItemRecord>();
  const list = Array.isArray(raw)
    ? (raw as ProductKitItemRecord[])
    : raw && typeof raw === "object"
      ? Array.isArray((raw as Record<string, unknown>).items)
        ? ((raw as Record<string, unknown>).items as ProductKitItemRecord[])
        : Array.isArray((raw as Record<string, unknown>).data)
          ? ((raw as Record<string, unknown>).data as ProductKitItemRecord[])
          : []
      : [];
  for (const row of list) {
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
  hsn_code: string;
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
 * for order_items payloads.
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
        hsn_code: label.hsn_code,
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

export type OrderItemBucketPayload = {
  _id?: string;
  product: string;
  product_name: string;
  sku: string;
  hsn_code: string;
  brand: string;
  manufacturer: string;
  product_group: string;
  unit: string;
  quantity: number;
  ordered_quantity: number;
  free_quantity: number;
  unit_price: number;
  discount_percent: number;
  discount_amount: number;
  gst_percent: number;
  applied_rate_type: "MANUAL";
  taxable_amount: number;
  gst_amount: number;
  total_amount: number;
  remarks: string;
  kit_parent_product: string;
  manual_price_override: boolean;
};

/** Serialize an expanded kit bucket row for `order_items` create/convert payloads. */
export function toOrderItemBucketPayload(
  b: ExpandedKitBucket,
): OrderItemBucketPayload {
  return {
    product: b.product,
    product_name: b.product_name,
    sku: b.sku || "",
    hsn_code: b.hsn_code || "",
    brand: "",
    manufacturer: "",
    product_group: "",
    unit: "pcs",
    quantity: b.ordered_quantity,
    ordered_quantity: b.ordered_quantity,
    free_quantity: b.free_quantity,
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

/** Preview BOM rows under a kit line in create/convert UI. */
export function previewKitBuckets(
  kitProductId: string,
  kitQty: number,
  freeQty: number,
  compositionByKitId: Map<string, ProductKitItemRecord>,
  unitNameById?: Map<string, string>,
): Array<{
  productId: string;
  name: string;
  sku: string;
  hsn_code: string;
  unit: string;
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
    hsn_code: string;
    unit: string;
    percentage: number;
    quantity: number;
    free_quantity: number;
  }> = [];
  for (const comp of composition.items ?? []) {
    if (comp.is_active === false) continue;
    const individualId = idFromRef(comp.individual);
    if (!individualId) continue;
    const pct = Number(comp.percentage) || 0;
    const label = kitComponentLabel(comp.individual, unitNameById);
    out.push({
      productId: individualId,
      name: label.name,
      sku: label.sku,
      hsn_code: label.hsn_code,
      unit: label.unit,
      percentage: pct,
      quantity: kitBucketItemQty(kitQty, pct, headPct),
      free_quantity: kitBucketItemQty(freeQty, pct, headPct),
    });
  }
  return out;
}
