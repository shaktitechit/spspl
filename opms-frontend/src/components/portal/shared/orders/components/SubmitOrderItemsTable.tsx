"use client";

import { Fragment } from "react";
import { idFromRef } from "@/components/portal/shared/lib/kitBucketExpand";

function formatMoney(v: unknown): string {
  const n = Number(v);
  return Number.isFinite(n) ? n.toFixed(2) : "0.00";
}

function lineGross(line: Record<string, unknown>): number {
  const qty = Number(line.ordered_quantity ?? line.quantity ?? 0);
  const price = Number(line.unit_price ?? 0);
  return qty * price;
}

function lineDiscount(line: Record<string, unknown>): number {
  const gross = lineGross(line);
  const percent = Number(line.discount_percent ?? 0);
  if (percent > 0) return (gross * percent) / 100;
  return Number(line.discount_amount ?? 0);
}

function lineTaxable(line: Record<string, unknown>): number {
  return Math.max(0, lineGross(line) - lineDiscount(line));
}

function lineGst(line: Record<string, unknown>): number {
  return (lineTaxable(line) * Number(line.gst_percent ?? 0)) / 100;
}

function lineTotal(line: Record<string, unknown>): number {
  return lineTaxable(line) + lineGst(line);
}

export type SubmitOrderItemsTableProps = {
  parentItems: Record<string, unknown>[];
  bucketsByParent: Map<string, Record<string, unknown>[]>;
  orphanBuckets: Record<string, unknown>[];
  showPriceColumns?: boolean;
  showVolumeColumns?: boolean;
};

/**
 * Shared read-only order items preview table for SubmitOrderPreviewModal
 * across Sales and Coordinator portals, grouping kit bucket items under their parent kit.
 */
