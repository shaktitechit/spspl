"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Link2,
  Package,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";

import { ConfirmRemoveKitItemModal } from "../modals/ConfirmRemoveKitItemModal";
import { pickKitList } from "@/components/portal/shared/lib/kitBucketExpand";
import {
  DEFAULT_HEAD_KIT,
  HeadKitTopBar,
  KitIndividualProductPicker,
  catalogProductId,
  compositionToHeadKit,
  computePercentageFromQty,
  computeQtyFromPercentage,
  formatKitNumber,
  headKitKey,
  parseOptionalKitQuantity,
  validateHeadKitConfig,
  validateKitLineNumbers,
  type CatalogIndividualProduct,
  type HeadKitConfig,
} from "./KitBucketItemsEditor";
import {
  mutationRejectedMessage,
  mutationSuccessCopy,
} from "@/lib/mutationMessages";
import { toast } from "@/lib/toast";
import {
  useAddProductKitItemLineMutation,
  useCreateProductKitItemMutation,
  useDeleteProductKitItemLineMutation,
  useListProductKitItemsQuery,
  usePatchProductKitItemLineMutation,
  usePatchProductKitItemMutation,
  type ProductKitComponent,
} from "@/store/api";

const inputClass =
  "w-full rounded-lg border border-slate-200/95 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-500/25 dark:border-white/15 dark:bg-slate-950 dark:text-slate-50";
const labelClass = "text-xs font-medium text-slate-700 dark:text-slate-300";

function productLabel(ref: ProductKitComponent["individual"]): {
  name: string;
  hsn_code: string;
} {
  if (!ref) return { name: "—", hsn_code: "" };
  if (typeof ref === "string") return { name: ref, hsn_code: "" };
  return {
    name: ref.product_name || ref._id || "—",
    hsn_code: ref.hsn_code || "",
  };
}

export type ProductKitItemsMappingProps = {
  kitId: string;
  headKitName?: string;
};

