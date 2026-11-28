"use client";

import React from "react";
import { CheckCircle2, Edit3, Table, Info } from "lucide-react";
import type { SelectedRepPlannerCellInfo } from "../types/repReports.types";
import { formatINR } from "../components/SheetCell";

interface RepPlannerStatusBarProps {
  totalReps: number;
  isEditMode: boolean;
  selectedCell: SelectedRepPlannerCellInfo | null;
  onClearSelection: () => void;
}

export function RepPlannerStatusBar({
  totalReps,
  isEditMode,
  selectedCell,
  onClearSelection,
}: RepPlannerStatusBarProps) {
  return (
    <div className="flex flex-wrap items-center justify-between border-x border-b border-border bg-slate-100/90 dark:bg-slate-900/90 px-3 py-1.5 text-2xs font-mono text-slate-600 dark:text-slate-400 rounded-b-xl shadow-inner select-none">
      {/* Left indicator */}
      <div className="flex items-center gap-3">
        {isEditMode ? (
          <div className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400 font-bold animate-pulse">
            <Edit3 className="size-3" />
            <span>Editing Rep Projections (Click cell to change targets)</span>
          </div>
        ) : (
          <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-semibold">
            <CheckCircle2 className="size-3" />
            <span>Rep Planner Ready</span>
          </div>
        )}
        <span className="text-border">|</span>
        <div className="flex items-center gap-1">
          <Table className="size-3 text-muted" />
          <span>
            {totalReps} Sales Representatives × 12 Months Mapped (3D Rep Matrix)
          </span>
        </div>
      </div>

      {/* Right: Selected Cell inspection stats */}
      {selectedCell ? (
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 text-slate-900 dark:text-slate-100 font-medium">
            <span className="text-muted">Rep Target:</span>
            <span className="text-primary truncate max-w-[180px]" title={selectedCell.repName}>
              {selectedCell.repName}
            </span>
            <span className="text-muted">
              [{selectedCell.monthLabel} • {selectedCell.productGroupLabel}]
            </span>
          </div>

          <span className="text-border">|</span>

          <div className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-200">
            <span>Qty: {selectedCell.metric.quantity.toLocaleString("en-IN")}</span>
            <span className="text-muted">•</span>
            <span>Value: {formatINR(selectedCell.metric.value)}</span>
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
          <span>Click any month-product group box to inspect or edit sales rep projections</span>
        </div>
      )}
    </div>
  );
}
