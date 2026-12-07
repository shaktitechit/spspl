"use client";

import React from "react";
import { CalendarRange, X } from "lucide-react";
import type {
  ProjectionDataType,
  ReportDateFilterPreset,
} from "../types/projectionsAchievements.types";

export const PERFORMANCE_DATE_FILTER_OPTIONS: readonly {
  id: ReportDateFilterPreset;
  label: string;
}[] = [
  { id: "all", label: "Full FY (All)" },
  { id: "today", label: "Today" },
  { id: "yesterday", label: "Yesterday" },
  { id: "last_week", label: "Last 7 Days" },
  { id: "this_month", label: "This Month" },
  { id: "last_month", label: "Last Month" },
  { id: "custom", label: "Custom Range" },
];

function toYmd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/**
 * Resolves a date filter preset and optional custom dates into `YYYY-MM-DD`
 * `dateFrom` / `dateTo` bounds for the performance report APIs.
 */
export function resolveDateFilterBounds(
  preset: ReportDateFilterPreset,
  customFrom: string,
  customTo: string,
): { dateFrom?: string; dateTo?: string } {
  if (preset === "all") return {};

  const now = new Date();
  if (preset === "today") {
    const ymd = toYmd(now);
    return { dateFrom: ymd, dateTo: ymd };
  }
  if (preset === "yesterday") {
    const y = new Date(now);
    y.setDate(y.getDate() - 1);
    const ymd = toYmd(y);
    return { dateFrom: ymd, dateTo: ymd };
  }
  if (preset === "last_week") {
    const start = new Date(now);
    start.setDate(start.getDate() - 6);
    return { dateFrom: toYmd(start), dateTo: toYmd(now) };
  }
  if (preset === "this_month") {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    return { dateFrom: toYmd(start), dateTo: toYmd(now) };
  }
  if (preset === "last_month") {
    const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const end = new Date(now.getFullYear(), now.getMonth(), 0);
    return { dateFrom: toYmd(start), dateTo: toYmd(end) };
  }

  return {
    dateFrom: customFrom || undefined,
    dateTo: customTo || undefined,
  };
}

/**
 * Returns a human-readable label for the active date filter and date basis
 * (`Order Date` for Approved, `Billing Date` for Billed).
 */
export function formatDateFilterSummary(
  preset: ReportDateFilterPreset,
  customFrom: string,
  customTo: string,
  dataType: ProjectionDataType,
): string | undefined {
  if (preset === "all") return undefined;
  const dateBasis = dataType === "billed" ? "Billing Date" : "Order Date";
  if (preset === "custom") {
    if (!customFrom && !customTo) return undefined;
    if (customFrom && customTo) return `${dateBasis}: ${customFrom} to ${customTo}`;
    if (customFrom) return `${dateBasis}: From ${customFrom}`;
    return `${dateBasis}: Up to ${customTo}`;
  }
  const opt = PERFORMANCE_DATE_FILTER_OPTIONS.find((o) => o.id === preset);
  return `${dateBasis}: ${opt?.label ?? preset}`;
}

function getFyDateBounds(financialYear?: string): { min?: string; max?: string } {
  if (!financialYear) return {};
  const match = financialYear.match(/^(\d{4})-(\d{4})$/);
  if (!match) return {};
  return {
    min: `${match[1]}-04-01`,
    max: `${match[2]}-03-31`,
  };
}

interface PerformanceDateFilterProps {
  dateFilter: ReportDateFilterPreset;
  onDateFilterChange: (preset: ReportDateFilterPreset) => void;
  customDateFrom: string;
  onCustomDateFromChange: (val: string) => void;
  customDateTo: string;
  onCustomDateToChange: (val: string) => void;
  dataType: ProjectionDataType;
  financialYear?: string;
}

export function PerformanceDateFilter({
  dateFilter,
  onDateFilterChange,
  customDateFrom,
  onCustomDateFromChange,
  customDateTo,
  onCustomDateToChange,
  dataType,
  financialYear,
}: PerformanceDateFilterProps) {
  const dateBasisLabel = dataType === "billed" ? "Billing Date" : "Order Date";
  const fyBounds = getFyDateBounds(financialYear);
  const isActive = dateFilter !== "all";

  const handleReset = () => {
    onDateFilterChange("all");
    onCustomDateFromChange("");
    onCustomDateToChange("");
  };

  return (
    <div className="inline-flex flex-wrap items-center gap-1.5">
      <div
        className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2 text-xs transition ${
          isActive
            ? "border-indigo-300 bg-indigo-50/80 text-indigo-900 dark:border-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-100"
            : "border-border bg-surface-muted/60 text-slate-700 dark:text-slate-300"
        }`}
        title={`Filter achievements by ${dateBasisLabel} (${
          dataType === "billed" ? "Billed data type" : "Approved data type"
        })`}
      >
        <CalendarRange className="size-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" />
        <span className="rounded bg-indigo-100/90 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700 dark:bg-indigo-900/70 dark:text-indigo-200">
          {dateBasisLabel}
        </span>
        <select
          value={dateFilter}
          onChange={(e) =>
            onDateFilterChange(e.target.value as ReportDateFilterPreset)
          }
          aria-label={`Filter by ${dateBasisLabel}`}
          className="h-full bg-transparent pr-1 text-xs font-medium text-slate-800 focus:outline-none dark:text-slate-100"
        >
          {PERFORMANCE_DATE_FILTER_OPTIONS.map((opt) => (
            <option key={opt.id} value={opt.id} className="bg-card text-slate-900 dark:text-slate-100">
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {dateFilter === "custom" && (
        <div className="inline-flex items-center gap-1">
          <input
            type="date"
            value={customDateFrom}
            min={fyBounds.min}
            max={customDateTo || fyBounds.max}
            onChange={(e) => onCustomDateFromChange(e.target.value)}
            aria-label={`${dateBasisLabel} From`}
            className="h-8 rounded-lg border border-border bg-surface-muted/60 px-2 text-xs text-slate-800 focus:border-primary focus:outline-none dark:text-slate-200"
          />
          <span className="text-[11px] text-muted">to</span>
          <input
            type="date"
            value={customDateTo}
            min={customDateFrom || fyBounds.min}
            max={fyBounds.max}
            onChange={(e) => onCustomDateToChange(e.target.value)}
            aria-label={`${dateBasisLabel} To`}
            className="h-8 rounded-lg border border-border bg-surface-muted/60 px-2 text-xs text-slate-800 focus:border-primary focus:outline-none dark:text-slate-200"
          />
        </div>
      )}

      {isActive && (
        <button
          type="button"
          onClick={handleReset}
          className="flex h-8 items-center justify-center rounded-lg border border-indigo-200 bg-card px-1.5 text-indigo-600 transition hover:bg-indigo-50 dark:border-indigo-800 dark:text-indigo-400 dark:hover:bg-indigo-950/50"
          title={`Clear ${dateBasisLabel} filter`}
          aria-label={`Clear ${dateBasisLabel} filter`}
        >
          <X className="size-3.5" />
        </button>
      )}
    </div>
  );
}
