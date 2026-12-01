"use client";

import React, { useEffect } from "react";
import { AlertTriangle, Trash2, Loader2, X } from "lucide-react";
import { LargeModalPortal } from "@/components/portal/shared/ui/modals/LargeModalPortal";

export interface ConfirmActionModalProps {
  isOpen: boolean;
  title: string;
  description: string;
  note?: string;
  confirmLabel?: string;
  confirmingLabel?: string;
  cancelLabel?: string;
  tone?: "danger" | "warning";
  isLoading?: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
}

export function ConfirmActionModal({
  isOpen,
  title,
  description,
  note,
  confirmLabel = "Confirm",
  confirmingLabel = "Processing…",
  cancelLabel = "Cancel",
  tone = "danger",
  isLoading = false,
  onClose,
  onConfirm,
}: ConfirmActionModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isLoading) onClose();
    };
    window.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen, isLoading, onClose]);

  if (!isOpen) return null;

  const isDanger = tone === "danger";

  return (
    <LargeModalPortal>
      <div
        className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px]"
        role="presentation"
        onClick={() => !isLoading && onClose()}
      >
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="reports-confirm-modal-title"
          aria-describedby="reports-confirm-modal-desc"
          className={`w-full max-w-md overflow-hidden rounded-xl border bg-white shadow-xl dark:bg-slate-900 ${
            isDanger
              ? "border-rose-200/90 dark:border-rose-900/50"
              : "border-amber-200/90 dark:border-amber-900/50"
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header & Body */}
          <div
            className={`border-b px-5 py-4 ${
              isDanger
                ? "border-rose-100 dark:border-rose-900/30"
                : "border-amber-100 dark:border-amber-900/30"
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div
                  className={`mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg ${
                    isDanger
                      ? "bg-rose-100 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400"
                      : "bg-amber-100 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400"
                  }`}
                >
                  {isDanger ? (
                    <Trash2 className="size-4.5" />
                  ) : (
                    <AlertTriangle className="size-4.5" />
                  )}
                </div>
                <div>
                  <h2
                    id="reports-confirm-modal-title"
                    className="text-base font-semibold text-slate-900 dark:text-slate-100"
                  >
                    {title}
                  </h2>
                  <p
                    id="reports-confirm-modal-desc"
                    className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300"
                  >
                    {description}
                  </p>
                  {note && (
                    <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500 dark:bg-slate-800/70 dark:text-slate-400">
                      {note}
                    </p>
                  )}
                </div>
              </div>

              <button
                type="button"
                disabled={isLoading}
                onClick={onClose}
                className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                aria-label="Close confirmation dialog"
              >
                <X className="size-4" />
              </button>
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap justify-end gap-2 bg-slate-50/70 px-5 py-3.5 dark:bg-slate-900/80">
            <button
              type="button"
              disabled={isLoading}
              onClick={onClose}
              className="rounded-lg border border-slate-200/95 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-white/15 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {cancelLabel}
            </button>
            <button
              type="button"
              disabled={isLoading}
              onClick={onConfirm}
              className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white shadow-sm transition disabled:cursor-not-allowed disabled:opacity-60 ${
                isDanger
                  ? "bg-rose-600 hover:bg-rose-700 dark:bg-rose-600 dark:hover:bg-rose-500"
                  : "bg-amber-600 hover:bg-amber-700 dark:bg-amber-600 dark:hover:bg-amber-500"
              }`}
            >
              {isLoading ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" />
                  <span>{confirmingLabel}</span>
                </>
              ) : (
                <span>{confirmLabel}</span>
              )}
            </button>
          </div>
        </div>
      </div>
    </LargeModalPortal>
  );
}
