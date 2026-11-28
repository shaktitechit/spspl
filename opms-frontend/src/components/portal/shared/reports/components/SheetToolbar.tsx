"use client";

import React from "react";
import {
  Search,
  Filter,
  Download,
  Calendar,
  Maximize2,
  Minimize2,
  TableProperties,
  Layers,
  ChevronDown,
  Sparkles,
} from "lucide-react";
import type {
  MetricViewMode,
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
  viewMode: MetricViewMode;
  onViewModeChange: (mode: MetricViewMode) => void;
  density: GridDensity;
  onDensityChange: (d: GridDensity) => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onExportCSV: () => void;
  totalParties: number;
  filteredParties: number;
  featuredPartyFilter?: "all" | "featured" | "non_featured";
  onFeaturedPartyFilterChange?: (val: "all" | "featured" | "non_featured") => void;
  featuredPgFilter?: "all" | "featured";
  onFeaturedPgFilterChange?: (val: "all" | "featured") => void;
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
  viewMode,
  onViewModeChange,
  density,
  onDensityChange,
  isFullscreen,
  onToggleFullscreen,
  onExportCSV,
  totalParties,
  filteredParties,
  featuredPartyFilter = "all",
  onFeaturedPartyFilterChange,
  featuredPgFilter = "all",
  onFeaturedPgFilterChange,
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

          {/* Featured Party Scope Filter */}
          {onFeaturedPartyFilterChange && (
            <div className="relative inline-flex items-center">
              <select
                value={featuredPartyFilter}
                onChange={(e) => onFeaturedPartyFilterChange(e.target.value as any)}
                className="h-8 appearance-none rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50/70 dark:bg-amber-950/40 pl-2.5 pr-6 text-xs font-semibold text-amber-900 dark:text-amber-200 transition focus:border-amber-500 focus:outline-none"
                title="Filter by featured status of parties"
              >
                <option value="all">Parties: All</option>
                <option value="featured">⭐ Featured Parties Only</option>
                <option value="non_featured">Non-Featured Parties</option>
              </select>
              <ChevronDown className="pointer-events-none absolute right-1.5 size-3 text-amber-600 dark:text-amber-400" />
            </div>
          )}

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
        </div>

        {/* Right side controls: Metric View, Density, CSV, Fullscreen */}
        <div className="flex flex-wrap items-center gap-2">
          {/* View Mode Toggle */}
          <div className="inline-flex rounded-lg border border-border bg-surface-muted/60 p-0.5">
            <button
              type="button"
              onClick={() => onViewModeChange("both")}
              className={`rounded-md px-2.5 py-1 text-2xs font-semibold transition ${
                viewMode === "both"
                  ? "bg-card text-primary shadow-2xs"
                  : "text-muted hover:text-slate-800 dark:hover:text-slate-200"
              }`}
              title="Show both Quantity and Sale Value"
            >
              Qty &amp; Value
            </button>
            <button
              type="button"
              onClick={() => onViewModeChange("value")}
              className={`rounded-md px-2 py-1 text-2xs font-semibold transition ${
                viewMode === "value"
                  ? "bg-card text-primary shadow-2xs"
                  : "text-muted hover:text-slate-800 dark:hover:text-slate-200"
              }`}
              title="Show Value only"
            >
              Value (₹)
            </button>
            <button
              type="button"
              onClick={() => onViewModeChange("quantity")}
              className={`rounded-md px-2 py-1 text-2xs font-semibold transition ${
                viewMode === "quantity"
                  ? "bg-card text-primary shadow-2xs"
                  : "text-muted hover:text-slate-800 dark:hover:text-slate-200"
              }`}
              title="Show Quantity only"
            >
              Qty Only
            </button>
          </div>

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

          {/* CSV Export Button */}
          <button
            type="button"
            onClick={onExportCSV}
            className="flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 text-xs font-medium text-slate-700 dark:text-slate-300 transition hover:bg-surface-muted"
            title="Export sheet to CSV"
          >
            <Download className="size-3.5 text-muted" />
            <span className="hidden sm:inline">Export CSV</span>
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
