"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Link2, Package, Plus, Search, Trash2, X } from "lucide-react";

import { toast } from "@/lib/toast";
import {
  resolveHeadPercentage,
  resolveHeadQuantity,
} from "@/components/portal/shared/lib/kitBucketExpand";
import {
  useListProductsQuery,
  type ProductKitComponent,
  type ProductKitComponentWrite,
  type ProductKitItemRecord,
} from "@/store/api";

const inputClass =
  "w-full rounded-lg border border-slate-200/95 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-500/25 dark:border-white/15 dark:bg-slate-950 dark:text-slate-50";
const labelClass = "text-xs font-medium text-slate-700 dark:text-slate-300";

export type CatalogIndividualProduct = {
  _id?: string;
  id?: string;
  product_name?: string;
  hsn_code?: string;
  product_type?: string;
  generic_name?: string;
  base_price?: number;
  is_active?: boolean;
};

export type HeadKitConfig = {
  quantity: string;
  percentage: string;
};

export const DEFAULT_HEAD_KIT: HeadKitConfig = {
  quantity: "1",
  percentage: "100",
};

export function formatKitNumber(n: number): string {
  if (!Number.isFinite(n)) return "";
  return String(Number(n.toFixed(4)));
}

export function computePercentageFromQty(
  itemQtyRaw: string,
  head: HeadKitConfig,
): string {
  if (itemQtyRaw.trim() === "") return "";
  const iq = Number(itemQtyRaw);
  const hq = Number(head.quantity);
  const hp = Number(head.percentage);
  if (
    !Number.isFinite(iq) ||
    iq < 0 ||
    !Number.isFinite(hq) ||
    hq <= 0 ||
    !Number.isFinite(hp) ||
    hp <= 0
  ) {
    return "";
  }
  return formatKitNumber((iq / hq) * hp);
}

export function computeQtyFromPercentage(
  itemPctRaw: string,
  head: HeadKitConfig,
): string {
  if (itemPctRaw.trim() === "") return "";
  const ip = Number(itemPctRaw);
  const hq = Number(head.quantity);
  const hp = Number(head.percentage);
  if (
    !Number.isFinite(ip) ||
    ip < 0 ||
    !Number.isFinite(hq) ||
    hq <= 0 ||
    !Number.isFinite(hp) ||
    hp <= 0
  ) {
    return "";
  }
  return formatKitNumber((ip / hp) * hq);
}

export function compositionToHeadKit(
  record: ProductKitItemRecord | null | undefined,
): HeadKitConfig {
  return {
    quantity: formatKitNumber(resolveHeadQuantity(record?.head_quantity)),
    percentage: formatKitNumber(resolveHeadPercentage(record?.head_percentage)),
  };
}

export function headKitKey(head: HeadKitConfig): string {
  return JSON.stringify({
    quantity: resolveHeadQuantity(head.quantity),
    percentage: resolveHeadPercentage(head.percentage),
  });
}

export function validateHeadKitConfig(head: HeadKitConfig): string | null {
  const hq = Number(head.quantity);
  if (head.quantity.trim() === "" || !Number.isFinite(hq) || hq <= 0) {
    return "Head kit quantity must be greater than 0";
  }
  const hp = Number(head.percentage);
  if (
    head.percentage.trim() === "" ||
    !Number.isFinite(hp) ||
    hp <= 0 ||
    hp > 1000
  ) {
    return "Head kit percentage must be greater than 0 and at most 1000";
  }
  return null;
}

export type DraftKitBucketItem = {
  individualId: string;
  product_name: string;
  hsn_code: string;
  generic_name: string;
  base_price?: number;
  percentage: string;
  quantity: string;
  remarks: string;
};

function pickProductList(raw: unknown): CatalogIndividualProduct[] {
  if (Array.isArray(raw)) return raw as CatalogIndividualProduct[];
  if (raw && typeof raw === "object") {
    const o = raw as Record<string, unknown>;
    if (Array.isArray(o.items)) return o.items as CatalogIndividualProduct[];
    if (Array.isArray(o.data)) return o.data as CatalogIndividualProduct[];
  }
  return [];
}

