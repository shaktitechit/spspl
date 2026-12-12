"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import {
  mutationRejectedMessage,
  mutationSuccessCopy,
} from "@/lib/mutationMessages";
import { toast } from "@/lib/toast";
import {
  useCreateProductMutation,
  useDeleteProductKitItemMutation,
  useGetProductQuery,
  useListProductKitItemsQuery,
  usePatchProductMutation,
  useGetProductMetaOptionsQuery,
  useUpsertProductKitItemByKitMutation,
  type ProductKitItemRecord,
} from "@/store/api";
import { productRefLabel } from "@/lib/productRefLabel";
import { LargeModalPortal } from "@/components/portal/shared/LargeModalPortal";
import { RichTextEditor } from "@/components/quotations/shared/RichTextEditor";
import {
  normalizeRichHtml,
  sanitizeRichHtml,
} from "@/components/quotations/shared/richText";
import { ArrowRight, Link2, Plus, X, Tags } from "lucide-react";
import {
  compositionToDraftItems,
  compositionToHeadKit,
  DEFAULT_HEAD_KIT,
  draftItemsKey,
  draftItemsToWritePayload,
  headKitKey,
  KitBucketItemsEditor,
  validateDraftKitItems,
  validateHeadKitConfig,
  type DraftKitBucketItem,
  type HeadKitConfig,
} from "../components/KitBucketItemsEditor";
import ProductGroupDetailModal from "./ProductGroupDetailModal";
import ProductCategoryDetailModal from "./ProductCategoryDetailModal";
import ProductBrandDetailModal from "./ProductBrandDetailModal";
import ProductManufacturerDetailModal from "./ProductManufacturerDetailModal";
import ProductUnitDetailModal from "./ProductUnitDetailModal";

export type ProductDetailModalProps = {
  productId: string | null;
  create?: boolean;
  open?: boolean;
  initialName?: string;
  initialTab?: "basic" | "commercial" | "kit_items";
  /** When creating, load this product's fields into the form (new record on save). */
  duplicateFromId?: string | null;
  onSuccess?: (product: Record<string, unknown>) => void;
  onClose: () => void;
  overlayClassName?: string;
};

const inputClass =
  "w-full rounded-lg border border-slate-200/95 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-500/25 dark:border-white/15 dark:bg-slate-950 dark:text-slate-50";
const labelClass = "text-xs font-medium text-slate-700 dark:text-slate-300";
const btnSecondaryClass =
  "rounded-lg border border-slate-200/95 px-3 py-2 text-sm font-medium text-slate-800 transition hover:bg-slate-50 disabled:opacity-50 dark:border-white/15 dark:text-slate-100 dark:hover:bg-white/5";

const PRODUCT_TYPE_OPTIONS = ["individual", "kit"] as const;

function pickKitList(raw: unknown): ProductKitItemRecord[] {
  if (Array.isArray(raw)) return raw as ProductKitItemRecord[];
  if (raw && typeof raw === "object") {
    const o = raw as Record<string, unknown>;
    if (Array.isArray(o.items)) return o.items as ProductKitItemRecord[];
    if (Array.isArray(o.data)) return o.data as ProductKitItemRecord[];
  }
  return [];
}

function stringField(v: unknown): string {
  return typeof v === "string" ? v : "";
}

function numField(v: unknown): string {
  const n = Number(v);
  return Number.isFinite(n) ? String(n) : "";
}

function valsEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (
    (a === null || a === undefined || a === "") &&
    (b === null || b === undefined || b === "")
  )
    return true;
  return false;
}

type ProductState = {
  product_name: string;
  product_type: "individual" | "kit";
  generic_name: string;
  hsn_code: string;
  product_group: string;
  product_categories: string[];
  brand: string;
  manufacturer: string;
  unit: string;
  base_price: string;
  minimum_sale_rate: string;
  mrp: string;
  gst_percent: string;
  warranty_months: string;
  unit_weight_kg: string;
  units_per_box: string;
  description: string;
  aliases: string; // Comma separated
  tags: string; // Comma separated
  is_active: boolean;
  is_featured: boolean;
};

const defaultProductState = (): ProductState => ({
  product_name: "",
  product_type: "individual",
  generic_name: "",
  hsn_code: "",
  product_group: "",
  product_categories: [],
  brand: "",
  manufacturer: "",
  unit: "Pcs",
  base_price: "",
  minimum_sale_rate: "",
  mrp: "",
  gst_percent: "18",
  warranty_months: "0",
  unit_weight_kg: "",
  units_per_box: "",
  description: "",
  aliases: "",
  tags: "",
  is_active: true,
  is_featured: false,
});