export function SubmitOrderItemsTable({
  parentItems,
  bucketsByParent,
  orphanBuckets,
  showPriceColumns = true,
  showVolumeColumns = true,
}: SubmitOrderItemsTableProps) {
  const colSpan =
    4 + (showPriceColumns ? 2 : 0) + (showVolumeColumns ? 2 : 0);

  const renderBucketRow = (
    bucket: Record<string, unknown>,
    bKey: string,
  ) => {
    const bQty = Number(bucket.ordered_quantity ?? bucket.quantity ?? 0);
    const bFree = Number(bucket.free_qty ?? bucket.free_quantity ?? 0);
    const bName =
      typeof bucket.product_name === "string" ? bucket.product_name : "—";
    const bSku = typeof bucket.sku === "string" ? bucket.sku : "";

    return (
      <tr key={bKey} className="bg-violet-50/40 dark:bg-violet-950/15">
        <td className="max-w-[200px] px-3 py-2">
          <div className="ml-2 border-l-2 border-violet-300 pl-2 dark:border-violet-700">
            <span className="line-clamp-2 text-slate-800 dark:text-slate-200">
              {bName}
            </span>
            <span className="mt-0.5 block text-2xs font-medium text-violet-700 dark:text-violet-300">
              Kit bucket{bSku ? ` · SKU ${bSku}` : ""}
            </span>
          </div>
        </td>
        <td className="px-3 py-2 text-right tabular-nums text-slate-700 dark:text-slate-300">
          {bQty}
        </td>
        <td className="px-3 py-2 text-right tabular-nums text-slate-700 dark:text-slate-300">
          {bFree}
        </td>
        <td className="px-3 py-2 text-right text-slate-400">—</td>
        {showPriceColumns && (
          <td className="px-3 py-2 text-right text-slate-400">—</td>
        )}
        {showPriceColumns && (
          <td className="px-3 py-2 text-right text-slate-400">—</td>
        )}
        {showVolumeColumns && (
          <td className="px-3 py-2 text-right text-slate-400">—</td>
        )}
        {showVolumeColumns && (
          <td className="px-3 py-2 text-right text-slate-400">—</td>
        )}
      </tr>
    );
  };

  const isEmpty = parentItems.length === 0 && orphanBuckets.length === 0;

  return (
    <div className="mt-5 overflow-x-auto rounded-lg ring-1 ring-slate-200/90 dark:ring-white/10">
      <table className="w-full min-w-[720px] text-left text-xs">
        <thead className="bg-slate-50 text-slate-500 dark:bg-slate-950/50">
          <tr>
            <th className="px-3 py-2 font-medium">Product</th>
            <th className="px-3 py-2 font-medium text-right">Qty</th>
            <th className="px-3 py-2 font-medium text-right">Free</th>
            <th className="px-3 py-2 font-medium text-right">Rate Type</th>
            {showPriceColumns && (
              <th className="px-3 py-2 font-medium text-right">Unit Price</th>
            )}
            {showPriceColumns && (
              <th className="px-3 py-2 font-medium text-right">Discount</th>
            )}
            {showVolumeColumns && (
              <th className="px-3 py-2 font-medium text-right">GST</th>
            )}
            {showVolumeColumns && (
              <th className="px-3 py-2 font-medium text-right">Line Total</th>
            )}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200/80 dark:divide-white/10">
          {isEmpty ? (
            <tr>
              <td colSpan={colSpan} className="px-3 py-6 text-center text-slate-500">
                No line items on this order.
              </td>
            </tr>
          ) : (
            <>
              {parentItems.map((line, idx) => {
                const qty = Number(line.ordered_quantity ?? line.quantity ?? 0);
                const name =
                  typeof line.product_name === "string"
                    ? line.product_name
                    : "—";
                const key = line._id != null ? String(line._id) : `line-${idx}`;
                const productId = idFromRef(line.product);
                const buckets = productId
                  ? bucketsByParent.get(productId) ?? []
                  : [];
                const rateType =
                  !line.applied_rate_type || line.applied_rate_type === "MANUAL"
                    ? typeof line.applied_rate_type === "string"
                      ? line.applied_rate_type
                      : "—"
                    : String(line.applied_rate_type);

                return (
                  <Fragment key={key}>
                    <tr className="bg-white dark:bg-slate-900">
                      <td className="max-w-[200px] px-3 py-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="line-clamp-2 font-semibold text-slate-800 dark:text-slate-200">
                            {name}
                          </span>
                          {buckets.length > 0 && (
                            <span className="rounded bg-violet-100 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700 dark:bg-violet-500/20 dark:text-violet-300">
                              KIT
                            </span>
                          )}
                        </div>
                        {typeof line.sku === "string" && line.sku ? (
                          <span className="mt-0.5 block font-mono text-2xs text-slate-500">
                            SKU {line.sku}
                          </span>
                        ) : null}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">{qty}</td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {Number(line.free_qty ?? line.free_quantity ?? 0)}
                      </td>
                      <td className="px-3 py-2 text-right">{rateType}</td>
                      {showPriceColumns && (
                        <td className="px-3 py-2 text-right tabular-nums">
                          ₹{formatMoney(line.unit_price ?? 0)}
                        </td>
                      )}
                      {showPriceColumns && (
                        <td className="px-3 py-2 text-right tabular-nums">
                          {Number(line.discount_percent ?? 0) > 0
                            ? `${line.discount_percent}%`
                            : Number(line.discount_amount ?? 0) > 0
                              ? `₹${formatMoney(line.discount_amount)}`
                              : "—"}
                        </td>
                      )}
                      {showVolumeColumns && (
                        <td className="px-3 py-2 text-right tabular-nums">
                          {Number(line.gst_percent ?? 0)}%
                        </td>
                      )}
                      {showVolumeColumns && (
                        <td className="px-3 py-2 text-right font-semibold tabular-nums text-slate-800 dark:text-slate-100">
                          ₹{formatMoney(lineTotal(line))}
                        </td>
                      )}
                    </tr>
                    {buckets.map((bucket, bIdx) => {
                      const bKey =
                        bucket._id != null
                          ? String(bucket._id)
                          : `${key}-bucket-${bIdx}`;
                      return renderBucketRow(bucket, bKey);
                    })}
                  </Fragment>
                );
              })}
              {orphanBuckets.map((bucket, bIdx) => {
                const bKey =
                  bucket._id != null
                    ? String(bucket._id)
                    : `orphan-bucket-${bIdx}`;
                return renderBucketRow(bucket, bKey);
              })}
            </>
          )}
        </tbody>
      </table>
    </div>
  );
}
