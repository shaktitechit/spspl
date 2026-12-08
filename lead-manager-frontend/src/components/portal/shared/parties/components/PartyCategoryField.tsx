"use client";

import { usePartyCategoriesCatalog } from "./usePartyCategoriesCatalog";

export type PartyCategoryFieldProps = {
  categoryId: string;
  onChange: (categoryId: string) => void;
  inputClass: string;
  labelClass: string;
  disabled?: boolean;
  enabled?: boolean;
};

export function PartyCategoryField({
  categoryId,
  onChange,
  inputClass,
  labelClass,
  disabled = false,
  enabled = true,
}: PartyCategoryFieldProps) {
  const { categories, isLoading } = usePartyCategoriesCatalog(enabled);

  return (
    <div className="space-y-1">
      <label className={labelClass}>Party Category</label>
      <select
        className={inputClass}
        value={categoryId}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled || isLoading}
      >
        <option value="">No category (optional)</option>
        {categories.map((c) => (
          <option key={c._id} value={c._id}>
            {c.name}
          </option>
        ))}
      </select>
    </div>
  );
}
