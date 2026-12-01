"use client";

import React from "react";
import { CheckCircle2, Table, Info } from "lucide-react";
import type {
  ProjectionMode,
  SelectedCellInfo,
} from "../types/projectionsAchievements.types";
import { formatINR } from "./SheetCell";

interface SheetStatusBarProps {
  totalParties: number;
  totalSalesLines: number;
  projectionMode: ProjectionMode;
  selectedCell: SelectedCellInfo | null;
  onClearSelection: () => void;
}

export function SheetStatusBar({
  totalParties,
  totalSalesLines,
  projectionMode,
  selectedCell,
  onClearSelection,
}: SheetStatusBarProps) {
  return (
    <div className="flex flex-wrap items-center justify-between border-x border-b border-border bg-slate-100/90 dark:bg-slate-900/90 px-3 py-1.5 text-2xs font-mono text-slate-600 dark:text-slate-400 rounded-b-xl shadow-inner select-none">
      {/* Left indicator */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-semibold">
          <CheckCircle2 className="size-3" />
          <span>Ready</span>
        </div>
        <span className="text-border">|</span>
        <div className="flex items-center gap-1">
          <Table className="size-3 text-muted" />
          <span>
            {totalParties} Parties ({totalSalesLines} Sales Person Lines)
          </span>
        </div>
      </div>

      {/* Right: Selected Cell inspection stats */}
      {selectedCell ? (
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 text-slate-900 dark:text-slate-100 font-medium">
            <span className="text-muted">Selected:</span>
            <span className="text-primary truncate max-w-[200px]" title={selectedCell.partyName}>
              {selectedCell.partyName}
            </span>
            <span className="text-muted">[{selectedCell.columnLabel} • {selectedCell.salesPersonName}]</span>
          </div>

          <span className="text-border">|</span>

          <div className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-200">
            {projectionMode === "value" ? (
              <>
                <span
                  className={
                    selectedCell.metric.projectedValue && selectedCell.metric.projectedValue > 0
                      ? selectedCell.metric.value >= selectedCell.metric.projectedValue
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-rose-600 dark:text-rose-400"
                      : undefined
                  }
                >
                  Value: {formatINR(selectedCell.metric.value)}
                </span>
                {selectedCell.metric.projectedValue ? (
                  <>
                    <span className="text-muted">•</span>
                    <span className="text-muted text-[10px] font-normal">
                      (Target: {formatINR(selectedCell.metric.projectedValue)})
                    </span>
                  </>
                ) : null}
              </>
            ) : (
              <>
                <span
                  className={
                    selectedCell.metric.projectedQuantity &&
                    selectedCell.metric.projectedQuantity > 0
                      ? selectedCell.metric.quantity >= selectedCell.metric.projectedQuantity
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-rose-600 dark:text-rose-400"
                      : undefined
                  }
                >
                  Qty: {selectedCell.metric.quantity.toLocaleString("en-IN")}
                </span>
                {selectedCell.metric.projectedQuantity ? (
                  <>
                    <span className="text-muted">•</span>
                    <span className="text-muted text-[10px] font-normal">
                      (Target: {selectedCell.metric.projectedQuantity.toLocaleString("en-IN")})
                    </span>
                  </>
                ) : null}
              </>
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
          <span>Click any cell to inspect values &amp; targets</span>
        </div>
      )}
    </div>
  );
}
