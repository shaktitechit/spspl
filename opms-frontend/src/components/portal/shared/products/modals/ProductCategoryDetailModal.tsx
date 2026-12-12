"use client";

import { useEffect, useState } from "react";
import { toast } from "@/lib/toast";
import {
  type ProductCategoryRecord,
  useCreateProductCategoryMutation,
  useGetProductCategoryQuery,
  usePatchProductCategoryMutation,
} from "@/store/api";
import { LargeModalPortal } from "@/components/portal/shared/ui/modals/LargeModalPortal";
import { X, Tags } from "lucide-react";

export type ProductCategoryDetailModalProps = {
  categoryId?: string | null;
  create?: boolean;
  initialName?: string;
  onClose: () => void;
  onSuccess?: (category: ProductCategoryRecord) => void;
};

const inputClass =
  "w-full rounded-lg border border-slate-200/95 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-500/25 dark:border-white/15 dark:bg-slate-950 dark:text-slate-50";
const labelClass = "text-xs font-semibold text-slate-700 dark:text-slate-300";
const btnSecondaryClass =
  "rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 cursor-pointer";
const btnPrimaryClass =
  "rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-400 cursor-pointer";

export default function ProductCategoryDetailModal({
  categoryId,
  create = false,
  initialName = "",
  onClose,
  onSuccess,
}: ProductCategoryDetailModalProps) {
  const isEdit = !create && !!categoryId;

  const { data: categoryData, isLoading } = useGetProductCategoryQuery(categoryId || "", {
    skip: !isEdit,
  });

  const [createProductCategory] = useCreateProductCategoryMutation();
  const [patchProductCategory] = usePatchProductCategoryMutation();

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [isFeatured, setIsFeatured] = useState(false);
  const [isIncludedInSalesList, setIsIncludedInSalesList] = useState<"yes" | "no">("yes");
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (isEdit && categoryData) {
      setName(categoryData.name || "");
      setDescription(categoryData.description || "");
      setIsActive(categoryData.is_active !== false);
      setIsFeatured(Boolean(categoryData.is_featured));
      setIsIncludedInSalesList(categoryData.is_included_in_sales_list === "no" ? "no" : "yes");
    } else if (create) {
      setName(initialName || "");
      setDescription("");
      setIsActive(true);
      setIsFeatured(false);
      setIsIncludedInSalesList("yes");
    }
  }, [isEdit, create, categoryData, initialName]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("Category name is required");
      return;
    }

    setIsSaving(true);
    try {
      const body: Partial<ProductCategoryRecord> = {
        name: name.trim(),
        description: description.trim(),
        is_active: isActive,
        is_featured: isFeatured,
        is_included_in_sales_list: isIncludedInSalesList,
      };

      let savedCategory: ProductCategoryRecord;
      if (isEdit && categoryId) {
        savedCategory = await patchProductCategory({ id: categoryId, patch: body }).unwrap();
        toast.success("Product Category updated");
      } else {
        savedCategory = await createProductCategory(body).unwrap();
        toast.success("Product Category created");
      }
      onSuccess?.(savedCategory);
      onClose();
    } catch (err: any) {
      toast.error(err?.data?.message || "Failed to save product category");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <LargeModalPortal>
      <div className="fixed inset-0 z-[140] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
        <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-200 dark:border-white/10 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-white/5 bg-slate-50/50 dark:bg-white/[0.01]">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-400">
                <Tags className="size-4" />
              </div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {isEdit ? "Edit Product Category" : "Create Product Category"}
              </h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="rounded-lg p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800 dark:hover:text-slate-300 transition-colors cursor-pointer"
            >
              <X className="size-4" />
            </button>
          </div>

          <form onSubmit={handleSave} className="p-4 space-y-4">
            {isLoading ? (
              <div className="py-8 text-center text-xs text-slate-500">Loading…</div>
            ) : (
              <>
                <div className="space-y-1">
                  <label className={labelClass}>Category Name *</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Surgical, Critical Care, Fast Moving"
                    className={inputClass}
                    disabled={isSaving}
                    autoFocus
                  />
                </div>

                <div className="space-y-1">
                  <label className={labelClass}>Description</label>
                  <textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Optional notes or details about this product category..."
                    rows={3}
                    className={`${inputClass} resize-none`}
                    disabled={isSaving}
                  />
                </div>

                <div className="flex flex-wrap gap-4 pt-1">
                  <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={isActive}
                      onChange={(e) => setIsActive(e.target.checked)}
                      disabled={isSaving}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span>Active</span>
                  </label>

                  <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={isFeatured}
                      onChange={(e) => setIsFeatured(e.target.checked)}
                      disabled={isSaving}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span>Featured</span>
                  </label>
                </div>

                <div className="space-y-1">
                  <label className={labelClass}>Included in Sales List</label>
                  <select
                    value={isIncludedInSalesList}
                    onChange={(e) =>
                      setIsIncludedInSalesList(e.target.value === "no" ? "no" : "yes")
                    }
                    disabled={isSaving}
                    className={inputClass}
                  >
                    <option value="yes">Yes</option>
                    <option value="no">No</option>
                  </select>
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-white/5">
                  <button
                    type="button"
                    onClick={onClose}
                    disabled={isSaving}
                    className={btnSecondaryClass}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className={btnPrimaryClass}
                  >
                    {isSaving ? "Saving…" : isEdit ? "Update Category" : "Create Category"}
                  </button>
                </div>
              </>
            )}
          </form>
        </div>
      </div>
    </LargeModalPortal>
  );
}
