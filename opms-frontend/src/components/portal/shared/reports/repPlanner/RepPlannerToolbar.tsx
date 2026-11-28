"use client";

import React from "react";
import {
  Search,
  Calendar,
  Maximize2,
  Minimize2,
  TableProperties,
  Download,
  Edit3,
  Check,
  ChevronDown,
  RotateCcw,
} from "lucide-react";
import type {
  MetricViewMode,
  GridDensity,
} from "../types/projectionsAchievements.types";

interface RepPlannerToolbarProps {
  searchTerm: string;
  onSearchChange: (val: string) => void;
  selectedYear: string;
  onYearChange: (val: string) => void;
  viewMode: MetricViewMode;
  onViewModeChange: (mode: MetricViewMode) => void;
  density: GridDensity;
  onDensityChange: (d: GridDensity) => void;
  isEditMode: boolean;
  onToggleEditMode: () => void;
  onResetDefaults: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onExportCSV: () => void;
  hasModifications?: boolean;
  featuredPgFilter?: "all" | "featured";
  onFeaturedPgFilterChange?: (val: "all" | "featured") => void;
}

export function RepPlannerToolbar({
  searchTerm,
  onSearchChange,
  selectedYear,
  onYearChange,
  viewMode,
  onViewModeChange,
  density,
  onDensityChange,
  isEditMode,
  onToggleEditMode,
  onResetDefaults,
  isFullscreen,
  onToggleFullscreen,
  onExportCSV,
  hasModifications = false,
  featuredPgFilter = "all",
  onFeaturedPgFilterChange,
}: RepPlannerToolbarProps) {
  return (
    <div className="flex flex-col gap-2.5 rounded-t-xl border-x border-t border-border bg-card p-3 shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {/* Target Planning Financial Year */}
          <div className="relative inline-flex items-center">
            <Calendar className="pointer-events-none absolute left-2.5 size-3.5 text-muted" />
            <select
              value={selectedYear}
              onChange={(e) => onYearChange(e.target.value)}
              className="h-8 appearance-none rounded-lg border border-border bg-surface-muted/60 pl-8 pr-7 text-xs font-semibold text-slate-800 dark:text-slate-200 transition focus:border-primary focus:outline-none"
            >
              <option value="2026-2027">Target FY 2026-27 (Upcoming)</option>
              <option value="2025-2026">Target FY 2025-26</option>
            </select>
            <ChevronDown className="pointer-events-none absolute right-2 size-3 text-muted" />
          </div>

          {/* Search Sales Person */}
          <div className="relative min-w-[210px] sm:min-w-[260px]">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted" />
            <input
              type="text"
              placeholder="Filter by sales representative..."
              value={searchTerm}
              onChange={(e) => onSearchChange(e.target.value)}
              className="h-8 w-full rounded-lg border border-border bg-surface-muted/60 pl-8 pr-3 text-xs text-slate-900 placeholder:text-muted focus:border-primary focus:bg-card focus:outline-none focus:ring-1 focus:ring-primary dark:text-slate-100"
            />
          </div>

          {/* Featured Product Groups Filter */}
          {onFeaturedPgFilterChange && (
            <div className="relative inline-flex items-center">
              <select
                value={featuredPgFilter}
                onChange={(e) => onFeaturedPgFilterChange(e.target.value as any)}
                className="h-8 appearance-none rounded-lg border border-purple-300 dark:border-purple-700 bg-purple-50/70 dark:bg-purple-950/40 pl-2.5 pr-6 text-xs font-semibold text-purple-900 dark:text-purple-200 transition focus:border-purple-500 focus:outline-none"
                title="Filter product group columns"
              >
                <option value="all">Groups: All PGs</option>
                <option value="featured">⭐ Featured PGs Only</option>
              </select>
              <ChevronDown className="pointer-events-none absolute right-1.5 size-3 text-purple-600 dark:text-purple-400" />
            </div>
          )}

          {/* Edit Projections Mode Button */}
          <button
            type="button"
            onClick={onToggleEditMode}
            className={`flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-bold transition shadow-xs ${
              isEditMode
                ? "bg-emerald-600 text-white hover:bg-emerald-700 ring-2 ring-emerald-400"
                : "bg-purple-600 text-white hover:bg-purple-700"
            }`}
          >
            {isEditMode ? (
              <>
                <Check className="size-3.5" />
                <span>Done Editing</span>
              </>
            ) : (
              <>
                <Edit3 className="size-3.5" />
                <span>Edit Rep Targets</span>
              </>
            )}
          </button>

          {/* Reset Changes if modified */}
          {hasModifications && (
            <button
              type="button"
              onClick={onResetDefaults}
              className="flex items-center gap-1 h-8 px-2.5 rounded-lg border border-border bg-surface-muted/60 text-xs text-muted hover:text-slate-900 dark:hover:text-slate-100 transition"
              title="Reset planner values to defaults"
            >
              <RotateCcw className="size-3" />
              <span>Reset</span>
            </button>
          )}
        </div>

        {/* Right Tools: View Mode, Density, CSV, Fullscreen */}
        <div className="flex flex-wrap items-center gap-2">
          {/* View Mode Toggle: Qty & Value vs Value Only vs Qty Only */}
          <div className="inline-flex rounded-lg border border-border bg-surface-muted/50 p-0.5">
            <button
              type="button"
              onClick={() => onViewModeChange("both")}
              className={`rounded-md px-2 py-1 text-2xs font-semibold transition ${
                viewMode === "both"
                  ? "bg-card text-primary shadow-xs font-bold"
                  : "text-muted hover:text-slate-900 dark:hover:text-slate-100"
              }`}
            >
              Qty &amp; Value
            </button>
            <button
              type="button"
              onClick={() => onViewModeChange("value")}
              className={`rounded-md px-2 py-1 text-2xs font-semibold transition ${
                viewMode === "value"
                  ? "bg-card text-primary shadow-xs font-bold"
                  : "text-muted hover:text-slate-900 dark:hover:text-slate-100"
              }`}
            >
              Value (₹)
            </button>
            <button
              type="button"
              onClick={() => onViewModeChange("quantity")}
              className={`rounded-md px-2 py-1 text-2xs font-semibold transition ${
                viewMode === "quantity"
                  ? "bg-card text-primary shadow-xs font-bold"
                  : "text-muted hover:text-slate-900 dark:hover:text-slate-100"
              }`}
            >
              Qty Only
            </button>
          </div>

          {/* Density Switcher */}
          <button
            type="button"
            onClick={() =>
              onDensityChange(density === "compact" ? "standard" : "compact")
            }
            className="flex h-8 items-center gap-1 rounded-lg border border-border bg-card px-2 text-xs font-medium text-slate-700 hover:bg-surface-muted dark:text-slate-300"
            title={`Toggle table row density (current: ${density})`}
          >
            <TableProperties className="size-3.5 text-muted" />
            <span className="capitalize">{density}</span>
          </button>

          {/* Export to CSV */}
          <button
            type="button"
            onClick={onExportCSV}
            className="flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 text-xs font-medium text-slate-700 transition hover:bg-surface-muted dark:text-slate-300"
            title="Export Rep Projections Matrix to CSV"
          >
            <Download className="size-3.5 text-muted" />
            <span className="hidden sm:inline">Export CSV</span>
          </button>

          {/* Fullscreen Toggle */}
          <button
            type="button"
            onClick={onToggleFullscreen}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-card text-slate-700 transition hover:bg-surface-muted dark:text-slate-300"
            title={isFullscreen ? "Exit Fullscreen" : "Fullscreen Spread"}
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
