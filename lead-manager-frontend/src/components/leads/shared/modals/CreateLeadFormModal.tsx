"use client";

import React, { useEffect } from "react";
import { LeadFormPage } from "@/components/leads/shared/LeadFormPage";
import type { LeadRecord } from "@/store/api";

type Props = {
  open: boolean;
  portalHome?: string;
  onClose: () => void;
  onSuccess: (lead: LeadRecord) => void;
};

/** Modal wrapper around LeadFormPage for inline lead creation (e.g., during quotation copy). */
export function CreateLeadFormModal({
  open,
  portalHome = "/dashboard",
  onClose,
  onSuccess,
}: Props) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Create New Lead"
    >
      <div className="relative flex h-screen w-screen flex-col overflow-hidden bg-slate-50 dark:bg-slate-950">
        <div className="flex-1 overflow-y-auto p-3 sm:p-6">
          <LeadFormPage
            mode="create"
            portalHome={portalHome}
            isModal
            onCancel={onClose}
            onSuccess={onSuccess}
          />
        </div>
      </div>
    </div>
  );
}
