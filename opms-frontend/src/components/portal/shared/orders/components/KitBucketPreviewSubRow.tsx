"use client";

import { Link2, Pencil } from "lucide-react";

import type { ProductKitItemRecord } from "@/store/api";
import { previewKitBuckets } from "@/components/portal/shared/lib/kitBucketExpand";

export type KitBucketPreviewCardProps = {
  kitProductId: string;
  quantity: number;
  freeQuantity?: number;
  compositionByKitId: Map<string, ProductKitItemRecord>;
  onConfigureKit?: (kitProductId: string) => void;
};

/**
 * Standalone card displaying auto-expanded kit bucket components
 * under a kit line item in card-based or table-based order forms.
 */
export function KitBucketPreviewCard({
  kitProductId,
  quantity,
  freeQuantity = 0,
  compositionByKitId,
  onConfigureKit,
}: KitBucketPreviewCardProps) {
  const buckets = previewKitBuckets(
    kitProductId,
    quantity,
    freeQuantity,
    compositionByKitId,
  );

  return (
    <div className="rounded-lg border border-violet-200/80 bg-white/90 px-3 py-2 dark:border-violet-800/40 dark:bg-slate-950/50">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-2xs font-semibold uppercase tracking-wider text-violet-700 dark:text-violet-300">
          <Link2 className="h-3 w-3" />
          Kit buckets (auto-expanded on save)
        </span>
        {onConfigureKit && (
          <button
            type="button"
            onClick={() => onConfigureKit(kitProductId)}
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-2xs font-semibold text-violet-700 hover:bg-violet-100 dark:text-violet-300 dark:hover:bg-violet-900/40 transition cursor-pointer"
          >
            <Pencil className="h-2.5 w-2.5" />
            <span>{buckets.length === 0 ? "Add Bucket Items" : "Edit Buckets"}</span>
          </button>
        )}
      </div>

      {buckets.length === 0 ? (
        <p className="mt-1 text-2xs font-medium text-amber-700 dark:text-amber-300">
          No active kit bucket items mapped for this product yet.
        </p>
      ) : (
        <ul className="mt-1.5 space-y-1">
          {buckets.map((comp) => (
            <li
              key={comp.productId}
              className="ml-1 flex flex-wrap items-center gap-x-3 border-l-2 border-violet-300 pl-2 text-2xs text-slate-700 dark:border-violet-700 dark:text-slate-300"
            >
              <span className="font-medium">{comp.name}</span>
              {comp.sku ? (
                <span className="font-mono text-slate-400">{comp.sku}</span>
              ) : null}
              <span className="text-violet-700 dark:text-violet-300 tabular-nums">
                {comp.percentage}% → qty {comp.quantity}
                {comp.free_quantity > 0 ? ` (+${comp.free_quantity} free)` : ""}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export type KitBucketPreviewSubRowProps = KitBucketPreviewCardProps & {
  colSpan: number;
};

/**
 * Full-width table sub-row displaying auto-expanded kit bucket components
 * under a kit line item in order creation tables.
 */
export function KitBucketPreviewSubRow({
  colSpan,
  ...cardProps
}: KitBucketPreviewSubRowProps) {
  return (
    <tr className="bg-violet-50/35 dark:bg-violet-950/10">
      <td colSpan={colSpan} className="px-3 pb-3 pt-1">
        <KitBucketPreviewCard {...cardProps} />
      </td>
    </tr>
  );
}
