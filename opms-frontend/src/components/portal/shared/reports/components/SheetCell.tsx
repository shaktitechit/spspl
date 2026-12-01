"use client";

import React from "react";
import type {
  CellMetric,
  MetricViewMode,
  GridDensity,
} from "../types/projectionsAchievements.types";

interface SheetCellProps {
  metric?: CellMetric;
  viewMode: MetricViewMode;
  density: GridDensity;
  isTotal?: boolean;
  isGrandTotalRow?: boolean;
  isProjectedRow?: boolean;
  isSelected?: boolean;
  onClick?: () => void;
}

export function formatINR(val: number): string {
  if (val >= 10000000) {
    return `₹${(val / 10000000).toFixed(2)}Cr`;
  }
  if (val >= 100000) {
    return `₹${(val / 100000).toFixed(2)}L`;
  }
  if (val >= 1000) {
    return `₹${(val / 1000).toFixed(1)}k`;
  }
  return `₹${val.toLocaleString("en-IN")}`;
}

function getProjectionTextClass(
  actual: number,
  projected: number | undefined,
  opts: {
    isTotal: boolean;
    isGrandTotalRow: boolean;
    isProjectedRow: boolean;
    fallbackClass: string;
  },
): string {
  if (opts.isProjectedRow) return opts.fallbackClass;
  if (projected == null || projected <= 0) return opts.fallbackClass;

  const achieved = actual >= projected;
  const weight = opts.isGrandTotalRow || opts.isTotal ? "font-bold" : "font-semibold";

  if (opts.isGrandTotalRow) {
    return achieved ? `text-emerald-400 ${weight}` : `text-rose-400 ${weight}`;
  }
  return achieved
    ? `text-emerald-600 dark:text-emerald-400 ${weight}`
    : `text-rose-600 dark:text-rose-400 ${weight}`;
}

