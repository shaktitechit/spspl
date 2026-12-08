"use client";

import { useEffect, useState } from "react";
import { toast } from "@/lib/toast";
import {
  useCreatePartyCategoryMutation,
  useGetPartyCategoryQuery,
  usePatchPartyCategoryMutation,
} from "@/store/api";
import { LargeModalPortal } from "@/components/portal/shared/ui/modals/LargeModalPortal";
import { X } from "lucide-react";

export type PartyCategoryDetailModalProps = {
  categoryId: string | null;
  create?: boolean;
  onClose: () => void;
  onSuccess?: () => void;
};

const inputClass =
  "w-full rounded-lg border border-slate-200/95 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-500/25 dark:border-white/15 dark:bg-slate-950 dark:text-slate-50";
const labelClass = "text-xs font-semibold text-slate-700 dark:text-slate-300";
const btnSecondaryClass =
  "rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 cursor-pointer";
const btnPrimaryClass =
  "rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-400 cursor-pointer disabled:opacity-50";

export default function PartyCategoryDetailModal({
  categoryId,
  create = false,
  onClose,
  onSuccess,
}: PartyCategoryDetailModalProps) {
  const isEdit = !create && !!categoryId;

  const { data: categoryData, isLoading: isLoadingCategory } =
    useGetPartyCategoryQuery(categoryId || "", {
      skip: !isEdit,
    });

  const [createCategory] = useCreatePartyCategoryMutation();
  const [patchCategory] = usePatchPartyCategoryMutation();

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (isEdit && categoryData) {
      setName(categoryData.name || "");
      setDescription(categoryData.description || "");
      setIsActive(categoryData.is_active !== false);
    } else if (!isEdit) {
      setName("");
      setDescription("");
      setIsActive(true);
    }
  }, [isEdit, categoryData]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("Category Name is required");
      return;
    }

    setIsSaving(true);
    try {
      if (isEdit && categoryId) {
        await patchCategory({
          id: categoryId,
          patch: {
            name: name.trim(),
            description: description.trim(),
            is_active: isActive,
          },
        }).unwrap();
        toast.success("Party category updated successfully");
      } else {
        await createCategory({
          name: name.trim(),
          description: description.trim(),
          is_active: isActive,
        }).unwrap();
        toast.success("Party category created successfully");
      }
      onSuccess?.();
      onClose();
    } catch (err: any) {
      toast.error(err?.data?.message || "Failed to save party category");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <LargeModalPortal>
      <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
        <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-200 dark:border-white/10 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-white/5 bg-slate-50/50 dark:bg-white/[0.01]">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {isEdit ? "Edit Party Category" : "Create Party Category"}
            </h3>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="size-4" />
            </button>
          </div>

          <form onSubmit={handleSave} className="p-4 space-y-4">
            {isLoadingCategory ? (
              <div className="py-8 text-center text-xs text-slate-500">
                Loading category details...
              </div>
            ) : (
              <>
                <div className="space-y-1">
                  <label className={labelClass}>Category Name *</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Hospital, Distributor, OEM, Retailer"
                    className={inputClass}
                  />
                </div>

                <div className="space-y-1">
                  <label className={labelClass}>Description</label>
                  <textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Optional notes about this party category..."
                    rows={3}
                    className={`${inputClass} resize-none`}
                  />
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="checkbox"
                    id="party-category-is-active"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 dark:border-white/10 dark:bg-slate-950 cursor-pointer"
                  />
                  <label
                    htmlFor="party-category-is-active"
                    className="text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer select-none"
                  >
                    Is Active (Available in party forms & filters)
                  </label>
                </div>
              </>
            )}

            <div className="flex justify-end gap-2 pt-4 border-t border-slate-100 dark:border-white/5">
              <button
                type="button"
                onClick={onClose}
                className={btnSecondaryClass}
                disabled={isSaving}
              >
                Cancel
              </button>
              <button
                type="submit"
                className={btnPrimaryClass}
                disabled={isSaving || isLoadingCategory}
              >
                {isSaving ? "Saving..." : "Save Category"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </LargeModalPortal>
  );
}
