"use client";

import React from "react";
import {
  Search,
  Calendar,
  Maximize2,
  Minimize2,
  TableProperties,
  FileSpreadsheet,
  ChevronDown,
  Loader2,
  Building2,
  Layers,
} from "lucide-react";
import type {
  ProjectionMode,
  ProjectionDataType,
  ProjectionGstMode,
  GridDensity,
} from "../types/projectionsAchievements.types";

interface ProjectionsPlannerToolbarProps {
  searchTerm: string;
  onSearchChange: (val: string) => void;
  selectedCity: string;
  onCityChange: (val: string) => void;
  availableCities: string[];
  selectedYear: string;
  onYearChange: (val: string) => void;
  projectionMode: ProjectionMode;
  onProjectionModeChange: (mode: ProjectionMode) => void;
  dataType: ProjectionDataType;
  onDataTypeChange: (dataType: ProjectionDataType) => void;
  gstMode: ProjectionGstMode;
  onGstModeChange: (gstMode: ProjectionGstMode) => void;
  isUpdatingMode?: boolean;
  density: GridDensity;
  onDensityChange: (d: GridDensity) => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onExportExcel: () => void;
  isExporting?: boolean;
  onOpenAddParties: () => void;
  onOpenAddProductGroups: () => void;
}

export function ProjectionsPlannerToolbar({
  searchTerm,
  onSearchChange,
  selectedCity,
  onCityChange,
  availableCities,
  selectedYear,
  onYearChange,
  projectionMode,
  onProjectionModeChange,
  dataType,
  onDataTypeChange,
  gstMode,
  onGstModeChange,
  isUpdatingMode = false,
  density,
  onDensityChange,
  isFullscreen,
  onToggleFullscreen,
  onExportExcel,
  isExporting = false,
  onOpenAddParties,
  onOpenAddProductGroups,
}: ProjectionsPlannerToolbarProps) {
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

          {/* Search Party or City */}
          <div className="relative min-w-[200px] sm:min-w-[240px]">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 size-3.5 text-muted" />
            <input
              type="text"
              placeholder="Filter by party or city..."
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

          {/* Add Party Button */}
          <button
            type="button"
            onClick={onOpenAddParties}
            className="flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-white shadow-2xs transition hover:bg-primary/90"
            title="Add parties whose targets & performance should be tracked for this Financial Year"
          >
            <Building2 className="size-3.5" />
            <span>Add Party</span>
          </button>

          {/* Add Product Group Button */}
          <button
            type="button"
            onClick={onOpenAddProductGroups}
            className="flex h-8 items-center gap-1.5 rounded-lg border border-primary/40 bg-primary/10 px-3 text-xs font-semibold text-primary shadow-2xs transition hover:bg-primary/20"
            title="Add product group columns horizontally to Party Projections & Party Performance"
          >
            <Layers className="size-3.5" />
            <span>Add Product Group</span>
          </button>
        </div>

        {/* Right side controls */}
        <div className="flex flex-wrap items-center gap-2">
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

          {/* Excel Export */}
          <button
            type="button"
            disabled={isExporting}
            onClick={onExportExcel}
            className="flex h-8 items-center gap-1.5 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 px-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300 transition hover:bg-emerald-100/80 dark:hover:bg-emerald-950/70 disabled:opacity-60"
            title="Export styled Party Projections to Excel (.xlsx)"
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

          {/* Fullscreen */}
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

      {/* Persisted FY Configuration Strip: Target By, Data Type, GST */}
      <div className="flex flex-wrap items-center gap-2 border-t border-border/60 pt-2">
        <span className="text-[10px] font-bold uppercase tracking-wider text-muted flex items-center gap-1 mr-0.5">
          {isUpdatingMode && <Loader2 className="size-3 animate-spin text-primary" />}
          Report Config (Synced to Party Performance):
        </span>

        {/* Target By: Value vs Quantity */}
        <div
          className="inline-flex items-center gap-1.5 rounded-lg border border-primary/30 bg-primary-muted/30 px-2 py-0.5"
          title="Saved for this Financial Year. Party Performance automatically shows only this metric."
        >
          <span className="text-[10px] font-bold uppercase tracking-wide text-primary">
            Target By:
          </span>
          <div className="inline-flex rounded-md bg-surface-muted/80 p-0.5">
            <button
              type="button"
              disabled={isUpdatingMode}
              onClick={() => onProjectionModeChange("value")}
              className={`rounded px-2 py-0.5 text-2xs font-semibold transition disabled:opacity-60 ${
                projectionMode === "value"
                  ? "bg-primary text-white shadow-2xs"
                  : "text-muted hover:text-slate-900 dark:hover:text-slate-100"
              }`}
            >
              Value (₹)
            </button>
            <button
              type="button"
              disabled={isUpdatingMode}
              onClick={() => onProjectionModeChange("quantity")}
              className={`rounded px-2 py-0.5 text-2xs font-semibold transition disabled:opacity-60 ${
                projectionMode === "quantity"
                  ? "bg-primary text-white shadow-2xs"
                  : "text-muted hover:text-slate-900 dark:hover:text-slate-100"
              }`}
            >
              Quantity (Qty)
            </button>
          </div>
        </div>

        {/* Data Type: Approved vs Billed */}
        <div
          className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-300/70 dark:border-indigo-800/70 bg-indigo-50/50 dark:bg-indigo-950/30 px-2 py-0.5"
          title="Choose whether Party Performance measures Approved orders (by order date) or Billed orders (by billing/dispatch date)."
        >
          <span className="text-[10px] font-bold uppercase tracking-wide text-indigo-700 dark:text-indigo-300">
            Data Type:
          </span>
          <div className="inline-flex rounded-md bg-surface-muted/80 p-0.5">
            <button
              type="button"
              disabled={isUpdatingMode}
              onClick={() => onDataTypeChange("approved")}
              className={`rounded px-2 py-0.5 text-2xs font-semibold transition disabled:opacity-60 ${
                dataType === "approved"
                  ? "bg-indigo-600 text-white shadow-2xs"
                  : "text-muted hover:text-slate-900 dark:hover:text-slate-100"
              }`}
            >
              Approved
            </button>
            <button
              type="button"
              disabled={isUpdatingMode}
              onClick={() => onDataTypeChange("billed")}
              className={`rounded px-2 py-0.5 text-2xs font-semibold transition disabled:opacity-60 ${
                dataType === "billed"
                  ? "bg-indigo-600 text-white shadow-2xs"
                  : "text-muted hover:text-slate-900 dark:hover:text-slate-100"
              }`}
            >
              Billed
            </button>
          </div>
        </div>

        {/* GST Mode: With GST vs Without GST */}
        <div
          className={`inline-flex items-center gap-1.5 rounded-lg border border-emerald-300/70 dark:border-emerald-800/70 bg-emerald-50/50 dark:bg-emerald-950/30 px-2 py-0.5 transition ${
            projectionMode === "quantity" ? "opacity-70" : ""
          }`}
          title={
            projectionMode === "quantity"
              ? "Saved for this FY; applies to achievement values when Target By is Value (₹)."
              : "Choose whether Value (₹) achievements in Party Performance include or exclude GST."
          }
        >
          <span className="text-[10px] font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
            GST:
          </span>
          <div className="inline-flex rounded-md bg-surface-muted/80 p-0.5">
            <button
              type="button"
              disabled={isUpdatingMode}
              onClick={() => onGstModeChange("with_gst")}
              className={`rounded px-2 py-0.5 text-2xs font-semibold transition disabled:opacity-60 ${
                gstMode === "with_gst"
                  ? "bg-emerald-600 text-white shadow-2xs"
                  : "text-muted hover:text-slate-900 dark:hover:text-slate-100"
              }`}
            >
              With GST
            </button>
            <button
              type="button"
              disabled={isUpdatingMode}
              onClick={() => onGstModeChange("without_gst")}
              className={`rounded px-2 py-0.5 text-2xs font-semibold transition disabled:opacity-60 ${
                gstMode === "without_gst"
                  ? "bg-emerald-600 text-white shadow-2xs"
                  : "text-muted hover:text-slate-900 dark:hover:text-slate-100"
              }`}
            >
              Without GST
            </button>
          </div>
          {projectionMode === "quantity" && (
            <span className="text-[10px] font-medium text-muted hidden sm:inline">
              (Value mode)
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
