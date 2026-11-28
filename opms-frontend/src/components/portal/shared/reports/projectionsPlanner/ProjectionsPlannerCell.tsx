"use client";

import React, { useState, useEffect } from "react";
import type {
  CellMetric,
  MetricViewMode,
  GridDensity,
} from "../types/projectionsAchievements.types";
import { formatINR } from "../components/SheetCell";

interface ProjectionsPlannerCellProps {
  metric: CellMetric;
  viewMode: MetricViewMode;
  density: GridDensity;
  isTotal?: boolean;
  isSelected?: boolean;
  isEditMode?: boolean;
  onUpdateMetric?: (newQty: number, newValue: number) => void;
  onClick?: () => void;
}

export function ProjectionsPlannerCell({
  metric,
  viewMode,
  density,
  isTotal = false,
  isSelected = false,
  isEditMode = false,
  onUpdateMetric,
  onClick,
}: ProjectionsPlannerCellProps) {
  const isCompact = density === "compact";
  const [localQty, setLocalQty] = useState(String(metric.quantity));
  const [localValue, setLocalValue] = useState(String(metric.value));

  useEffect(() => {
    setLocalQty(String(metric.quantity));
    setLocalValue(String(metric.value));
  }, [metric.quantity, metric.value]);

  // Unit rate calculation for smart auto-adjusting when quantity is edited
  const unitRate = metric.quantity > 0 ? metric.value / metric.quantity : 1500;

  const handleQtyBlur = () => {
    const parsedQty = parseInt(localQty, 10);
    if (!isNaN(parsedQty) && parsedQty >= 0) {
      // If value is still corresponding to previous qty, recalculate value
      const autoVal = Math.round(parsedQty * unitRate);
      setLocalValue(String(autoVal));
      onUpdateMetric?.(parsedQty, autoVal);
    } else {
      setLocalQty(String(metric.quantity));
    }
  };

  const handleValueBlur = () => {
    const parsedVal = parseInt(localValue, 10);
    const parsedQty = parseInt(localQty, 10);
    const validQty = !isNaN(parsedQty) && parsedQty >= 0 ? parsedQty : metric.quantity;

    if (!isNaN(parsedVal) && parsedVal >= 0) {
      onUpdateMetric?.(validQty, parsedVal);
    } else {
      setLocalValue(String(metric.value));
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      (e.target as HTMLInputElement).blur();
    }
  };

  if (isEditMode && !isTotal) {
    return (
      <div
        onClick={onClick}
        className={`flex w-full items-center justify-between gap-1 px-1 transition-colors ${
          isCompact ? "h-7" : "h-9"
        } ${isSelected ? "bg-primary/20 ring-2 ring-primary ring-inset" : "bg-card"}`}
      >
        {/* Quantity Input */}
        {(viewMode === "both" || viewMode === "quantity" || viewMode === "comparison") && (
          <div className="relative flex items-center">
            <input
              type="number"
              min="0"
              value={localQty}
              onChange={(e) => setLocalQty(e.target.value)}
              onBlur={handleQtyBlur}
              onKeyDown={handleKeyDown}
              className="h-6 w-12 rounded border border-primary/40 bg-background px-1 text-right font-mono text-xs font-semibold text-slate-900 focus:border-primary focus:outline-none dark:text-slate-100"
              title="Target Quantity"
              placeholder="Qty"
            />
            <span className="ml-0.5 text-[9px] text-muted font-sans select-none">q</span>
          </div>
        )}

        {/* Separator */}
        {viewMode === "both" && <span className="text-muted/40 text-[10px]">/</span>}

        {/* Value Input */}
        {(viewMode === "both" || viewMode === "value" || viewMode === "comparison") && (
          <div className="relative flex items-center">
            <span className="mr-0.5 text-[10px] text-muted font-mono select-none">₹</span>
            <input
              type="number"
              min="0"
              value={localValue}
              onChange={(e) => setLocalValue(e.target.value)}
              onBlur={handleValueBlur}
              onKeyDown={handleKeyDown}
              className={`h-6 rounded border border-primary/40 bg-background px-1 text-right font-mono text-xs font-semibold text-slate-900 focus:border-primary focus:outline-none dark:text-slate-100 ${
                viewMode === "value" ? "w-24" : "w-16"
              }`}
              title={`Target Value in ₹ (Current: ${formatINR(metric.value)})`}
              placeholder="Value"
            />
          </div>
        )}
      </div>
    );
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
      className={`group relative flex w-full cursor-pointer select-none items-center justify-between px-2 font-mono text-xs transition-colors hover:bg-primary-muted/50 ${
        isCompact ? "h-7 text-[11px]" : "h-9 text-xs"
      } ${
        isTotal
          ? "bg-slate-50/90 dark:bg-slate-900/70 font-semibold text-slate-900 dark:text-slate-100"
          : "text-slate-700 dark:text-slate-300"
      } ${
        isSelected
          ? "bg-primary/15 ring-2 ring-primary ring-inset font-semibold text-primary dark:text-primary"
          : ""
      }`}
    >
      {viewMode === "both" && (
        <>
          <span
            className="truncate text-slate-500 dark:text-slate-400 group-hover:text-slate-800 dark:group-hover:text-slate-200"
            title={`Projected Qty: ${metric.quantity.toLocaleString("en-IN")}`}
          >
            {metric.quantity.toLocaleString("en-IN")}
            <span className="text-[10px] text-muted ml-0.5 font-sans">q</span>
          </span>
          <span
            className={`truncate font-medium text-right ml-1.5 ${
              isTotal ? "text-primary dark:text-primary font-bold" : "text-slate-800 dark:text-slate-200"
            }`}
            title={`Projected Value: ${formatINR(metric.value)}`}
          >
            {formatINR(metric.value)}
          </span>
        </>
      )}

      {viewMode === "value" && (
        <div className="w-full text-right truncate" title={formatINR(metric.value)}>
          <span className={isTotal ? "font-bold text-primary" : ""}>
            {formatINR(metric.value)}
          </span>
        </div>
      )}

      {viewMode === "quantity" && (
        <div className="w-full text-right truncate" title={`${metric.quantity} units`}>
          <span>{metric.quantity.toLocaleString("en-IN")}</span>
        </div>
      )}

      {viewMode === "comparison" && (
        <div className="flex w-full items-center justify-between text-[11px]">
          <span className="text-muted">{metric.quantity}q</span>
          <span className="font-bold text-primary">{formatINR(metric.value)}</span>
        </div>
      )}
    </div>
  );
}