export function catalogProductId(
  p: CatalogIndividualProduct | string | null | undefined,
): string {
  if (!p) return "";
  if (typeof p === "string") return p;
  return String(p._id ?? p.id ?? "");
}

export function formatIndividualProductOption(p: CatalogIndividualProduct): string {
  const name = p.product_name || catalogProductId(p) || "Product";
  const hsn = p.hsn_code ? ` (${p.hsn_code})` : "";
  return `${name}${hsn}`;
}

export function parseOptionalKitQuantity(raw: string): number | null | undefined {
  const trimmed = raw.trim();
  if (trimmed === "") return null;
  const n = Number(trimmed);
  if (!Number.isFinite(n) || n < 0) return undefined;
  return n;
}

export function validateKitLineNumbers(
  percentageRaw: string,
  quantityRaw: string,
): { percentage: number; quantity: number | null } | { error: string } {
  const pct = Number(percentageRaw);
  if (percentageRaw.trim() === "" || !Number.isFinite(pct) || pct < 0 || pct > 1000) {
    return { error: "Percentage must be between 0 and 1000" };
  }
  const qty = parseOptionalKitQuantity(quantityRaw);
  if (qty === undefined) {
    return { error: "Quantity must be a non-negative number when provided" };
  }
  return { percentage: pct, quantity: qty };
}

function componentDisplay(ref: ProductKitComponent["individual"]): {
  individualId: string;
  product_name: string;
  hsn_code: string;
  generic_name: string;
  base_price?: number;
} {
  if (!ref) {
    return { individualId: "", product_name: "—", hsn_code: "", generic_name: "" };
  }
  if (typeof ref === "string") {
    return { individualId: ref, product_name: ref, hsn_code: "", generic_name: "" };
  }
  return {
    individualId: String(ref._id || ""),
    product_name: ref.product_name || ref._id || "—",
    hsn_code: ref.hsn_code || "",
    generic_name: ref.generic_name || "",
    base_price: typeof ref.base_price === "number" ? ref.base_price : undefined,
  };
}

export function compositionToDraftItems(
  record: ProductKitItemRecord | null | undefined,
): DraftKitBucketItem[] {
  if (!record || !Array.isArray(record.items)) return [];
  const head = compositionToHeadKit(record);
  const out: DraftKitBucketItem[] = [];
  for (const line of record.items) {
    const info = componentDisplay(line.individual);
    if (!info.individualId) continue;
    const pctStr = String(line.percentage ?? 0);
    out.push({
      individualId: info.individualId,
      product_name: info.product_name,
      hsn_code: info.hsn_code,
      generic_name: info.generic_name,
      base_price: info.base_price,
      percentage: pctStr,
      quantity:
        line.quantity === null || line.quantity === undefined
          ? computeQtyFromPercentage(pctStr, head)
          : String(line.quantity),
      remarks: line.remarks ? String(line.remarks) : "",
    });
  }
  return out;
}

export function draftItemsToWritePayload(
  items: DraftKitBucketItem[],
): ProductKitComponentWrite[] {
  return items.map((item, idx) => {
    const qty = parseOptionalKitQuantity(item.quantity);
    return {
      individual: item.individualId,
      percentage: Number(item.percentage),
      quantity: qty === undefined ? null : qty,
      sort_order: idx,
      is_active: true,
      remarks: item.remarks.trim(),
    };
  });
}

/** Canonical comparison key for detecting changes in draft bucket items. */
export function draftItemsKey(items: DraftKitBucketItem[]): string {
  return JSON.stringify(
    items.map((i) => ({
      individualId: i.individualId,
      percentage: Number(i.percentage),
      quantity: parseOptionalKitQuantity(i.quantity) ?? null,
      remarks: i.remarks.trim(),
    })),
  );
}

export function validateDraftKitItems(
  items: DraftKitBucketItem[],
  { requireAtLeastOne = true }: { requireAtLeastOne?: boolean } = {},
): string | null {
  if (requireAtLeastOne && items.length === 0) {
    return "Add at least one bucket item for a kit product";
  }
  const seen = new Set<string>();
  for (const item of items) {
    if (!item.individualId) {
      return "Each bucket item must reference a valid individual product";
    }
    if (seen.has(item.individualId)) {
      return `Duplicate product "${item.product_name}" is not allowed in the same kit`;
    }
    seen.add(item.individualId);
    const check = validateKitLineNumbers(item.percentage, item.quantity);
    if ("error" in check) {
      return `${item.product_name || "Bucket item"}: ${check.error}`;
    }
  }
  return null;
}