export function ProductKitItemsMapping({
  kitId,
  headKitName,
}: ProductKitItemsMappingProps) {
  const {
    data: kitListRaw,
    isLoading,
    isFetching,
    refetch,
  } = useListProductKitItemsQuery({ kit: kitId }, { skip: !kitId });

  const composition = useMemo(() => {
    const rows = pickKitList(kitListRaw);
    return rows[0] ?? null;
  }, [kitListRaw]);

  const mappedIds = useMemo(() => {
    const items = composition?.items ?? [];
    return items
      .map((line) =>
        catalogProductId(line.individual as CatalogIndividualProduct | string),
      )
      .filter(Boolean);
  }, [composition]);

  const mappedIdSet = useMemo(() => new Set(mappedIds), [mappedIds]);

  const [selectedProduct, setSelectedProduct] =
    useState<CatalogIndividualProduct | null>(null);

  const activeSelectedProduct = useMemo(() => {
    if (!selectedProduct) return null;
    return mappedIdSet.has(catalogProductId(selectedProduct))
      ? null
      : selectedProduct;
  }, [mappedIdSet, selectedProduct]);

  const [createKit, { isLoading: isCreating }] =
    useCreateProductKitItemMutation();
  const [patchKit, { isLoading: isPatchingKit }] =
    usePatchProductKitItemMutation();
  const [addLine, { isLoading: isAdding }] = useAddProductKitItemLineMutation();
  const [patchLine, { isLoading: isPatching }] =
    usePatchProductKitItemLineMutation();
  const [deleteLine, { isLoading: isDeleting }] =
    useDeleteProductKitItemLineMutation();

  const [headKit, setHeadKit] = useState<HeadKitConfig>(DEFAULT_HEAD_KIT);
  const [percentage, setPercentage] = useState("100");
  const [quantity, setQuantity] = useState("1");
  const [remarks, setRemarks] = useState("");
  const [lineDrafts, setLineDrafts] = useState<
    Record<string, { percentage: string; quantity: string }>
  >({});
  const [mappedSearch, setMappedSearch] = useState("");
  const [removeTarget, setRemoveTarget] = useState<{
    itemId: string;
    label: string;
  } | null>(null);

  useEffect(() => {
    const nextHead = compositionToHeadKit(composition);
    setHeadKit(nextHead);
    const next: Record<string, { percentage: string; quantity: string }> = {};
    for (const line of composition?.items ?? []) {
      if (line._id) {
        const pctStr = String(line.percentage ?? 0);
        next[line._id] = {
          percentage: pctStr,
          quantity:
            line.quantity === null || line.quantity === undefined
              ? computeQtyFromPercentage(pctStr, nextHead)
              : String(line.quantity),
        };
      }
    }
    setLineDrafts(next);
  }, [composition]);

  const totalPercentage = useMemo(() => {
    return (composition?.items ?? []).reduce(
      (sum, line) => sum + (Number(line.percentage) || 0),
      0,
    );
  }, [composition]);

  const busy = isCreating || isPatchingKit || isAdding || isPatching || isDeleting;
  const selectedIndividualId = catalogProductId(activeSelectedProduct);

  const resolvedHeadKitName = useMemo(() => {
    if (headKitName?.trim()) return headKitName.trim();
    const k = composition?.kit;
    if (k && typeof k === "object" && "product_name" in k && k.product_name) {
      return String(k.product_name);
    }
    return "Kit Product";
  }, [headKitName, composition]);

  const headDirty = useMemo(() => {
    if (!composition?._id) return false;
    return headKitKey(headKit) !== headKitKey(compositionToHeadKit(composition));
  }, [composition, headKit]);

  const handleHeadKitChange = (nextHead: HeadKitConfig) => {
    setHeadKit(nextHead);
    const hq = Number(nextHead.quantity);
    const hp = Number(nextHead.percentage);
    if (Number.isFinite(hq) && hq > 0 && Number.isFinite(hp) && hp > 0) {
      if (percentage.trim() !== "" && Number.isFinite(Number(percentage))) {
        setQuantity(computeQtyFromPercentage(percentage, nextHead));
      }
      setLineDrafts((prev) => {
        const next = { ...prev };
        for (const [id, d] of Object.entries(next)) {
          if (d.percentage.trim() !== "" && Number.isFinite(Number(d.percentage))) {
            next[id] = {
              ...d,
              quantity: computeQtyFromPercentage(d.percentage, nextHead),
            };
          }
        }
        return next;
      });
    }
  };

  const handleSaveHeadKit = async () => {
    if (!composition?._id) return;
    const headErr = validateHeadKitConfig(headKit);
    if (headErr) {
      toast.error(headErr);
      return;
    }
    try {
      await patchKit({
        id: composition._id,
        patch: {
          head_quantity: Number(headKit.quantity),
          head_percentage: Number(headKit.percentage),
          items: (composition.items ?? []).map((line, idx) => {
            const lineId = line._id ?? "";
            const draft = lineDrafts[lineId];
            const pct = Number(draft?.percentage ?? line.percentage ?? 0);
            const qty = draft
              ? parseOptionalKitQuantity(draft.quantity) ?? null
              : line.quantity ?? null;
            return {
              individual: catalogProductId(
                line.individual as CatalogIndividualProduct | string,
              ),
              percentage: pct,
              quantity: qty,
              sort_order: idx,
              is_active: line.is_active !== false,
              remarks: line.remarks ?? "",
            };
          }),
        },
      }).unwrap();
      toast.success("Head kit settings saved");
    } catch (err) {
      toast.error(mutationRejectedMessage(err));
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

  const handleAdd = async () => {
    if (!selectedIndividualId) {
      toast.error("Search and select an individual product");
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

    const lineBody = {
      individual: selectedIndividualId,
      percentage: check.percentage,
      quantity: check.quantity,
      remarks: remarks.trim() || undefined,
    };

    try {
      if (!composition?._id) {
        await createKit({
          kit: kitId,
          head_quantity: Number(headKit.quantity),
          head_percentage: Number(headKit.percentage),
          items: [lineBody],
        }).unwrap();
        toast.success(mutationSuccessCopy("createProductKitItem"));
      } else {
        await addLine({
          id: composition._id,
          body: lineBody,
        }).unwrap();
        toast.success("Item mapped to kit");
      }
      setPercentage(headKit.percentage || "100");
      setQuantity(headKit.quantity || "1");
      setRemarks("");
      setSelectedProduct(null);
    } catch (err) {
      toast.error(mutationRejectedMessage(err));
    }
  };

  const handleSaveLine = async (itemId: string) => {
    if (!composition?._id) return;
    const draft = lineDrafts[itemId];
    if (!draft) return;

    const check = validateKitLineNumbers(draft.percentage, draft.quantity);
    if ("error" in check) {
      toast.error(check.error);
      return;
    }
    const { percentage: pct, quantity: qty } = check;

    const current = composition.items.find((i) => i._id === itemId);
    const currentQty =
      current?.quantity === null || current?.quantity === undefined
        ? null
        : Number(current.quantity);
    if (
      current &&
      Number(current.percentage) === pct &&
      currentQty === qty
    ) {
      return;
    }

    try {
      await patchLine({
        id: composition._id,
        itemId,
        patch: { percentage: pct, quantity: qty },
      }).unwrap();
      toast.success(mutationSuccessCopy("patchProductKitItemLine"));
    } catch (err) {
      toast.error(mutationRejectedMessage(err));
    }
  };

  const handleRemove = async () => {
    if (!composition?._id || !removeTarget) return;
    try {
      await deleteLine({
        id: composition._id,
        itemId: removeTarget.itemId,
      }).unwrap();
      toast.success("Item removed from kit");
      setRemoveTarget(null);
    } catch (err) {
      toast.error(mutationRejectedMessage(err));
    }
  };

  const lines = composition?.items ?? [];
  const mappedQuery = mappedSearch.trim().toLowerCase();
  const filteredLines = useMemo(() => {
    if (!mappedQuery) return lines;
    return lines.filter((line) => {
      const { name, hsn_code } = productLabel(line.individual);
      const remarksText = line.remarks || "";
      return (
        name.toLowerCase().includes(mappedQuery) ||
        hsn_code.toLowerCase().includes(mappedQuery) ||
        remarksText.toLowerCase().includes(mappedQuery)
      );
    });
  }, [lines, mappedQuery]);

  return (
    <div className="rounded-xl border border-slate-200/90 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-900 space-y-6">
      <ConfirmRemoveKitItemModal
        itemId={removeTarget?.itemId ?? null}
        itemLabel={removeTarget?.label ?? ""}
        isRemoving={isDeleting}
        onClose={() => {
          if (!isDeleting) setRemoveTarget(null);
        }}
        onConfirm={handleRemove}
      />

      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 dark:border-white/5 pb-3">
        <div>
          <h3 className="text-md font-bold text-slate-900 dark:text-slate-50 flex items-center gap-2">
            <Link2 className="h-5 w-5 text-violet-500" /> Items Mapping
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Search and map individual catalog products into this kit. Percentage range: 0–1000.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold tabular-nums text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-white/5 px-2.5 py-1 rounded-lg ring-1 ring-inset ring-slate-200/80 dark:ring-white/10">
            Buckets: {formatKitNumber(totalPercentage)}% vs Head{" "}
            {headKit.percentage || "—"}%
          </span>
          <button
            type="button"
            onClick={() => refetch()}
            disabled={isFetching}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:opacity-50 dark:border-white/10 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-white/5"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`}
            />
            Refresh
          </button>
        </div>
      </div>

      {/* Head Kit comparison baseline */}
      <HeadKitTopBar
        headKitName={resolvedHeadKitName}
        headKit={headKit}
        onChange={handleHeadKitChange}
        disabled={busy}
        showSaveButton={Boolean(composition?._id)}
        saveDisabled={!headDirty}
        saving={isPatchingKit}
        onSave={() => void handleSaveHeadKit()}
      />

      {/* Add mapping */}
      <div className="rounded-xl border border-dashed border-violet-200/80 bg-violet-50/40 p-4 dark:border-violet-500/20 dark:bg-violet-500/5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-violet-700 dark:text-violet-300">
            Add individual item
          </span>
          <span className="text-2xs tabular-nums text-slate-500 dark:text-slate-400">
            Compare vs Head ({headKit.quantity || "—"} qty @{" "}
            {headKit.percentage || "—"}%): {quantity || "0"} qty ={" "}
            {percentage || "0"}%
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
          <div className="md:col-span-4">
            <KitIndividualProductPicker
              excludedIds={mappedIdSet}
              selectedProduct={activeSelectedProduct}
              onSelect={setSelectedProduct}
              disabled={busy}
              skipQuery={!kitId}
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
              disabled={busy}
            />
          </div>
          <div className="md:col-span-2 space-y-1">
            <label className={labelClass}>Quantity</label>
            <input
              type="number"
              min={0}
              step="any"
              className={inputClass}
              placeholder="0"
              value={quantity}
              onChange={(e) => handleAddQuantityChange(e.target.value)}
              disabled={busy}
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
              disabled={busy}
            />
          </div>
          <div className="md:col-span-2">
            <button
              type="button"
              onClick={() => void handleAdd()}
              disabled={busy || !selectedIndividualId}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-violet-600 px-3 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-violet-700 disabled:opacity-50 dark:bg-violet-500 dark:hover:bg-violet-400"
            >
              <Plus className="h-4 w-4" />
              {busy ? "Saving…" : "Add"}
            </button>
          </div>
        </div>
      </div>

      {/* Mapped table */}
      {isLoading ? (
        <p className="text-sm text-slate-500 dark:text-slate-400 py-8 text-center">
          Loading kit items…
        </p>
      ) : lines.length === 0 ? (
        <div className="text-center py-12 px-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-lg bg-violet-50 dark:bg-violet-500/10 text-violet-500">
            <Package className="h-6 w-6" />
          </div>
          <h4 className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
            No items mapped yet
          </h4>
          <p className="mt-1 text-xs text-slate-500 max-w-sm mx-auto">
            Search for an individual product above and assign a percentage to
            build this kit.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="relative max-w-sm">
            <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
              <Search className="h-3.5 w-3.5 text-slate-400" />
            </div>
            <input
              type="text"
              className={`${inputClass} pl-9 py-1.5 text-xs`}
              placeholder="Filter mapped items…"
              value={mappedSearch}
              onChange={(e) => setMappedSearch(e.target.value)}
            />
          </div>

          {filteredLines.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              No mapped items match “{mappedSearch}”
            </p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-100 dark:border-white/5">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/60 dark:border-white/5 dark:bg-slate-950/40">
                    <th className="px-4 py-3 font-semibold text-slate-500 uppercase tracking-wider">
                      Individual product
                    </th>
                    <th className="px-4 py-3 font-semibold text-slate-500 uppercase tracking-wider w-36">
                      Percentage
                    </th>
                    <th className="px-4 py-3 font-semibold text-slate-500 uppercase tracking-wider w-32">
                      Qty
                    </th>
                    <th className="px-4 py-3 font-semibold text-slate-500 uppercase tracking-wider">
                      Remarks
                    </th>
                    <th className="px-4 py-3 font-semibold text-slate-500 uppercase tracking-wider text-right w-36">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                  {filteredLines.map((line, lineIdx) => {
                    const lineId = line._id || "";
                    const { name, hsn_code } = productLabel(line.individual);
                    const draft = lineDrafts[lineId] ?? {
                      percentage: String(line.percentage ?? 0),
                      quantity:
                        line.quantity === null || line.quantity === undefined
                          ? ""
                          : String(line.quantity),
                    };
                    return (
                      <tr
                        key={lineId || `kit-line:${name}:${lineIdx}`}
                        className="hover:bg-slate-50/50 dark:hover:bg-white/5"
                      >
                        <td className="px-4 py-3 align-middle">
                          <div className="font-semibold text-slate-900 dark:text-slate-50">
                            {name}
                          </div>
                          {hsn_code ? (
                            <div className="mt-0.5 font-mono text-2xs text-slate-500 uppercase">
                              HSN: {hsn_code}
                            </div>
                          ) : null}
                        </td>
                        <td className="px-4 py-3 align-middle">
                          <input
                            type="number"
                            min={0}
                            max={1000}
                            step="any"
                            className={`${inputClass} max-w-[7rem]`}
                            value={draft.percentage}
                            onChange={(e) => {
                              const raw = e.target.value;
                              const nextQty =
                                raw.trim() === ""
                                  ? ""
                                  : Number.isFinite(Number(raw)) && Number(raw) >= 0
                                    ? computeQtyFromPercentage(raw, headKit)
                                    : draft.quantity;
                              setLineDrafts((prev) => ({
                                ...prev,
                                [lineId]: {
                                  percentage: raw,
                                  quantity: nextQty,
                                },
                              }));
                            }}
                            disabled={busy || !lineId}
                          />
                        </td>
                        <td className="px-4 py-3 align-middle">
                          <input
                            type="number"
                            min={0}
                            step="any"
                            className={`${inputClass} max-w-[6rem]`}
                            placeholder="0"
                            value={draft.quantity}
                            onChange={(e) => {
                              const raw = e.target.value;
                              const nextPct =
                                raw.trim() === ""
                                  ? ""
                                  : Number.isFinite(Number(raw)) && Number(raw) >= 0
                                    ? computePercentageFromQty(raw, headKit)
                                    : draft.percentage;
                              setLineDrafts((prev) => ({
                                ...prev,
                                [lineId]: {
                                  percentage: nextPct,
                                  quantity: raw,
                                },
                              }));
                            }}
                            disabled={busy || !lineId}
                          />
                        </td>
                        <td className="px-4 py-3 align-middle text-slate-600 dark:text-slate-400">
                          {line.remarks?.trim() || "—"}
                        </td>
                        <td className="px-4 py-3 align-middle text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleSaveLine(lineId)}
                              disabled={busy || !lineId}
                              className="rounded-lg border border-slate-200 px-2 py-1.5 text-2xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/5"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setRemoveTarget({
                                  itemId: lineId,
                                  label: hsn_code ? `${name} (${hsn_code})` : name,
                                })
                              }
                              disabled={busy || !lineId}
                              className="inline-flex items-center justify-center rounded border border-slate-200 p-1.5 text-rose-600 hover:border-rose-300 hover:bg-rose-50 disabled:opacity-50 dark:border-white/10 dark:text-rose-400 dark:hover:bg-rose-950/30"
                              title="Remove from kit"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
