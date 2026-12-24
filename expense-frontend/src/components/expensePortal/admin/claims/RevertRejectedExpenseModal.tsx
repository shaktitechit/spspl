"use client";

import { useEffect, useState } from "react";
import { RotateCcw } from "lucide-react";
import type { WorkPlanExpenseRecord } from "@/types/workPlanner";

export type RevertRejectedExpenseModalProps = {
  open: boolean;
  expense: WorkPlanExpenseRecord | null;
  isReverting: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => void | Promise<void>;
};

export function RevertRejectedExpenseModal({
  open,
  expense,
  isReverting,
  onClose,
  onConfirm,
}: RevertRejectedExpenseModalProps) {
  const [reason, setReason] = useState("");

  useEffect(() => {
    if (!open) setReason("");
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isReverting) onClose();
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, isReverting, onClose]);

  if (!open || !expense) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4 backdrop-blur-xs animate-in fade-in duration-200"
      role="presentation"
      onClick={() => !isReverting && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full sm:max-w-md max-h-[92vh] flex flex-col overflow-hidden rounded-t-3xl sm:rounded-2xl border border-amber-500/30 bg-card shadow-2xl animate-in slide-in-from-bottom sm:zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile Drag Indicator Handle */}
        <div className="flex justify-center pt-2.5 pb-1 sm:hidden">
          <div className="h-1.5 w-12 rounded-full bg-border" />
        </div>

        <div className="border-b border-border px-4 sm:px-5 py-3.5 sm:py-4 bg-amber-500/10 flex items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
            <RotateCcw className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-foreground">
              Revert rejected expense
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              This will restore the claim to <span className="font-semibold text-foreground">Submitted</span> status for re-evaluation.
            </p>
          </div>
        </div>

        <div className="px-4 sm:px-5 py-3.5 sm:py-4 space-y-3">
          {expense.rejection_reason && (
            <div className="rounded-xl border border-rose-500/20 bg-rose-500/5 px-3 py-2 text-xs">
              <span className="font-semibold text-rose-600 dark:text-rose-400">Previous rejection reason: </span>
              <span className="text-foreground">{expense.rejection_reason}</span>
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-muted">
              Reason for reverting (optional)
            </label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              className="w-full rounded-xl border border-border bg-surface-muted px-3 py-2.5 text-xs sm:text-sm text-foreground outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 leading-relaxed"
              placeholder="e.g., Supporting receipt verified, re-opening for authorization"
            />
          </div>
        </div>

        <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center sm:justify-end gap-2 border-t border-border px-4 sm:px-5 py-3 bg-surface-muted/50">
          <button
            type="button"
            disabled={isReverting}
            onClick={onClose}
            className="w-full sm:w-auto rounded-xl border border-border bg-card px-4 py-2.5 text-xs sm:text-sm font-semibold text-foreground transition hover:bg-surface-muted active:scale-[0.98] disabled:opacity-50 cursor-pointer text-center"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isReverting}
            onClick={() => void onConfirm(reason.trim())}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-600 px-5 py-2.5 text-xs sm:text-sm font-bold text-white transition hover:bg-amber-700 active:scale-[0.98] disabled:opacity-50 cursor-pointer shadow-md"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {isReverting ? "Reverting…" : "Revert to Submitted"}
          </button>
        </div>
      </div>
    </div>
  );
}
