"use client";

import React from "react";
import {
  Search,
  FileSpreadsheet,
  Calendar,
  Maximize2,
  Minimize2,
  TableProperties,
  ChevronDown,
  Loader2,
} from "lucide-react";
import type {
  ProjectionMode,
  GridDensity,
  MonthColumn,
} from "../types/projectionsAchievements.types";

interface SheetToolbarProps {
  searchTerm: string;
  onSearchChange: (val: string) => void;
  selectedCity: string;
  onCityChange: (val: string) => void;
  availableCities: string[];
  selectedRep: string;
  onRepChange: (val: string) => void;
  availableReps: string[];
  selectedYear: string;
  onYearChange: (val: string) => void;
  activeMonthKey: string;
  onActiveMonthChange: (monthKey: string) => void;
  months: readonly MonthColumn[];
  projectionMode: ProjectionMode;
  onGoToProjections?: () => void;
  density: GridDensity;
  onDensityChange: (d: GridDensity) => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onExportExcel: () => void;
  isExporting?: boolean;
  totalParties: number;
  filteredParties: number;
}

export function SheetToolbar({
  searchTerm,
  onSearchChange,
  selectedCity,
  onCityChange,
  availableCities,
  selectedRep,
  onRepChange,
  availableReps,
  selectedYear,
  onYearChange,
  activeMonthKey,
  onActiveMonthChange,
  months,
  projectionMode,
  onGoToProjections,
  density,
  onDensityChange,
  isFullscreen,
  onToggleFullscreen,
  onExportExcel,
  isExporting = false,
}: SheetToolbarProps) {
  return (
    <div className="flex flex-col gap-2.5 rounded-t-xl border-x border-t border-border bg-card p-3 shadow-2xs">
      {/* Top Row: Year, Search, Quick Filters & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {/* Financial Year Selector */}
          <div className="relative inline-flex items-center">
            <Calendar className="pointer-events-none absolute left-2.5 size-3.5 text-muted" />
            <select
              value={selectedYear}
              onChange={(e) => onYearChange(e.target.value)}
              className="h-8 appearance-none rounded-lg border border-border bg-surface-muted/60 pl-8 pr-7 text-xs font-semibold text-slate-800 dark:text-slate-200 transition focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            >
              <option value="2026-2027">FY 2026-27 (Current)</option>
              <option value="2025-2026">FY 2025-26</option>
              <option value="2024-2025">FY 2024-25</option>
              <option value="2023-2024">FY 2023-24</option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-2 size-3 text-muted" />
          </div>

          {/* Active Product Group Month Filter */}
          <div className="relative inline-flex items-center">
            <span className="pointer-events-none absolute left-2.5 text-[10px] uppercase font-bold text-purple-600 dark:text-purple-400">
              PG Month:
            </span>
            <select
              value={activeMonthKey}
              onChange={(e) => onActiveMonthChange(e.target.value)}
              className="h-8 appearance-none rounded-lg border border-purple-200 dark:border-purple-800 bg-purple-50/70 dark:bg-purple-950/40 pl-20 pr-7 text-xs font-bold text-purple-900 dark:text-purple-200 transition focus:border-purple-500 focus:outline-none"
              title="Select which month's data is displayed in the Product Groups breakdown"
            >
              <option value="all">Full Financial Year (All)</option>
              {months.map((m) => (
                <option key={m.key} value={m.key}>
                  {m.label} ({m.quarter})
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2 size-3 text-purple-600 dark:text-purple-400" />
          </div>

          {/* Search Box */}
          <div className="relative min-w-[200px] sm:min-w-[240px]">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted" />
            <input
              type="text"
              placeholder="Search party, city, or sales rep..."
              value={searchTerm}
              onChange={(e) => onSearchChange(e.target.value)}
              className="h-8 w-full rounded-lg border border-border bg-surface-muted/60 pl-8 pr-3 text-xs text-slate-900 placeholder:text-muted focus:border-primary focus:bg-card focus:outline-none focus:ring-1 focus:ring-primary dark:text-slate-100"
            />
          </div>

          {/* City Filter */}
          <div className="relative inline-flex items-center">
            <select
              value={selectedCity}
              onChange={(e) => onCityChange(e.target.value)}
              className="h-8 appearance-none rounded-lg border border-border bg-surface-muted/60 pl-2.5 pr-6 text-xs text-slate-700 dark:text-slate-300 transition focus:border-primary focus:outline-none"
            >
              <option value="all">All Cities</option>
              {availableCities.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-1.5 size-3 text-muted" />
          </div>

          {/* Sales Rep Filter */}
          <div className="relative inline-flex items-center">
            <select
              value={selectedRep}
              onChange={(e) => onRepChange(e.target.value)}
              className="h-8 appearance-none rounded-lg border border-border bg-surface-muted/60 pl-2.5 pr-6 text-xs text-slate-700 dark:text-slate-300 transition focus:border-primary focus:outline-none"
            >
              <option value="all">All Sales Persons</option>
              {availableReps.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-1.5 size-3 text-muted" />
          </div>
        </div>

        {/* Right side controls: Synced Projection Mode, Density, CSV, Fullscreen */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Synced Mode Indicator (controlled in Party Projections) */}
          <button
            type="button"
            onClick={onGoToProjections}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-primary/30 bg-primary-muted/40 px-2.5 text-2xs font-semibold text-primary transition hover:bg-primary-muted/70"
            title="Report metric is locked to Party Projections mode for this Financial Year. Click to configure in Party Projections."
          >
            <span className="text-muted font-medium">Report Mode:</span>
            <span className="font-bold">
              {projectionMode === "value" ? "Value (₹) Only" : "Quantity (Qty) Only"}
            </span>
          </button>

          {/* Density Toggle */}
          <button
            type="button"
            onClick={() => onDensityChange(density === "compact" ? "standard" : "compact")}
            className="flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 text-xs font-medium text-slate-700 dark:text-slate-300 transition hover:bg-surface-muted"
            title={`Switch to ${density === "compact" ? "standard" : "compact"} row height`}
          >
            <TableProperties className="size-3.5 text-muted" />
            <span className="hidden sm:inline capitalize">{density}</span>
          </button>

          {/* Excel Export Button */}
          <button
            type="button"
            disabled={isExporting}
            onClick={onExportExcel}
            className="flex h-8 items-center gap-1.5 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 px-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300 transition hover:bg-emerald-100/80 dark:hover:bg-emerald-950/70 disabled:opacity-60"
            title="Export styled report to Excel (.xlsx)"
          >
            {isExporting ? (
              <Loader2 className="size-3.5 animate-spin text-emerald-600 dark:text-emerald-400" />
            ) : (
              <FileSpreadsheet className="size-3.5 text-emerald-600 dark:text-emerald-400" />
            )}
            <span className="hidden sm:inline">
              {isExporting ? "Exporting…" : "Export Excel"}
            </span>
          </button>

          {/* Fullscreen Toggle */}
          <button
            type="button"
            onClick={onToggleFullscreen}
            className="flex h-8 items-center justify-center rounded-lg border border-border bg-card px-2 text-slate-700 dark:text-slate-300 transition hover:bg-surface-muted"
            title={isFullscreen ? "Exit Fullscreen" : "Fullscreen Grid Mode"}
          >
            {isFullscreen ? (
              <Minimize2 className="size-3.5" />
            ) : (
              <Maximize2 className="size-3.5" />
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