export function SheetCell({
  metric,
  viewMode,
  density,
  isTotal = false,
  isGrandTotalRow = false,
  isProjectedRow = false,
  isSelected = false,
  onClick,
}: SheetCellProps) {
  if (!metric) {
    return (
      <div
        onClick={onClick}
        className={`flex items-center justify-center font-mono text-xs ${
          isGrandTotalRow ? "text-slate-400" : "text-slate-300 dark:text-slate-600"
        } select-none transition-colors ${
          density === "compact" ? "h-7" : "h-9"
        } ${isSelected ? "bg-primary/10 ring-2 ring-primary ring-inset" : ""}`}
      >
        —
      </div>
    );
  }

  const { quantity, value, projectedQuantity, projectedValue } = metric;
  const isCompact = density === "compact";

  const hasValueTarget = !isProjectedRow && Boolean(projectedValue && projectedValue > 0);
  const hasQtyTarget = !isProjectedRow && Boolean(projectedQuantity && projectedQuantity > 0);

  // Only treat as empty "—" when both actual AND its projection target are zero
  const isZero =
    viewMode === "value"
      ? value === 0 && !hasValueTarget
      : viewMode === "quantity"
        ? quantity === 0 && !hasQtyTarget
        : quantity === 0 &&
          value === 0 &&
          (!projectedQuantity || projectedQuantity === 0) &&
          (!projectedValue || projectedValue === 0);

  if (isZero) {
    return (
      <div
        onClick={onClick}
        className={`flex items-center justify-center font-mono text-xs ${
          isGrandTotalRow ? "text-slate-400" : "text-slate-300 dark:text-slate-600"
        } select-none transition-colors ${
          density === "compact" ? "h-7" : "h-9"
        } ${isSelected ? "bg-primary/10 ring-2 ring-primary ring-inset" : ""}`}
      >
        —
      </div>
    );
  }

  // Achievement % based on value or quantity
  const achPercent =
    viewMode === "quantity"
      ? projectedQuantity && projectedQuantity > 0
        ? Math.round((quantity / projectedQuantity) * 100)
        : undefined
      : projectedValue && projectedValue > 0
        ? Math.round((value / projectedValue) * 100)
        : undefined;

  let achBadgeColor = "";
  if (achPercent !== undefined) {
    if (achPercent >= 100) {
      achBadgeColor =
        "text-emerald-700 bg-emerald-100/90 dark:text-emerald-300 dark:bg-emerald-950/70 border border-emerald-300 dark:border-emerald-800";
    } else {
      achBadgeColor =
        "text-rose-700 bg-rose-100/90 dark:text-rose-300 dark:bg-rose-950/70 border border-rose-300 dark:border-rose-800";
    }
  }

  // Base neutral tinting logic (when no projection target is set or on projected rows)
  let baseQtyClass = "text-slate-700 dark:text-slate-300";
  let baseValueClass = "text-slate-900 dark:text-slate-100";
  if (isGrandTotalRow) {
    baseQtyClass = "text-slate-200 font-semibold";
    baseValueClass = "text-slate-100 font-bold";
  } else if (isProjectedRow) {
    baseQtyClass = "text-amber-800/80 dark:text-amber-300/80 italic";
    baseValueClass = "text-amber-900 dark:text-amber-200 font-semibold";
  } else if (isTotal) {
    baseQtyClass = "text-slate-800 dark:text-slate-200 font-bold";
    baseValueClass = "text-primary dark:text-primary font-bold";
  }

  // Apply green (achieved projection) / red (not achieved) when projection target exists
  const qtyColorClass = getProjectionTextClass(quantity, projectedQuantity, {
    isTotal,
    isGrandTotalRow,
    isProjectedRow,
    fallbackClass: baseQtyClass,
  });

  const valueColorClass = getProjectionTextClass(value, projectedValue, {
    isTotal,
    isGrandTotalRow,
    isProjectedRow,
    fallbackClass: baseValueClass,
  });

  const valueTooltip = hasValueTarget
    ? `₹${value.toLocaleString("en-IN")} / Target: ₹${(projectedValue || 0).toLocaleString("en-IN")} (${Math.round((value / (projectedValue || 1)) * 100)}% — ${value >= (projectedValue || 0) ? "Achieved" : "Not Achieved"})`
    : `₹${value.toLocaleString("en-IN")}`;

  const qtyTooltip = hasQtyTarget
    ? `${quantity.toLocaleString("en-IN")} units / Target: ${(projectedQuantity || 0).toLocaleString("en-IN")} units (${Math.round((quantity / (projectedQuantity || 1)) * 100)}% — ${quantity >= (projectedQuantity || 0) ? "Achieved" : "Not Achieved"})`
    : `${quantity.toLocaleString("en-IN")} units`;

  return (
    <div
      onClick={onClick}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          onClick?.();
        }
      }}
      className={`group relative flex w-full cursor-pointer select-none items-center justify-between px-2 font-mono text-xs transition-colors hover:bg-primary-muted/40 ${
        isCompact ? "h-7 text-[11px]" : "h-9 text-xs"
      } ${
        isSelected
          ? "bg-primary/15 ring-2 ring-primary ring-inset font-semibold"
          : ""
      }`}
    >
      {viewMode === "both" && (
        <>
          <span
            className={`truncate text-xs ${qtyColorClass}`}
            title={`Qty: ${qtyTooltip}`}
          >
            {quantity > 0 ? quantity.toLocaleString("en-IN") : "0"}
            <span className="text-[10px] text-muted ml-0.5 font-sans">q</span>
          </span>
          <span
            className={`truncate font-medium text-right ml-1.5 ${valueColorClass}`}
            title={`Value: ${valueTooltip}`}
          >
            {formatINR(value)}
          </span>
        </>
      )}

      {viewMode === "value" && (
        <div className="w-full text-right truncate" title={valueTooltip}>
          <span className={valueColorClass}>{formatINR(value)}</span>
        </div>
      )}

      {viewMode === "quantity" && (
        <div className="w-full text-right truncate" title={qtyTooltip}>
          <span className={qtyColorClass}>{quantity.toLocaleString("en-IN")}</span>
        </div>
      )}

      {viewMode === "comparison" && (
        <div className="flex w-full items-center justify-between gap-1">
          <div className="flex flex-col truncate text-left text-[10px] leading-tight">
            <span className={valueColorClass}>{formatINR(value)}</span>
            <span className="text-muted line-through text-[9px]">
              {formatINR(projectedValue || value)}
            </span>
          </div>
          {achPercent !== undefined ? (
            <span
              className={`shrink-0 rounded px-1 py-0.2 text-[9px] font-bold ${achBadgeColor}`}
              title={`Target: ${formatINR(projectedValue || 0)} (${achPercent}% achieved)`}
            >
              {achPercent}%
            </span>
          ) : (
            <span className="text-muted text-[10px]">—</span>
          )}
        </div>
      )}
    </div>
  );
}
