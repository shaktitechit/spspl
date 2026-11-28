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

  // Check if completely zero
  const isZero = quantity === 0 && value === 0 && (!projectedQuantity || projectedQuantity === 0) && (!projectedValue || projectedValue === 0);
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
    projectedValue && projectedValue > 0
      ? Math.round((value / projectedValue) * 100)
      : undefined;

  let achBadgeColor = "";
  if (achPercent !== undefined) {
    if (achPercent >= 100) {
      achBadgeColor = "text-emerald-700 bg-emerald-100/90 dark:text-emerald-300 dark:bg-emerald-950/70 border border-emerald-300 dark:border-emerald-800";
    } else if (achPercent >= 80) {
      achBadgeColor = "text-amber-800 bg-amber-100/90 dark:text-amber-300 dark:bg-amber-950/70 border border-amber-300 dark:border-amber-800";
    } else {
      achBadgeColor = "text-rose-700 bg-rose-100/90 dark:text-rose-300 dark:bg-rose-950/70 border border-rose-300 dark:border-rose-800";
    }
  }

  // Row tinting logic
  let textColorClass = "text-slate-700 dark:text-slate-300";
  let valueColorClass = "text-slate-900 dark:text-slate-100";
  if (isGrandTotalRow) {
    textColorClass = "text-slate-200 font-semibold";
    valueColorClass = "text-emerald-300 font-bold";
  } else if (isProjectedRow) {
    textColorClass = "text-amber-800/80 dark:text-amber-300/80 italic";
    valueColorClass = "text-amber-900 dark:text-amber-200 font-semibold";
  } else if (isTotal) {
    textColorClass = "text-slate-800 dark:text-slate-200 font-bold";
    valueColorClass = "text-primary dark:text-primary font-bold";
  } else if (value > 1000000) {
    // High performance value accent
    valueColorClass = "text-emerald-700 dark:text-emerald-400 font-bold";
  }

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
          ? "bg-primary/15 ring-2 ring-primary ring-inset font-semibold text-primary dark:text-primary"
          : ""
      }`}
    >
      {viewMode === "both" && (
        <>
          <span
            className={`truncate group-hover:text-slate-700 dark:group-hover:text-slate-200 text-xs ${textColorClass}`}
            title={`Qty: ${quantity.toLocaleString("en-IN")}`}
          >
            {quantity > 0 ? quantity.toLocaleString("en-IN") : "0"}
            <span className="text-[10px] text-muted ml-0.5 font-sans">q</span>
          </span>
          <span
            className={`truncate font-medium text-right ml-1.5 ${valueColorClass}`}
            title={`Value: ₹${value.toLocaleString("en-IN")}`}
          >
            {formatINR(value)}
          </span>
        </>
      )}

      {viewMode === "value" && (
        <div className="w-full text-right truncate" title={`₹${value.toLocaleString("en-IN")}`}>
          <span className={valueColorClass}>{formatINR(value)}</span>
        </div>
      )}

      {viewMode === "quantity" && (
        <div className="w-full text-right truncate" title={`${quantity.toLocaleString("en-IN")} units`}>
          <span className={textColorClass}>{quantity.toLocaleString("en-IN")}</span>
        </div>
      )}

      {viewMode === "comparison" && (
        <div className="flex w-full items-center justify-between gap-1">
          <div className="flex flex-col truncate text-left text-[10px] leading-tight">
            <span className="text-slate-800 dark:text-slate-200 font-semibold">{formatINR(value)}</span>
            <span className="text-muted line-through text-[9px]">{formatINR(projectedValue || value)}</span>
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
