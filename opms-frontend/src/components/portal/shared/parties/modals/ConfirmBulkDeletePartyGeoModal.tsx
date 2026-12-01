"use client";

import { LargeModalPortal } from "@/components/portal/shared/ui/modals/LargeModalPortal";
import type { GeoBulkDeleteResult } from "@/store/api";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { useEffect } from "react";

export type ConfirmBulkDeletePartyGeoModalProps = {
  isOpen: boolean;
  entityLabelPlural: string;
  dependencyNote: string;
  selectedCount: number;
  isDeleting: boolean;
  result: GeoBulkDeleteResult | null;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
};

export function ConfirmBulkDeletePartyGeoModal({
  isOpen,
  entityLabelPlural,
  dependencyNote,
  selectedCount,
  isDeleting,
  result,
  onClose,
  onConfirm,
}: ConfirmBulkDeletePartyGeoModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isDeleting) onClose();
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [isOpen, isDeleting, onClose]);

  if (!isOpen) return null;

  const showingReport = result !== null;

  return (
    <LargeModalPortal>
      <div
        className="fixed inset-0 z-[120] flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
        role="presentation"
        onClick={() => !isDeleting && onClose()}
      >
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="bulk-delete-geo-title"
          aria-describedby="bulk-delete-geo-desc"
          className="flex max-h-[min(85dvh,600px)] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-amber-200/90 bg-white shadow-xl dark:border-amber-900/40 dark:bg-slate-900"
          onClick={(e) => e.stopPropagation()}
        >
          {!showingReport ? (
            <>
              <div className="border-b border-amber-100 px-5 py-4 dark:border-amber-900/30">
                <h2
                  id="bulk-delete-geo-title"
                  className="text-base font-semibold text-amber-950 dark:text-amber-100"
                >
                  Delete {selectedCount} {entityLabelPlural}?
                </h2>
                <p
                  id="bulk-delete-geo-desc"
                  className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400"
                >
                  This will soft-delete the{" "}
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {selectedCount} selected {entityLabelPlural}
                  </span>
                  . {dependencyNote}
                </p>
              </div>
              <div className="flex flex-wrap justify-end gap-2 px-5 py-3.5">
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={onClose}
                  className="rounded-lg border border-slate-200/95 px-4 py-2 text-xs font-medium text-slate-800 transition hover:bg-slate-50 disabled:opacity-50 dark:border-white/15 dark:text-slate-100 dark:hover:bg-white/5 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={onConfirm}
                  className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-rose-600 dark:hover:bg-rose-500 cursor-pointer"
                >
                  {isDeleting ? "Deleting…" : `Delete (${selectedCount})`}
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="border-b border-slate-200/90 px-5 py-4 dark:border-white/10">
                <div className="flex items-start gap-2.5">
                  {result.deletedCount > 0 ? (
                    <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-600 dark:text-amber-400" />
                  )}
                  <div>
                    <h2
                      id="bulk-delete-geo-title"
                      className="text-base font-semibold text-slate-900 dark:text-slate-50"
                    >
                      Bulk Delete Summary
                    </h2>
                    <p
                      id="bulk-delete-geo-desc"
                      className="mt-1 text-xs text-slate-600 dark:text-slate-400"
                    >
                      <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                        {result.deletedCount} deleted
                      </span>
                      {result.blockedCount > 0 && (
                        <>
                          {" · "}
                          <span className="font-semibold text-amber-700 dark:text-amber-400">
                            {result.blockedCount} skipped (in use)
                          </span>
                        </>
                      )}
                    </p>
                  </div>
                </div>
              </div>

              {result.blocked.length > 0 && (
                <div className="min-h-0 flex-1 overflow-y-auto p-5">
                  <p className="mb-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Could not delete the following {entityLabelPlural}:
                  </p>
                  <div className="divide-y divide-slate-200/80 rounded-lg border border-amber-200/80 bg-amber-50/40 dark:divide-white/10 dark:border-amber-900/40 dark:bg-amber-950/20">
                    {result.blocked.map((item) => (
                      <div key={item.id} className="px-3 py-2 text-xs">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          {item.name}
                        </div>
                        <div className="mt-0.5 text-amber-800 dark:text-amber-300">
                          {item.reason}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex justify-end border-t border-slate-200/90 px-5 py-3.5 dark:border-white/10">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-700 cursor-pointer"
                >
                  Close
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </LargeModalPortal>
  );
}