function productToFormState(
  p: Record<string, unknown>,
  opts?: { asCopy?: boolean },
): ProductState {
  const als = Array.isArray(p.aliases) ? (p.aliases as string[]).join(", ") : "";
  const tgs = Array.isArray(p.tags) ? (p.tags as string[]).join(", ") : "";
  const baseName = stringField(p.product_name);
  return {
    product_name: opts?.asCopy && baseName ? `${baseName} (Copy)` : baseName,
    product_type: PRODUCT_TYPE_OPTIONS.includes(
      p.product_type as (typeof PRODUCT_TYPE_OPTIONS)[number],
    )
      ? (p.product_type as ProductState["product_type"])
      : "individual",
    generic_name: stringField(p.generic_name),
    // HSN code can be shared across multiple products, so keep it on duplicate
    hsn_code: stringField(p.hsn_code),
    product_group: productRefLabel(p.product_group),
    product_categories: Array.isArray(p.product_categories)
      ? Array.from(
          new Set(
            p.product_categories
              .map((c) => productRefLabel(c))
              .filter(Boolean),
          ),
        )
      : [],
    brand: productRefLabel(p.brand),
    manufacturer: productRefLabel(p.manufacturer),
    unit: productRefLabel(p.unit) || "Pcs",
    base_price: numField(p.base_price),
    minimum_sale_rate: numField(p.minimum_sale_rate),
    mrp: numField(p.mrp),
    gst_percent: numField(p.gst_percent ?? 18),
    warranty_months: numField(p.warranty_months ?? 0),
    unit_weight_kg: numField(p.unit_weight_kg),
    units_per_box: numField(p.units_per_box),
    description: stringField(p.description),
    aliases: als,
    tags: tgs,
    is_active: p.is_active !== false,
    is_featured: p.is_featured === true,
  };
}