export type KitIndividualProductPickerProps = {
  excludedIds: Set<string>;
  selectedProduct: CatalogIndividualProduct | null;
  onSelect: (p: CatalogIndividualProduct | null) => void;
  disabled?: boolean;
  skipQuery?: boolean;
};

export function KitIndividualProductPicker({
  excludedIds,
  selectedProduct,
  onSelect,
  disabled = false,
  skipQuery = false,
}: KitIndividualProductPickerProps) {
  const [productSearch, setProductSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const pickerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(productSearch.trim());
    }, 300);
    return () => clearTimeout(t);
  }, [productSearch]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (!pickerRef.current?.contains(e.target as Node)) {
        setPickerOpen(false);
      }
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const catalogQuery = useMemo(
    () => ({
      product_type: "individual",
      status: "active",
      paginate: "true",
      page: "1",
      limit: "100",
      ...(debouncedSearch ? { search: debouncedSearch } : {}),
    }),
    [debouncedSearch],
  );

  const {
    data: catalogRaw,
    isFetching: isCatalogFetching,
    isError: isCatalogError,
  } = useListProductsQuery(catalogQuery, { skip: skipQuery });

  const individualOptions = useMemo(() => {
    const list = pickProductList(catalogRaw);
    return list.filter((p) => {
      const id = catalogProductId(p);
      if (!id || p.is_active === false) return false;
      if (String(p.product_type || "individual").toLowerCase() === "kit") {
        return false;
      }
      if (excludedIds.has(id)) return false;
      return true;
    });
  }, [catalogRaw, excludedIds]);

  const selectedId = catalogProductId(selectedProduct);
  const showResults = pickerOpen && !selectedProduct;
  const inputValue = selectedProduct
    ? formatIndividualProductOption(selectedProduct)
    : productSearch;

  return (
    <div className="space-y-1" ref={pickerRef}>
      <label className={labelClass}>Search individual product</label>
      <div className="relative">
        <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
          <Search className="h-4 w-4 text-slate-400" />
        </div>
        <input
          type="text"
          className={`${inputClass} pl-9 pr-9`}
          placeholder="Search by name, generic, HSN code…"
          value={inputValue}
          onChange={(e) => {
            setProductSearch(e.target.value);
            if (selectedProduct) onSelect(null);
            setPickerOpen(true);
          }}
          onFocus={() => setPickerOpen(true)}
          disabled={disabled}
          autoComplete="off"
        />
        {(inputValue || selectedProduct) && (
          <button
            type="button"
            className="absolute inset-y-0 right-0 flex items-center pr-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            onClick={() => {
              onSelect(null);
              setProductSearch("");
              setPickerOpen(false);
            }}
            aria-label="Clear product"
            disabled={disabled}
          >
            <X className="h-4 w-4" />
          </button>
        )}

        {showResults && (
          <div className="absolute left-0 right-0 z-50 mt-1 max-h-56 overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-xl dark:border-white/15 dark:bg-slate-950">
            {isCatalogError ? (
              <div className="px-3 py-2.5 text-xs text-rose-600 dark:text-rose-400">
                Failed to load products. Try again.
              </div>
            ) : isCatalogFetching ? (
              <div className="px-3 py-2.5 text-xs text-slate-500">
                Searching individual products…
              </div>
            ) : individualOptions.length === 0 ? (
              <div className="px-3 py-2.5 text-xs text-slate-500">
                {debouncedSearch
                  ? `No individual products match “${debouncedSearch}”`
                  : "No available individual products"}
              </div>
            ) : (
              individualOptions.map((p) => {
                const id = catalogProductId(p);
                const isSelected = id === selectedId;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      onSelect(p);
                      setProductSearch("");
                      setPickerOpen(false);
                    }}
                    className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition hover:bg-violet-50 dark:hover:bg-violet-500/10 border-b border-slate-100 last:border-0 dark:border-white/5 ${
                      isSelected ? "bg-violet-50 dark:bg-violet-500/10" : ""
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {p.product_name || id}
                      </div>
                      <div className="mt-0.5 flex flex-wrap gap-x-2 text-2xs text-slate-500 dark:text-slate-400">
                        {p.hsn_code ? (
                          <span className="font-mono uppercase">
                            HSN: {p.hsn_code}
                          </span>
                        ) : null}
                        {p.generic_name ? (
                          <span className="truncate">{p.generic_name}</span>
                        ) : null}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {Number.isFinite(Number(p.base_price)) ? (
                        <span className="font-mono text-slate-500">
                          ₹{Number(p.base_price).toFixed(2)}
                        </span>
                      ) : null}
                      {isSelected ? (
                        <Check className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" />
                      ) : null}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        )}
      </div>
      {selectedProduct ? (
        <p className="text-2xs text-violet-700 dark:text-violet-300">
          Selected:{" "}
          <span className="font-semibold">
            {formatIndividualProductOption(selectedProduct)}
          </span>
        </p>
      ) : (
        <p className="text-2xs text-slate-500 dark:text-slate-400">
          Type to search active individual products (already added items are hidden).
        </p>
      )}
    </div>
  );
}

export type HeadKitTopBarProps = {
  headKitName?: string;
  headKit: HeadKitConfig;
  onChange: (next: HeadKitConfig) => void;
  disabled?: boolean;
  showSaveButton?: boolean;
  saveDisabled?: boolean;
  saving?: boolean;
  onSave?: () => void;
};

/**
 * Editable Head Kit baseline bar displayed at the top of bucket items so
 * users can compare and auto-adjust bucket item Qty and Percentage.
 */
export function HeadKitTopBar({
  headKitName,
  headKit,
  onChange,
  disabled = false,
  showSaveButton = false,
  saveDisabled = false,
  saving = false,
  onSave,
}: HeadKitTopBarProps) {
  return (
    <div className="rounded-xl border border-violet-200/90 bg-gradient-to-r from-violet-50/90 via-white to-indigo-50/60 p-3.5 shadow-xs dark:border-violet-500/30 dark:from-violet-950/30 dark:via-slate-900 dark:to-indigo-950/20">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
        <div className="md:col-span-6 space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-md bg-violet-600 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white dark:bg-violet-500">
              Head Kit
            </span>
            <span className="text-sm font-bold text-slate-900 dark:text-slate-50 truncate">
              {headKitName?.trim() || "Kit Product"}
            </span>
          </div>
          <p className="text-2xs text-slate-500 dark:text-slate-400">
            Baseline for bucket items: editing Qty or Percentage auto-adjusts the paired value against Head Kit.
          </p>
        </div>

        <div className="md:col-span-3 space-y-1">
          <label className={labelClass}>Head Qty</label>
          <input
            type="number"
            min={0.0001}
            step="any"
            className={`${inputClass} py-1.5 text-xs font-semibold tabular-nums`}
            value={headKit.quantity}
            onChange={(e) =>
              onChange({ ...headKit, quantity: e.target.value })
            }
            disabled={disabled}
          />
        </div>

        <div className={showSaveButton ? "md:col-span-2 space-y-1" : "md:col-span-3 space-y-1"}>
          <label className={labelClass}>Head %</label>
          <input
            type="number"
            min={0.0001}
            max={1000}
            step="any"
            className={`${inputClass} py-1.5 text-xs font-semibold tabular-nums`}
            value={headKit.percentage}
            onChange={(e) =>
              onChange({ ...headKit, percentage: e.target.value })
            }
            disabled={disabled}
          />
        </div>

        {showSaveButton && onSave && (
          <div className="md:col-span-1 md:pt-5">
            <button
              type="button"
              onClick={onSave}
              disabled={disabled || saveDisabled || saving}
              className="w-full rounded-lg bg-violet-600 px-2.5 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-violet-700 disabled:opacity-50 dark:bg-violet-500 dark:hover:bg-violet-400"
            >
              {saving ? "…" : "Save"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export type KitBucketItemsEditorProps = {
  headKitName?: string;
  headKit: HeadKitConfig;
  onHeadKitChange: (next: HeadKitConfig) => void;
  items: DraftKitBucketItem[];
  onChange: (next: DraftKitBucketItem[]) => void;
  disabled?: boolean;
  loading?: boolean;
};

/**
 * Draft-based kit bucket items editor for Add/Edit Product forms.
 * Changes stay in local form state until the parent product form is saved.
 */
export function KitBucketItemsEditor({
  headKitName,
  headKit,
  onHeadKitChange,
  items,
  onChange,
  disabled = false,
  loading = false,
}: KitBucketItemsEditorProps) {
  const [selectedProduct, setSelectedProduct] =
    useState<CatalogIndividualProduct | null>(null);
  const [percentage, setPercentage] = useState(() => headKit.percentage || "100");
  const [quantity, setQuantity] = useState(() => headKit.quantity || "1");
  const [remarks, setRemarks] = useState("");

  const excludedIds = useMemo(
    () => new Set(items.map((i) => i.individualId).filter(Boolean)),
    [items],
  );

  const activeSelectedProduct = useMemo(() => {
    const id = catalogProductId(selectedProduct);
    return id && excludedIds.has(id) ? null : selectedProduct;
  }, [excludedIds, selectedProduct]);

  const totalPercentage = useMemo(
    () => items.reduce((sum, item) => sum + (Number(item.percentage) || 0), 0),
    [items],
  );

  const selectedId = catalogProductId(activeSelectedProduct);

  const handleHeadKitChange = (nextHead: HeadKitConfig) => {
    onHeadKitChange(nextHead);
    const hq = Number(nextHead.quantity);
    const hp = Number(nextHead.percentage);
    if (Number.isFinite(hq) && hq > 0 && Number.isFinite(hp) && hp > 0) {
      if (percentage.trim() !== "" && Number.isFinite(Number(percentage))) {
        setQuantity(computeQtyFromPercentage(percentage, nextHead));
      }
      if (items.length > 0) {
        onChange(
          items.map((item) => {
            if (item.percentage.trim() === "" || !Number.isFinite(Number(item.percentage))) {
              return item;
            }
            return {
              ...item,
              quantity: computeQtyFromPercentage(item.percentage, nextHead),
            };
          }),
        );
      }
    }
  };

  const handleAddPercentageChange = (raw: string) => {
    setPercentage(raw);
    if (raw.trim() === "") {
      setQuantity("");
      return;
    }
    const n = Number(raw);
    if (Number.isFinite(n) && n >= 0) {
      setQuantity(computeQtyFromPercentage(raw, headKit));
    }
  };

  const handleAddQuantityChange = (raw: string) => {
    setQuantity(raw);
    if (raw.trim() === "") {
      setPercentage("");
      return;
    }
    const n = Number(raw);
    if (Number.isFinite(n) && n >= 0) {
      setPercentage(computePercentageFromQty(raw, headKit));
    }
  };

  const handleAdd = () => {
    if (!selectedId || !activeSelectedProduct) {
      toast.error("Search and select an individual product");
      return;
    }
    if (excludedIds.has(selectedId)) {
      toast.error("This individual product is already added to the kit");
      return;
    }
    const headErr = validateHeadKitConfig(headKit);
    if (headErr) {
      toast.error(headErr);
      return;
    }
    const check = validateKitLineNumbers(percentage, quantity);
    if ("error" in check) {
      toast.error(check.error);
      return;
    }

    onChange([
      ...items,
      {
        individualId: selectedId,
        product_name: activeSelectedProduct.product_name || selectedId,
        hsn_code: activeSelectedProduct.hsn_code || "",
        generic_name: activeSelectedProduct.generic_name || "",
        base_price:
          typeof activeSelectedProduct.base_price === "number"
            ? activeSelectedProduct.base_price
            : undefined,
        percentage: String(check.percentage),
        quantity: check.quantity === null ? "" : String(check.quantity),
        remarks: remarks.trim(),
      },
    ]);

    setSelectedProduct(null);
    setPercentage(headKit.percentage || "100");
    setQuantity(headKit.quantity || "1");
    setRemarks("");
  };

  const handleUpdateLine = (
    individualId: string,
    patch: Partial<Pick<DraftKitBucketItem, "percentage" | "quantity" | "remarks">>,
  ) => {
    onChange(
      items.map((item) => {
        if (item.individualId !== individualId) return item;
        const next: DraftKitBucketItem = { ...item, ...patch };
        if (patch.percentage !== undefined && patch.quantity === undefined) {
          if (patch.percentage.trim() === "") {
            next.quantity = "";
          } else if (Number.isFinite(Number(patch.percentage)) && Number(patch.percentage) >= 0) {
            next.quantity = computeQtyFromPercentage(patch.percentage, headKit);
          }
        } else if (patch.quantity !== undefined && patch.percentage === undefined) {
          if (patch.quantity.trim() === "") {
            next.percentage = "";
          } else if (Number.isFinite(Number(patch.quantity)) && Number(patch.quantity) >= 0) {
            next.percentage = computePercentageFromQty(patch.quantity, headKit);
          }
        }
        return next;
      }),
    );
  };

  const handleRemoveLine = (individualId: string) => {
    onChange(items.filter((item) => item.individualId !== individualId));
  };

  const addPctExceeded = Number(percentage) > 1000;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3 dark:border-white/5">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-50">
            <Link2 className="h-4 w-4 text-violet-500" />
            Kit Bucket Items *
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Set Head Kit Qty &amp; Percentage below, then compare and add bucket items. Percentage range: 0–1000.
          </p>
        </div>
        <span className="rounded-lg bg-slate-50 px-2.5 py-1 text-xs font-semibold tabular-nums text-slate-600 ring-1 ring-inset ring-slate-200/80 dark:bg-white/5 dark:text-slate-300 dark:ring-white/10">
          Buckets: {formatKitNumber(totalPercentage)}% vs Head{" "}
          {headKit.percentage || "—"}% ({items.length}{" "}
          {items.length === 1 ? "item" : "items"})
        </span>
      </div>

      {/* Head Kit comparison baseline */}
      <HeadKitTopBar
        headKitName={headKitName}
        headKit={headKit}
        onChange={handleHeadKitChange}
        disabled={disabled}
      />

      {/* Add individual product */}
      <div className="rounded-xl border border-dashed border-violet-200/80 bg-violet-50/40 p-3.5 dark:border-violet-500/20 dark:bg-violet-500/5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-2xs font-semibold uppercase tracking-wide text-violet-700 dark:text-violet-300">
            Add bucket item
          </span>
          <span
            className={`text-2xs tabular-nums ${
              addPctExceeded
                ? "font-semibold text-rose-600 dark:text-rose-400"
                : "text-slate-500 dark:text-slate-400"
            }`}
          >
            {addPctExceeded
              ? "Exceeds max 1000% — reduce Qty or adjust Head Kit"
              : `Compare vs Head (${headKit.quantity || "—"} qty @ ${headKit.percentage || "—"}%): ${quantity || "0"} qty = ${percentage || "0"}%`}
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
          <div className="md:col-span-5">
            <KitIndividualProductPicker
              excludedIds={excludedIds}
              selectedProduct={activeSelectedProduct}
              onSelect={setSelectedProduct}
              disabled={disabled}
            />
          </div>
          <div className="md:col-span-2 space-y-1">
            <label className={labelClass}>Percentage</label>
            <input
              type="number"
              min={0}
              max={1000}
              step="any"
              className={inputClass}
              value={percentage}
              onChange={(e) => handleAddPercentageChange(e.target.value)}
              disabled={disabled}
            />
          </div>
          <div className="md:col-span-2 space-y-1">
            <label className={labelClass}>Qty</label>
            <input
              type="number"
              min={0}
              step="any"
              className={inputClass}
              placeholder="0"
              value={quantity}
              onChange={(e) => handleAddQuantityChange(e.target.value)}
              disabled={disabled}
            />
          </div>
          <div className="md:col-span-2 space-y-1">
            <label className={labelClass}>Remarks</label>
            <input
              type="text"
              className={inputClass}
              placeholder="Optional"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              disabled={disabled}
            />
          </div>
          <div className="md:col-span-1 md:pt-5">
            <button
              type="button"
              onClick={handleAdd}
              disabled={disabled || !selectedId}
              className="w-full inline-flex items-center justify-center gap-1 rounded-lg bg-violet-600 px-2.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-violet-700 disabled:opacity-50 dark:bg-violet-500 dark:hover:bg-violet-400"
              title="Add bucket item"
            >
              <Plus className="h-4 w-4" />
              <span className="md:hidden">Add</span>
            </button>
          </div>
        </div>
      </div>

      {/* Bucket list */}
      {loading ? (
        <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
          Loading existing bucket items…
        </p>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-slate-100 bg-slate-50/60 px-4 py-8 text-center dark:border-white/5 dark:bg-slate-950/30">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg bg-violet-50 text-violet-500 dark:bg-violet-500/10">
            <Package className="h-5 w-5" />
          </div>
          <h4 className="mt-2.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
            No bucket items added yet
          </h4>
          <p className="mt-1 text-2xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
            Search for an individual product above and click Add. Bucket items will be saved with this kit.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200/80 dark:border-white/10">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/80 dark:border-white/5 dark:bg-slate-950/40">
                <th className="px-3 py-2.5 font-semibold uppercase tracking-wider text-slate-500">
                  Individual product
                </th>
                <th className="w-28 px-3 py-2.5 font-semibold uppercase tracking-wider text-slate-500">
                  Percentage
                </th>
                <th className="w-24 px-3 py-2.5 font-semibold uppercase tracking-wider text-slate-500">
                  Qty
                </th>
                <th className="px-3 py-2.5 font-semibold uppercase tracking-wider text-slate-500">
                  Remarks
                </th>
                <th className="w-12 px-3 py-2.5 text-right font-semibold uppercase tracking-wider text-slate-500">
                  
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-white/5">
              {items.map((item) => (
                <tr
                  key={item.individualId}
                  className="hover:bg-slate-50/50 dark:hover:bg-white/5"
                >
                  <td className="px-3 py-2.5 align-middle">
                    <div className="font-semibold text-slate-900 dark:text-slate-50">
                      {item.product_name}
                    </div>
                    {item.hsn_code ? (
                      <div className="mt-0.5 font-mono text-2xs uppercase text-slate-500">
                        HSN: {item.hsn_code}
                      </div>
                    ) : null}
                  </td>
                  <td className="px-3 py-2.5 align-middle">
                    <input
                      type="number"
                      min={0}
                      max={1000}
                      step="any"
                      className={`${inputClass} py-1.5 text-xs`}
                      value={item.percentage}
                      onChange={(e) =>
                        handleUpdateLine(item.individualId, {
                          percentage: e.target.value,
                        })
                      }
                      disabled={disabled}
                    />
                  </td>
                  <td className="px-3 py-2.5 align-middle">
                    <input
                      type="number"
                      min={0}
                      step="any"
                      className={`${inputClass} py-1.5 text-xs`}
                      placeholder="—"
                      value={item.quantity}
                      onChange={(e) =>
                        handleUpdateLine(item.individualId, {
                          quantity: e.target.value,
                        })
                      }
                      disabled={disabled}
                    />
                  </td>
                  <td className="px-3 py-2.5 align-middle">
                    <input
                      type="text"
                      className={`${inputClass} py-1.5 text-xs`}
                      placeholder="Optional"
                      value={item.remarks}
                      onChange={(e) =>
                        handleUpdateLine(item.individualId, {
                          remarks: e.target.value,
                        })
                      }
                      disabled={disabled}
                    />
                  </td>
                  <td className="px-3 py-2.5 align-middle text-right">
                    <button
                      type="button"
                      onClick={() => handleRemoveLine(item.individualId)}
                      disabled={disabled}
                      className="inline-flex items-center justify-center rounded border border-slate-200 p-1.5 text-rose-600 hover:border-rose-300 hover:bg-rose-50 disabled:opacity-50 dark:border-white/10 dark:text-rose-400 dark:hover:bg-rose-950/30"
                      title="Remove bucket item"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
