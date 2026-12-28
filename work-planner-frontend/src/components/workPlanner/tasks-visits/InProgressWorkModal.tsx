"use client";

import { useEffect, useState } from "react";

export type InProgressWorkModalProps = {
  open: boolean;
  isSaving: boolean;
  taskTitle?: string;
  isReviewScope?: boolean;
  initialRemarks?: string;
  initialManagerRemarks?: string;
  onClose: () => void;
  onConfirm: (remarks: string, managerRemarks?: string) => void | Promise<void>;
};

export function InProgressWorkModal({
  open,
  isSaving,
  taskTitle,
  isReviewScope = false,
  initialRemarks = "",
  initialManagerRemarks = "",
  onClose,
  onConfirm,
}: InProgressWorkModalProps) {
  const [remarks, setRemarks] = useState(initialRemarks);
  const [managerRemarks, setManagerRemarks] = useState(initialManagerRemarks);

  useEffect(() => {
    if (open) {
      setRemarks(initialRemarks || "");
      setManagerRemarks(initialManagerRemarks || "");
    }
  }, [open, initialRemarks, initialManagerRemarks]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSaving) onClose();
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, isSaving, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4 backdrop-blur-xs animate-in fade-in duration-200"
      role="presentation"
      onClick={() => !isSaving && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full sm:max-w-md max-h-[92vh] flex flex-col overflow-hidden rounded-t-3xl sm:rounded-2xl border border-border bg-card shadow-2xl animate-in slide-in-from-bottom sm:zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile Drag Indicator Handle */}
        <div className="flex justify-center pt-2.5 pb-1 sm:hidden">
          <div className="h-1.5 w-12 rounded-full bg-border" />
        </div>

        <div className="border-b border-border px-4 sm:px-5 py-3.5 sm:py-4">
          <h2 className="text-base sm:text-lg font-bold text-foreground">
            Mark task as In Progress
          </h2>
          <p className="mt-0.5 text-xs text-muted">
            {taskTitle
              ? `Add in-progress remarks for “${taskTitle}”.`
              : "Add in-progress remarks for this work task."}
          </p>
        </div>
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 space-y-3">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-muted">
              In-progress remarks {isReviewScope ? "(Optional)" : "*"}
            </label>
            <textarea
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              rows={4}
              disabled={isSaving}
              className="w-full rounded-xl border border-border bg-surface-muted px-3 py-2.5 text-xs sm:text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-50 leading-relaxed"
              placeholder="Current status / ongoing progress details..."
            />
          </div>
          {isReviewScope && (
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-muted">
                Senior / Manager Remarks (Optional)
              </label>
              <textarea
                value={managerRemarks}
                onChange={(e) => setManagerRemarks(e.target.value)}
                rows={2}
                disabled={isSaving}
                className="w-full rounded-xl border border-border bg-surface-muted px-3 py-2 text-xs text-foreground outline-none focus:border-primary"
                placeholder="Add supervisory notes..."
              />
            </div>
          )}
        </div>
        <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center sm:justify-end gap-2 border-t border-border px-4 sm:px-5 py-3 bg-surface-muted/50">
          <button
            type="button"
            disabled={isSaving}
            onClick={onClose}
            className="w-full sm:w-auto rounded-xl border border-border bg-card px-4 py-2.5 text-xs sm:text-sm font-semibold text-foreground transition hover:bg-surface-muted active:scale-[0.98] disabled:opacity-50 cursor-pointer text-center"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isSaving || (!isReviewScope && !remarks.trim())}
            onClick={() => void onConfirm(remarks.trim(), managerRemarks.trim() || undefined)}
            className="w-full sm:w-auto inline-flex items-center justify-center rounded-xl bg-amber-600 px-5 py-2.5 text-xs sm:text-sm font-bold text-white transition hover:bg-amber-700 active:scale-[0.98] disabled:opacity-50 cursor-pointer shadow-md"
          >
            {isSaving ? "Saving…" : "Mark In Progress"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default InProgressWorkModal;