export function ProductDetailModal({
  productId,
  create = false,
  open,
  initialName,
  initialTab,
  duplicateFromId = null,
  onSuccess,
  onClose,
  overlayClassName,
}: ProductDetailModalProps) {
  const isEditing = !create && productId != null && productId !== "";
  const isDuplicating = create && !!duplicateFromId;
  const show = (open ?? true) && (create || isEditing);
  const sourceProductId = isEditing
    ? (productId ?? "")
    : isDuplicating
      ? (duplicateFromId ?? "")
      : "";

  // Query details — edit loads productId; duplicate create loads the source product
  const { data: rawProduct, isFetching } = useGetProductQuery(sourceProductId, {
    skip: !sourceProductId,
  });
  const { data: kitListRaw, isFetching: isFetchingKitItems } =
    useListProductKitItemsQuery(
      { kit: sourceProductId },
      { skip: !show || !sourceProductId },
    );

  const existingKitComposition = useMemo(
    () => pickKitList(kitListRaw)[0] ?? null,
    [kitListRaw],
  );

  const [createProduct, { isLoading: isCreating }] = useCreateProductMutation();
  const [patchProduct, { isLoading: isPatching }] = usePatchProductMutation();
  const [upsertKitByKit, { isLoading: isUpsertingKit }] =
    useUpsertProductKitItemByKitMutation();
  const [deleteKitComposition, { isLoading: isDeletingKit }] =
    useDeleteProductKitItemMutation();
  const { data: metaOptions } = useGetProductMetaOptionsQuery(undefined, { skip: !show });
  const isSaving = isCreating || isPatching || isUpsertingKit || isDeletingKit;

  // Local Form state
  const [form, setForm] = useState<ProductState>(defaultProductState());
  const [activeTab, setActiveTab] = useState<"basic" | "commercial" | "kit_items">("basic");
  const [draftKitItems, setDraftKitItems] = useState<DraftKitBucketItem[]>([]);
  const [initialKitKey, setInitialKitKey] = useState<string>("[]");
  const [headKit, setHeadKit] = useState<HeadKitConfig>(DEFAULT_HEAD_KIT);
  const [initialHeadKitKey, setInitialHeadKitKey] = useState<string>(() =>
    headKitKey(DEFAULT_HEAD_KIT),
  );
  const [pendingCreatedProduct, setPendingCreatedProduct] = useState<{
    id: string;
    record: Record<string, unknown>;
  } | null>(null);
  const [quickGroupOpen, setQuickGroupOpen] = useState(false);
  const [quickCategoryOpen, setQuickCategoryOpen] = useState(false);
  const [categorySearch, setCategorySearch] = useState("");
  const [quickBrandOpen, setQuickBrandOpen] = useState(false);
  const [quickManufacturerOpen, setQuickManufacturerOpen] = useState(false);
  const [quickUnitOpen, setQuickUnitOpen] = useState(false);
  const [editorOverlayOpen, setEditorOverlayOpen] = useState(false);

  // Render-time hydration of kit composition & reset on close (avoids effect setState)
  const kitHydrationKey = !show
    ? "closed"
    : sourceProductId
      ? isFetchingKitItems
        ? `loading:${sourceProductId}`
        : `ready:${sourceProductId}:${isDuplicating ? "dup" : "edit"}`
      : "create";
  const [lastKitHydrationKey, setLastKitHydrationKey] = useState("closed");
  if (kitHydrationKey !== lastKitHydrationKey) {
    setLastKitHydrationKey(kitHydrationKey);
    if (kitHydrationKey === "closed") {
      setDraftKitItems([]);
      setInitialKitKey("[]");
      setHeadKit(DEFAULT_HEAD_KIT);
      setInitialHeadKitKey(headKitKey(DEFAULT_HEAD_KIT));
      setPendingCreatedProduct(null);
    } else if (kitHydrationKey.startsWith("ready:")) {
      const items = compositionToDraftItems(existingKitComposition);
      const nextHead = compositionToHeadKit(existingKitComposition);
      setDraftKitItems(items);
      setInitialKitKey(draftItemsKey(items));
      setHeadKit(nextHead);
      setInitialHeadKitKey(headKitKey(nextHead));
    }
  }

  // Sync details to form state (edit or duplicate-create)
  useEffect(() => {
    if (!show) return;
    if (rawProduct && typeof rawProduct === "object" && sourceProductId) {
      const nextForm = productToFormState(rawProduct as Record<string, unknown>, {
        asCopy: isDuplicating,
      });
      setForm(nextForm);
      if (initialTab === "kit_items" && nextForm.product_type === "kit") {
        setActiveTab("kit_items");
      }
    } else if (create && !isDuplicating) {
      setForm({
        ...defaultProductState(),
        ...(initialName ? { product_name: initialName } : {}),
      });
    }
  }, [show, rawProduct, create, isDuplicating, sourceProductId, initialName, initialTab]);

  // Clean form when modal closes or prefill initialName on open
  useEffect(() => {
    if (!show) {
      setForm(defaultProductState());
      setActiveTab("basic");
    } else {
      if (create && !isDuplicating && initialName) {
        setForm((prev) => ({
          ...prev,
          product_name: prev.product_name || initialName,
        }));
      }
    }
  }, [show, create, isDuplicating, initialName]);

  const effectiveTab =
    form.product_type !== "kit" && activeTab === "kit_items"
      ? "basic"
      : activeTab;

  // Keyboard shortcut escape
  useEffect(() => {
    if (!show) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSaving && !editorOverlayOpen) onClose();
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [show, isSaving, editorOverlayOpen, onClose]);

  // Submit Handler
  const handleSave = useCallback(async () => {
    if (!form.product_name.trim()) {
      toast.error("Product name is required");
      setActiveTab("basic");
      return;
    }
    const bp = Number(form.base_price);
    if (form.base_price === "" || isNaN(bp) || bp < 0) {
      toast.error("Valid base price is required");
      setActiveTab("commercial");
      return;
    }
    const msr = Number(form.minimum_sale_rate);
    if (form.minimum_sale_rate === "" || isNaN(msr) || msr < 0) {
      toast.error("Valid minimum sale rate is required");
      setActiveTab("commercial");
      return;
    }

    if (form.product_type === "kit") {
      const headErr = validateHeadKitConfig(headKit);
      if (headErr) {
        toast.error(headErr);
        setActiveTab("kit_items");
        return;
      }
      const kitValidationError = validateDraftKitItems(draftKitItems, {
        requireAtLeastOne: true,
      });
      if (kitValidationError) {
        toast.error(kitValidationError);
        setActiveTab("kit_items");
        return;
      }
    }

    // Retry path: product was created in a prior attempt, only bucket items failed.
    if (create && pendingCreatedProduct) {
      const { id: createdId, record: createdRes } = pendingCreatedProduct;
      try {
        if (form.product_type === "kit") {
          await upsertKitByKit({
            kitId: createdId,
            body: {
              head_quantity: Number(headKit.quantity),
              head_percentage: Number(headKit.percentage),
              items: draftItemsToWritePayload(draftKitItems),
              is_active: true,
            },
          }).unwrap();
        }
        setPendingCreatedProduct(null);
        onSuccess?.(createdRes);
        onClose();
      } catch (err) {
        toast.error(
          `Product created, but bucket items failed to save: ${mutationRejectedMessage(err)}`,
        );
        setActiveTab("kit_items");
      }
      return;
    }

    const aliasesArr = form.aliases
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const tagsArr = form.tags
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const groupName = form.product_group.trim();

    const cleanDescription = normalizeRichHtml(sanitizeRichHtml(form.description));

    const payload: Record<string, any> = {
      product_name: form.product_name.trim(),
      product_type: form.product_type,
      generic_name: form.generic_name.trim() || undefined,
      hsn_code: form.hsn_code.trim() || undefined,
      product_group: groupName || undefined,
      product_categories: form.product_categories,
      brand: form.brand.trim() || undefined,
      manufacturer: form.manufacturer.trim() || undefined,
      unit: form.unit,
      base_price: bp,
      minimum_sale_rate: msr,
      mrp: form.mrp ? Number(form.mrp) : undefined,
      gst_percent: Number(form.gst_percent),
      warranty_months: Number(form.warranty_months),
      description: cleanDescription || undefined,
      aliases: aliasesArr,
      tags: tagsArr,
      is_active: form.is_active,
      is_featured: form.is_featured,
    };

    if (form.unit_weight_kg.trim() !== "") {
      const uw = Number(form.unit_weight_kg);
      if (!Number.isFinite(uw) || uw < 0) {
        toast.error("Unit weight must be a non-negative number");
        setActiveTab("commercial");
        return;
      }
      payload.unit_weight_kg = uw;
    }
    if (form.units_per_box.trim() !== "") {
      const upb = Number(form.units_per_box);
      if (!Number.isFinite(upb) || upb < 1 || Math.floor(upb) !== upb) {
        toast.error("Units per box must be a whole number of at least 1");
        setActiveTab("commercial");
        return;
      }
      payload.units_per_box = upb;
    }

    try {
      if (create) {
        const createdRes = (await createProduct(payload).unwrap()) as Record<string, unknown>;
        const createdId = String(createdRes?._id ?? createdRes?.id ?? "");
        if (form.product_type === "kit" && createdId) {
          try {
            await upsertKitByKit({
              kitId: createdId,
              body: {
                head_quantity: Number(headKit.quantity),
                head_percentage: Number(headKit.percentage),
                items: draftItemsToWritePayload(draftKitItems),
                is_active: true,
              },
            }).unwrap();
          } catch (kitErr) {
            setPendingCreatedProduct({ id: createdId, record: createdRes });
            toast.error(
              `Product created, but bucket items failed to save: ${mutationRejectedMessage(kitErr)}`,
            );
            setActiveTab("kit_items");
            return;
          }
        }
        onSuccess?.(createdRes);
        onClose();
      } else if (productId) {
        // Minimal Diff payload calculation
        const pObj = rawProduct as any;
        const patch: Record<string, any> = {};

        const oldGroup = productRefLabel(pObj.product_group);
        const oldBrand = productRefLabel(pObj.brand);
        const oldManufacturer = productRefLabel(pObj.manufacturer);

        if (!valsEqual(form.product_name.trim(), pObj.product_name)) patch.product_name = form.product_name.trim();
        const oldType =
          PRODUCT_TYPE_OPTIONS.includes(pObj.product_type as (typeof PRODUCT_TYPE_OPTIONS)[number])
            ? pObj.product_type
            : "individual";
        if (form.product_type !== oldType) patch.product_type = form.product_type;
        if (!valsEqual(form.generic_name.trim(), pObj.generic_name)) patch.generic_name = form.generic_name.trim() || null;
        if (!valsEqual(form.hsn_code.trim(), pObj.hsn_code)) patch.hsn_code = form.hsn_code.trim() || null;

        if (!valsEqual(groupName, oldGroup)) patch.product_group = groupName || null;

        const oldCategories = Array.isArray(pObj.product_categories)
          ? pObj.product_categories.map((c: unknown) => productRefLabel(c)).filter(Boolean).sort()
          : [];
        const newCategories = [...form.product_categories].sort();
        if (JSON.stringify(newCategories) !== JSON.stringify(oldCategories)) {
          patch.product_categories = form.product_categories;
        }

        if (!valsEqual(form.brand.trim(), oldBrand)) patch.brand = form.brand.trim() || null;
        if (!valsEqual(form.manufacturer.trim(), oldManufacturer)) patch.manufacturer = form.manufacturer.trim() || null;
        const oldUnit = productRefLabel(pObj.unit);
        if (!valsEqual(form.unit.trim(), oldUnit)) patch.unit = form.unit.trim() || null;
        if (bp !== pObj.base_price) patch.base_price = bp;
        if (msr !== pObj.minimum_sale_rate) patch.minimum_sale_rate = msr;
        
        const oldMrp = pObj.mrp == null ? "" : String(pObj.mrp);
        if (form.mrp !== oldMrp) patch.mrp = form.mrp ? Number(form.mrp) : null;

        if (Number(form.gst_percent) !== pObj.gst_percent) patch.gst_percent = Number(form.gst_percent);
        if (Number(form.warranty_months) !== pObj.warranty_months) patch.warranty_months = Number(form.warranty_months);
        const oldCleanDescription = normalizeRichHtml(pObj.description);
        if (!valsEqual(cleanDescription, oldCleanDescription)) {
          patch.description = cleanDescription || "";
        }

        // Compare string arrays
        const oldAliases = Array.isArray(pObj.aliases) ? pObj.aliases : [];
        if (JSON.stringify(aliasesArr) !== JSON.stringify(oldAliases)) {
          patch.aliases = aliasesArr;
        }

        const oldTags = Array.isArray(pObj.tags) ? pObj.tags : [];
        if (JSON.stringify(tagsArr) !== JSON.stringify(oldTags)) {
          patch.tags = tagsArr;
        }

        if (form.is_active !== (pObj.is_active !== false)) patch.is_active = form.is_active;
        if (form.is_featured !== (pObj.is_featured === true)) patch.is_featured = form.is_featured;

        const oldUnitWeight =
          pObj.unit_weight_kg == null || pObj.unit_weight_kg === ""
            ? ""
            : String(pObj.unit_weight_kg);
        if (form.unit_weight_kg !== oldUnitWeight) {
          patch.unit_weight_kg = form.unit_weight_kg.trim()
            ? Number(form.unit_weight_kg)
            : null;
        }
        const oldUnitsPerBox =
          pObj.units_per_box == null || pObj.units_per_box === ""
            ? ""
            : String(pObj.units_per_box);
        if (form.units_per_box !== oldUnitsPerBox) {
          patch.units_per_box = form.units_per_box.trim()
            ? Number(form.units_per_box)
            : null;
        }

        const kitItemsChanged =
          form.product_type === "kit" &&
          (draftItemsKey(draftKitItems) !== initialKitKey ||
            headKitKey(headKit) !== initialHeadKitKey ||
            !existingKitComposition?._id);
        const downgradedFromKit =
          oldType === "kit" &&
          form.product_type === "individual" &&
          Boolean(existingKitComposition?._id);

        if (
          Object.keys(patch).length === 0 &&
          !kitItemsChanged &&
          !downgradedFromKit
        ) {
          toast.info("No modifications detected");
          onClose();
          return;
        }

        let updatedRes = rawProduct as Record<string, unknown>;
        const patchedProduct = Object.keys(patch).length > 0;
        if (patchedProduct) {
          updatedRes = (await patchProduct({ id: productId, patch }).unwrap()) as Record<string, unknown>;
        }
        if (kitItemsChanged) {
          await upsertKitByKit({
            kitId: productId,
            body: {
              head_quantity: Number(headKit.quantity),
              head_percentage: Number(headKit.percentage),
              items: draftItemsToWritePayload(draftKitItems),
              is_active: true,
            },
          }).unwrap();
        } else if (downgradedFromKit && existingKitComposition?._id) {
          await deleteKitComposition(existingKitComposition._id).unwrap();
        }
        if (!patchedProduct) {
          toast.success(mutationSuccessCopy("patchProduct"));
        }
        onSuccess?.(updatedRes);
        onClose();
      }
    } catch (err) {
      toast.error(mutationRejectedMessage(err));
    }
  }, [
    form,
    headKit,
    initialHeadKitKey,
    draftKitItems,
    initialKitKey,
    existingKitComposition,
    create,
    productId,
    rawProduct,
    pendingCreatedProduct,
    createProduct,
    patchProduct,
    upsertKitByKit,
    deleteKitComposition,
    onClose,
    onSuccess,
  ]);

  if (!show) return null;

  return (
    <LargeModalPortal>
    <div
      className={
        overlayClassName ||
        "fixed inset-0 z-[100] flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
      }
      role="presentation"
      onClick={() => !isSaving && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        className={`flex max-h-[min(92dvh,820px)] w-full ${
          form.product_type === "kit" ? "max-w-4xl" : "max-w-3xl"
        } flex-col overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-xl dark:border-white/10 dark:bg-slate-900`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200/90 px-5 py-4 dark:border-white/10">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">
              {create
                ? isDuplicating
                  ? isFetching
                    ? "Loading…"
                    : "Duplicate Product"
                  : "Add Product"
                : isFetching
                  ? "Loading Product Details..."
                  : form.product_name || "Product Detail"}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {create
                ? isDuplicating
                  ? "Review the copied details, then save as a new product"
                  : "Create catalog product profile"
                : "View or edit catalog specifications and pricing"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-slate-100"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap border-b border-slate-200/90 px-5 dark:border-white/10">
          <button
            type="button"
            onClick={() => setActiveTab("basic")}
            className={`border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
              effectiveTab === "basic"
                ? "border-b-blue-600 text-blue-600 dark:border-b-blue-500 dark:text-blue-500"
                : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            Basic Specs
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("commercial")}
            className={`border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
              effectiveTab === "commercial"
                ? "border-b-blue-600 text-blue-600 dark:border-b-blue-500 dark:text-blue-500"
                : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            Commercial & Compliance
          </button>
          {form.product_type === "kit" && (
            <button
              type="button"
              onClick={() => setActiveTab("kit_items")}
              className={`border-b-2 px-4 py-2.5 text-sm font-semibold transition inline-flex items-center gap-1.5 ${
                effectiveTab === "kit_items"
                  ? "border-b-violet-600 text-violet-600 dark:border-b-violet-500 dark:text-violet-400"
                  : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              }`}
            >
              <Link2 className="h-3.5 w-3.5" />
              <span>Bucket Items</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-2xs font-bold tabular-nums ${
                  draftKitItems.length === 0
                    ? "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300"
                    : "bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300"
                }`}
              >
                {draftKitItems.length}
              </span>
            </button>
          )}
        </div>

        {/* Content */}
        <div
          className={`flex-1 overflow-y-auto p-5 space-y-6 min-h-0 ${
            effectiveTab === "kit_items" ? "pb-24" : ""
          }`}
        >
          {isFetching && !create ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">Loading catalog files...</p>
          ) : effectiveTab === "kit_items" && form.product_type === "kit" ? (
            <KitBucketItemsEditor
              headKitName={form.product_name}
              headKit={headKit}
              onHeadKitChange={setHeadKit}
              items={draftKitItems}
              onChange={setDraftKitItems}
              disabled={isSaving}
              loading={Boolean(sourceProductId) && isFetchingKitItems}
            />
          ) : effectiveTab === "basic" ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1 md:col-span-2">
                <label className={labelClass}>Product Name *</label>
                <input
                  type="text"
                  className={inputClass}
                  placeholder="e.g. Paracetamol 500mg IP"
                  value={form.product_name}
                  onChange={(e) => setForm((f) => ({ ...f, product_name: e.target.value }))}
                  disabled={isSaving}
                />
              </div>

              <div className="space-y-1">
                <label className={labelClass}>Product Type</label>
                <select
                  className={inputClass}
                  value={form.product_type}
                  onChange={(e) => {
                    const nextType = e.target.value as ProductState["product_type"];
                    setForm((f) => ({
                      ...f,
                      product_type: nextType,
                    }));
                    if (nextType !== "kit" && activeTab === "kit_items") {
                      setActiveTab("basic");
                    }
                  }}
                  disabled={isSaving || Boolean(pendingCreatedProduct)}
                >
                  {PRODUCT_TYPE_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt === "individual" ? "Individual" : "Kit"}
                    </option>
                  ))}
                </select>
                {form.product_type === "kit" && (
                  <div className="mt-1.5 flex items-center justify-between gap-2 rounded-lg border border-violet-200/80 bg-violet-50/70 px-2.5 py-1.5 text-2xs dark:border-violet-500/25 dark:bg-violet-500/10">
                    <span
                      className={
                        draftKitItems.length === 0
                          ? "font-medium text-amber-800 dark:text-amber-300"
                          : "font-medium text-violet-800 dark:text-violet-200"
                      }
                    >
                      {draftKitItems.length === 0
                        ? "Add bucket items required for this kit."
                        : `${draftKitItems.length} bucket ${
                            draftKitItems.length === 1 ? "item" : "items"
                          } configured.`}
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveTab("kit_items")}
                      className="inline-flex items-center gap-1 font-semibold text-violet-700 hover:underline dark:text-violet-300 shrink-0"
                    >
                      <span>
                        {draftKitItems.length === 0
                          ? "Add Bucket Items"
                          : "Manage"}
                      </span>
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <label className={labelClass}>Generic Name</label>
                <input
                  type="text"
                  className={inputClass}
                  placeholder="e.g. Acetaminophen"
                  value={form.generic_name}
                  onChange={(e) => setForm((f) => ({ ...f, generic_name: e.target.value }))}
                  disabled={isSaving}
                />
              </div>

              <div className="space-y-1">
                <label className={labelClass}>HSN Code</label>
                <input
                  type="text"
                  className={inputClass}
                  placeholder="e.g. 9018"
                  value={form.hsn_code}
                  onChange={(e) => setForm((f) => ({ ...f, hsn_code: e.target.value.toUpperCase() }))}
                  disabled={isSaving}
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className={labelClass}>Commercial Group</label>
                  {!isSaving && (
                    <button
                      type="button"
                      onClick={() => setQuickGroupOpen(true)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300 transition-colors cursor-pointer"
                      title="Quick add a new commercial group"
                    >
                      <Plus className="size-3" />
                      <span>Add Group</span>
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  list="group-options"
                  className={inputClass}
                  placeholder="e.g. Tablets"
                  value={form.product_group}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      product_group: e.target.value,
                    }))
                  }
                  disabled={isSaving}
                />
                <datalist id="group-options">
                  {metaOptions?.groups?.map((g, i) => (
                    <option key={`group:${String(g._id ?? g.name)}:${i}`} value={g.name} />
                  ))}
                  {form.product_group && !metaOptions?.groups?.some((g) => g.name === form.product_group) && (
                    <option value={form.product_group} />
                  )}
                </datalist>
                <p className="text-2xs text-slate-500 dark:text-slate-400">
                  Pick an existing group, click &ldquo;Add Group&rdquo;, or type a new name to create it on save.
                </p>
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <div className="flex items-center justify-between">
                  <label className={labelClass}>Product Categories (Multi-select)</label>
                  {!isSaving && (
                    <button
                      type="button"
                      onClick={() => setQuickCategoryOpen(true)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300 transition-colors cursor-pointer"
                      title="Quick add a new product category"
                    >
                      <Plus className="size-3" />
                      <span>Add Category</span>
                    </button>
                  )}
                </div>

                {form.product_categories.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pb-1">
                    {form.product_categories.map((catName) => (
                      <span
                        key={catName}
                        className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700 ring-1 ring-inset ring-blue-600/20 dark:bg-blue-500/10 dark:text-blue-300 dark:ring-blue-500/30"
                      >
                        <Tags className="size-3" />
                        <span>{catName}</span>
                        {!isSaving && (
                          <button
                            type="button"
                            onClick={() =>
                              setForm((f) => ({
                                ...f,
                                product_categories: f.product_categories.filter((c) => c !== catName),
                              }))
                            }
                            className="ml-0.5 rounded-full p-0.5 hover:bg-blue-200/60 dark:hover:bg-blue-500/25 cursor-pointer"
                            aria-label={`Remove ${catName}`}
                          >
                            <X className="size-3" />
                          </button>
                        )}
                      </span>
                    ))}
                  </div>
                )}

                <input
                  type="text"
                  className={inputClass}
                  placeholder="Search categories to select or type to filter..."
                  value={categorySearch}
                  onChange={(e) => setCategorySearch(e.target.value)}
                  disabled={isSaving}
                />

                <div className="max-h-32 overflow-y-auto rounded-lg border border-slate-200/90 bg-slate-50/50 p-2 dark:border-white/10 dark:bg-slate-950/50">
                  {(() => {
                    const q = categorySearch.trim().toLowerCase();
                    const allCats = metaOptions?.categories ?? [];
                    const filteredCats = q
                      ? allCats.filter((c) => c.name.toLowerCase().includes(q))
                      : allCats;

                    if (filteredCats.length === 0) {
                      return (
                        <div className="py-2 text-center text-2xs text-slate-500 dark:text-slate-400">
                          {q ? (
                            <button
                              type="button"
                              disabled={isSaving}
                              onClick={() => {
                                const trimmed = categorySearch.trim();
                                if (trimmed && !form.product_categories.includes(trimmed)) {
                                  setForm((f) => ({
                                    ...f,
                                    product_categories: [...f.product_categories, trimmed],
                                  }));
                                }
                                setCategorySearch("");
                              }}
                              className="text-blue-600 hover:underline dark:text-blue-400 font-semibold cursor-pointer"
                            >
                              + Add &ldquo;{categorySearch.trim()}&rdquo; (creates on save)
                            </button>
                          ) : (
                            "No categories available yet."
                          )}
                        </div>
                      );
                    }

                    return (
                      <div className="flex flex-wrap gap-1.5">
                        {filteredCats.map((cat) => {
                          const selected = form.product_categories.some(
                            (c) => c.toLowerCase() === cat.name.toLowerCase(),
                          );
                          return (
                            <button
                              key={String(cat._id ?? cat.name)}
                              type="button"
                              disabled={isSaving}
                              onClick={() => {
                                setForm((f) => {
                                  const exists = f.product_categories.some(
                                    (c) => c.toLowerCase() === cat.name.toLowerCase(),
                                  );
                                  return {
                                    ...f,
                                    product_categories: exists
                                      ? f.product_categories.filter(
                                          (c) => c.toLowerCase() !== cat.name.toLowerCase(),
                                        )
                                      : [...f.product_categories, cat.name],
                                  };
                                });
                              }}
                              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition cursor-pointer ${
                                selected
                                  ? "bg-blue-600 text-white shadow-sm"
                                  : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:border-white/10 dark:hover:bg-white/5"
                              }`}
                            >
                              <span>{cat.name}</span>
                            </button>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>
                <p className="text-2xs text-slate-500 dark:text-slate-400">
                  Select one or more categories for this product.
                </p>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className={labelClass}>Brand</label>
                  {!isSaving && (
                    <button
                      type="button"
                      onClick={() => setQuickBrandOpen(true)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300 transition-colors cursor-pointer"
                      title="Quick add a new brand"
                    >
                      <Plus className="size-3" />
                      <span>Add Brand</span>
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  list="brand-options"
                  className={inputClass}
                  placeholder="e.g. Crocin"
                  value={form.brand}
                  onChange={(e) => setForm((f) => ({ ...f, brand: e.target.value }))}
                  disabled={isSaving}
                />
                <datalist id="brand-options">
                  {metaOptions?.brands?.map((b, i) => (
                    <option key={`brand:${String(b._id ?? b.name)}:${i}`} value={b.name} />
                  ))}
                  {form.brand && !metaOptions?.brands?.some((b) => b.name === form.brand) && (
                    <option value={form.brand} />
                  )}
                </datalist>
                <p className="text-2xs text-slate-500 dark:text-slate-400">
                  Pick an existing brand, click &ldquo;Add Brand&rdquo;, or type a new name to create it on save.
                </p>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className={labelClass}>Manufacturer</label>
                  {!isSaving && (
                    <button
                      type="button"
                      onClick={() => setQuickManufacturerOpen(true)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300 transition-colors cursor-pointer"
                      title="Quick add a new manufacturer"
                    >
                      <Plus className="size-3" />
                      <span>Add Manufacturer</span>
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  list="manufacturer-options"
                  className={inputClass}
                  placeholder="e.g. GSK Ltd"
                  value={form.manufacturer}
                  onChange={(e) => setForm((f) => ({ ...f, manufacturer: e.target.value }))}
                  disabled={isSaving}
                />
                <datalist id="manufacturer-options">
                  {metaOptions?.manufacturers?.map((m, i) => (
                    <option key={`mfr:${String(m._id ?? m.name)}:${i}`} value={m.name} />
                  ))}
                  {form.manufacturer && !metaOptions?.manufacturers?.some((m) => m.name === form.manufacturer) && (
                    <option value={form.manufacturer} />
                  )}
                </datalist>
                <p className="text-2xs text-slate-500 dark:text-slate-400">
                  Pick an existing manufacturer, click &ldquo;Add Manufacturer&rdquo;, or type a new name to create it on save.
                </p>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className={labelClass}>Unit of Measurement</label>
                  {!isSaving && (
                    <button
                      type="button"
                      onClick={() => setQuickUnitOpen(true)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300 transition-colors cursor-pointer"
                      title="Quick add a new unit of measurement"
                    >
                      <Plus className="size-3" />
                      <span>Add Unit</span>
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  list="unit-options"
                  className={inputClass}
                  placeholder="e.g. Pcs, Kg, Ltr"
                  value={form.unit}
                  onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value }))}
                  disabled={isSaving}
                />
                <datalist id="unit-options">
                  {metaOptions?.units?.map((u, i) => (
                    <option key={`unit:${String(u._id ?? u.name)}:${i}`} value={u.name} />
                  ))}
                  {form.unit && !metaOptions?.units?.some((u) => u.name === form.unit) && (
                    <option value={form.unit} />
                  )}
                </datalist>
                <p className="text-2xs text-slate-500 dark:text-slate-400">
                  Pick a catalog unit, click &ldquo;Add Unit&rdquo;, or type a new name to create it on save.
                </p>
              </div>

              <div className="space-y-1.5 md:col-span-2">
                <div className="flex items-center justify-between">
                  <label className={labelClass}>Description &amp; Specifications</label>
                  <span className="text-[10px] text-slate-400 dark:text-slate-500">
                    Supports headings, lists, colors, links &amp; spec tables
                  </span>
                </div>
                <RichTextEditor
                  value={form.description}
                  onChange={(html) => setForm((f) => ({ ...f, description: html }))}
                  placeholder="Enter product description, technical specifications, dimensions, compliance notes, or tables..."
                  minHeight="160px"
                  maxHeight="340px"
                  disabled={isSaving}
                  allowExpand
                  onOverlayStateChange={setEditorOverlayOpen}
                />
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className={labelClass}>Base Price *</label>
                <input
                  type="number"
                  className={inputClass}
                  placeholder="0.00"
                  value={form.base_price}
                  onChange={(e) => setForm((f) => ({ ...f, base_price: e.target.value }))}
                  disabled={isSaving}
                />
              </div>

              <div className="space-y-1">
                <label className={labelClass}>Minimum Sale Rate *</label>
                <input
                  type="number"
                  className={inputClass}
                  placeholder="0.00"
                  value={form.minimum_sale_rate}
                  onChange={(e) => setForm((f) => ({ ...f, minimum_sale_rate: e.target.value }))}
                  disabled={isSaving}
                />
              </div>

              <div className="space-y-1">
                <label className={labelClass}>MRP</label>
                <input
                  type="number"
                  className={inputClass}
                  placeholder="0.00"
                  value={form.mrp}
                  onChange={(e) => setForm((f) => ({ ...f, mrp: e.target.value }))}
                  disabled={isSaving}
                />
              </div>

              <div className="space-y-1">
                <label className={labelClass}>GST %</label>
                <input
                  type="number"
                  className={inputClass}
                  placeholder="18"
                  value={form.gst_percent}
                  onChange={(e) => setForm((f) => ({ ...f, gst_percent: e.target.value }))}
                  disabled={isSaving}
                />
              </div>

              <div className="space-y-1">
                <label className={labelClass}>Warranty (months)</label>
                <input
                  type="number"
                  className={inputClass}
                  placeholder="0"
                  value={form.warranty_months}
                  onChange={(e) => setForm((f) => ({ ...f, warranty_months: e.target.value }))}
                  disabled={isSaving}
                />
              </div>

              <div className="space-y-1 md:col-span-2 border-t border-slate-200/80 pt-4 dark:border-white/10">
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Transport packing
                </p>
                <p className="text-2xs text-slate-500 dark:text-slate-400">
                  Auto-calculates weight and boxes when orders are added to a transport plan.
                </p>
              </div>

              <div className="space-y-1">
                <label className={labelClass}>Unit weight (kg)</label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  className={inputClass}
                  placeholder="e.g. 0.25"
                  value={form.unit_weight_kg}
                  onChange={(e) => setForm((f) => ({ ...f, unit_weight_kg: e.target.value }))}
                  disabled={isSaving}
                />
              </div>

              <div className="space-y-1">
                <label className={labelClass}>Units per box</label>
                <input
                  type="number"
                  min={1}
                  step={1}
                  className={inputClass}
                  placeholder="e.g. 12"
                  value={form.units_per_box}
                  onChange={(e) => setForm((f) => ({ ...f, units_per_box: e.target.value }))}
                  disabled={isSaving}
                />
              </div>

              <div className="space-y-1">
                <label className={labelClass}>Aliases (comma-separated)</label>
                <input
                  type="text"
                  className={inputClass}
                  placeholder="pcm, acetaminophen"
                  value={form.aliases}
                  onChange={(e) => setForm((f) => ({ ...f, aliases: e.target.value }))}
                  disabled={isSaving}
                />
              </div>

              <div className="space-y-1">
                <label className={labelClass}>Tags (comma-separated)</label>
                <input
                  type="text"
                  className={inputClass}
                  placeholder="tablet, analgesics"
                  value={form.tags}
                  onChange={(e) => setForm((f) => ({ ...f, tags: e.target.value }))}
                  disabled={isSaving}
                />
              </div>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-3 mt-7">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="pm-active"
                    className="h-4 w-4 rounded border-slate-300 bg-white text-blue-600 focus:ring-blue-500 dark:border-white/10 dark:bg-slate-950"
                    checked={form.is_active}
                    onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))}
                    disabled={isSaving}
                  />
                  <label htmlFor="pm-active" className="text-sm font-semibold text-slate-800 dark:text-slate-200 cursor-pointer">
                    Is Catalog Active
                  </label>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="pm-featured"
                    className="h-4 w-4 rounded border-slate-300 bg-white text-blue-600 focus:ring-blue-500 dark:border-white/10 dark:bg-slate-950"
                    checked={form.is_featured}
                    onChange={(e) => setForm((f) => ({ ...f, is_featured: e.target.checked }))}
                    disabled={isSaving}
                  />
                  <label htmlFor="pm-featured" className="text-sm font-semibold text-slate-800 dark:text-slate-200 cursor-pointer">
                    Featured Product
                  </label>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div className="flex justify-end gap-2 border-t border-slate-200/90 px-5 py-3.5 dark:border-white/10">
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className={btnSecondaryClass}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={isSaving || (isDuplicating && isFetching)}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-blue-700 disabled:opacity-50 dark:bg-blue-500 dark:hover:bg-blue-400"
          >
            {isSaving
              ? "Saving..."
              : create
                ? isDuplicating
                  ? "Create Duplicate"
                  : "Add Product"
                : "Save Changes"}
          </button>
        </div>
      </div>
    </div>

    {quickGroupOpen && (
      <ProductGroupDetailModal
        create={true}
        initialName=""
        onClose={() => setQuickGroupOpen(false)}
        onSuccess={(createdGroup) => {
          if (createdGroup?.name) {
            setForm((f) => ({ ...f, product_group: createdGroup.name }));
          }
        }}
      />
    )}

    {quickCategoryOpen && (
      <ProductCategoryDetailModal
        create={true}
        initialName=""
        onClose={() => setQuickCategoryOpen(false)}
        onSuccess={(createdCategory) => {
          if (createdCategory?.name) {
            setForm((f) => ({
              ...f,
              product_categories: f.product_categories.some(
                (c) => c.toLowerCase() === createdCategory.name.toLowerCase(),
              )
                ? f.product_categories
                : [...f.product_categories, createdCategory.name],
            }));
          }
        }}
      />
    )}

    {quickBrandOpen && (
      <ProductBrandDetailModal
        create={true}
        initialName=""
        onClose={() => setQuickBrandOpen(false)}
        onSuccess={(createdBrand) => {
          if (createdBrand?.name) {
            setForm((f) => ({ ...f, brand: createdBrand.name }));
          }
        }}
      />
    )}

    {quickManufacturerOpen && (
      <ProductManufacturerDetailModal
        create={true}
        initialName=""
        onClose={() => setQuickManufacturerOpen(false)}
        onSuccess={(createdManufacturer) => {
          if (createdManufacturer?.name) {
            setForm((f) => ({ ...f, manufacturer: createdManufacturer.name }));
          }
        }}
      />
    )}

    {quickUnitOpen && (
      <ProductUnitDetailModal
        create={true}
        initialName=""
        onClose={() => setQuickUnitOpen(false)}
        onSuccess={(createdUnit) => {
          if (createdUnit?.name) {
            setForm((f) => ({ ...f, unit: createdUnit.name }));
          }
        }}
      />
    )}
    </LargeModalPortal>
  );
}

