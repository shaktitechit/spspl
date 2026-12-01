"use client";

import React from "react";
import { CheckCircle2, Edit3, Table, Info } from "lucide-react";
import type { ProjectionMode } from "../types/projectionsAchievements.types";
import type { SelectedPlannerCellInfo } from "../types/projectionsPlanner.types";
import { formatINR } from "../components/SheetCell";

interface ProjectionsPlannerStatusBarProps {
  totalParties: number;
  projectionMode: ProjectionMode;
  editingPartyName: string | null;
  dirtyCellCount: number;
  selectedCell: SelectedPlannerCellInfo | null;
  onClearSelection: () => void;
}

export function ProjectionsPlannerStatusBar({
  totalParties,
  projectionMode,
  editingPartyName,
  dirtyCellCount,
  selectedCell,
  onClearSelection,
}: ProjectionsPlannerStatusBarProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-x border-b border-border bg-slate-100/90 dark:bg-slate-900/90 px-3 py-1.5 text-2xs font-mono text-slate-600 dark:text-slate-400 rounded-b-xl shadow-inner select-none">
      {/* Left indicator */}
      <div className="flex flex-wrap items-center gap-3">
        {editingPartyName ? (
          <div className="flex items-center gap-1.5 text-amber-700 dark:text-amber-400 font-bold">
            <Edit3 className="size-3" />
            <span>
              Editing Block: {editingPartyName}
              {dirtyCellCount > 0 ? ` (${dirtyCellCount} modified)` : ""}
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-semibold">
            <CheckCircle2 className="size-3" />
            <span>Planner Ready</span>
          </div>
        )}
        <span className="text-border">|</span>
        <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold text-primary">
          Mode: {projectionMode === "value" ? "Value (₹)" : "Quantity (Qty)"}
        </span>
        <span className="text-border">|</span>
        <div className="flex items-center gap-1">
          <Table className="size-3 text-muted" />
          <span>{totalParties} Accounts × 12 Months Mapped</span>
        </div>
      </div>

      {/* Right: Selected Cell inspection stats */}
      {selectedCell ? (
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 text-slate-900 dark:text-slate-100 font-medium">
            <span className="text-muted">Target:</span>
            <span className="text-primary truncate max-w-[180px]" title={selectedCell.partyName}>
              {selectedCell.partyName}
            </span>
            <span className="text-muted">
              [{selectedCell.monthLabel} • {selectedCell.productGroupLabel}]
            </span>
          </div>

          <span className="text-border">|</span>

          <div className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-200">
            {projectionMode === "value" ? (
              <span>Value: {formatINR(selectedCell.metric.value)}</span>
            ) : (
              <span>Qty: {selectedCell.metric.quantity.toLocaleString("en-IN")}</span>
            )}
          </div>

          <button
            type="button"
            onClick={onClearSelection}
            className="ml-1 text-[10px] text-muted hover:text-slate-800 dark:hover:text-slate-200 underline"
          >
            Clear
          </button>
        </div>
      ) : (
        <div className="text-muted flex items-center gap-1">
          <Info className="size-3" />
          <span>Click &ldquo;Edit&rdquo; on any party block to update its projections</span>
        </div>
      )}
    </div>
  );
}
