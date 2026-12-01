"use client";

import React, { useState, useEffect, useRef } from "react";
import type {
  CellMetric,
  ProjectionMode,
  GridDensity,
} from "../types/projectionsAchievements.types";
import { formatINR } from "../components/SheetCell";

interface ProjectionsPlannerCellProps {
  metric: CellMetric;
  projectionMode: ProjectionMode;
  density: GridDensity;
  isTotal?: boolean;
  isSelected?: boolean;
  isEditing?: boolean;
  isDirty?: boolean;
  draftValue?: number;
  disabled?: boolean;
  onDraftChange?: (newAmount: number) => void;
  onClick?: () => void;
}

export function ProjectionsPlannerCell({
  metric,
  projectionMode,
  density,
  isTotal = false,
  isSelected = false,
  isEditing = false,
  isDirty = false,
  draftValue,
  disabled = false,
  onDraftChange,
  onClick,
}: ProjectionsPlannerCellProps) {
  const isCompact = density === "compact";
  const activeSavedValue =
    projectionMode === "value" ? metric.value : metric.quantity;
  const currentNumericValue =
    isEditing && draftValue !== undefined ? draftValue : activeSavedValue;

  const [inputText, setInputText] = useState<string>(
    currentNumericValue === 0 ? "" : String(currentNumericValue),
  );
  const isFocusedRef = useRef(false);

  // Sync displayed input text when entering edit mode or when external draft/saved value resets
  useEffect(() => {
    if (!isFocusedRef.current) {
      setInputText(currentNumericValue === 0 ? "" : String(currentNumericValue));
    }
  }, [currentNumericValue, isEditing, projectionMode]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    if (raw === "") {
      setInputText("");
      onDraftChange?.(0);
      return;
    }

    const parsed = projectionMode === "quantity" ? parseInt(raw, 10) : parseFloat(raw);
    if (!Number.isNaN(parsed) && parsed >= 0) {
      setInputText(raw);
      onDraftChange?.(parsed);
    }
  };

  const handleBlur = () => {
    isFocusedRef.current = false;
    const trimmed = inputText.trim();
    if (trimmed === "") {
      setInputText("");
      onDraftChange?.(0);
      return;
    }
    const parsed =
      projectionMode === "quantity" ? parseInt(trimmed, 10) : parseFloat(trimmed);
    if (!Number.isNaN(parsed) && parsed >= 0) {
      setInputText(parsed === 0 ? "" : String(parsed));
      onDraftChange?.(parsed);
    } else {
      setInputText(currentNumericValue === 0 ? "" : String(currentNumericValue));
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "-" || e.key === "e" || e.key === "E") {
      e.preventDefault();
    }
  };

  if (isEditing && !isTotal) {
    return (
      <div
        onClick={onClick}
        className={`flex w-full items-center px-1.5 transition-colors ${
          isCompact ? "h-7" : "h-9"
        } ${
          isDirty
            ? "bg-amber-50/80 dark:bg-amber-950/30"
            : isSelected
              ? "bg-primary/10"
              : "bg-card"
        }`}
      >
        <div className="relative flex w-full items-center">
          {projectionMode === "value" && (
            <span className="pointer-events-none absolute left-1.5 text-[10px] font-mono text-muted select-none">
              ₹
            </span>
          )}
          <input
            type="number"
            min="0"
            step={projectionMode === "quantity" ? "1" : "any"}
            disabled={disabled}
            value={inputText}
            onFocus={(e) => {
              isFocusedRef.current = true;
              e.target.select();
            }}
            onChange={handleChange}
            onBlur={handleBlur}
            onKeyDown={handleKeyDown}
            className={`h-6 w-full rounded border bg-background font-mono text-xs font-semibold text-right text-slate-900 transition focus:outline-none focus:ring-1 dark:text-slate-100 disabled:opacity-60 ${
              projectionMode === "value" ? "pl-4 pr-1.5" : "pl-1.5 pr-6"
            } ${
              isDirty
                ? "border-amber-400 focus:border-amber-500 focus:ring-amber-400 dark:border-amber-600"
                : "border-primary/40 focus:border-primary focus:ring-primary"
            }`}
            title={
              projectionMode === "value"
                ? `Target Value in ₹ (Saved: ${formatINR(metric.value)})`
                : `Target Quantity (Saved: ${metric.quantity.toLocaleString("en-IN")} units)`
            }
            placeholder="0"
          />
          {projectionMode === "quantity" && (
            <span className="pointer-events-none absolute right-1.5 text-[9px] font-sans text-muted select-none">
              qty
            </span>
          )}
        </div>
      </div>
    );
  }

  const displayVal =
    projectionMode === "value" ? metric.value : metric.quantity;
  const isZeroNonTotal = !isTotal && displayVal === 0;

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
      className={`group relative flex w-full cursor-pointer select-none items-center justify-end px-2.5 font-mono text-xs transition-colors hover:bg-primary-muted/50 ${
        isCompact ? "h-7 text-[11px]" : "h-9 text-xs"
      } ${
        isTotal
          ? "bg-slate-50/90 dark:bg-slate-900/70 font-semibold text-slate-900 dark:text-slate-100"
          : isZeroNonTotal
            ? "text-slate-300 dark:text-slate-600"
            : "text-slate-700 dark:text-slate-300"
      } ${
        isSelected
          ? "bg-primary/15 ring-2 ring-primary ring-inset font-semibold text-primary dark:text-primary"
          : ""
      }`}
    >
      {projectionMode === "value" ? (
        <div
          className="w-full text-right truncate"
          title={`Projected Value: ₹${metric.value.toLocaleString("en-IN")}`}
        >
          {isZeroNonTotal ? (
            <span className="block text-center">—</span>
          ) : (
            <span className={isTotal ? "font-bold text-primary" : ""}>
              {formatINR(metric.value)}
            </span>
          )}
        </div>
      ) : (
        <div
          className="w-full text-right truncate"
          title={`Projected Qty: ${metric.quantity.toLocaleString("en-IN")} units`}
        >
          {isZeroNonTotal ? (
            <span className="block text-center">—</span>
          ) : (
            <span className={isTotal ? "font-bold text-primary" : ""}>
              {metric.quantity.toLocaleString("en-IN")}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
