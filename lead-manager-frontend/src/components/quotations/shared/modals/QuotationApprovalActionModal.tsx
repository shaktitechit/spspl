"use client";

import React, { useEffect, useState } from "react";
import { Send, CheckCircle2, XCircle, Loader2, ShieldCheck, AlertTriangle } from "lucide-react";
import {
  useSubmitQuotationForApprovalMutation,
  useApproveQuotationMutation,
  useRejectQuotationMutation,
  type LeadQuotationRecord,
} from "@/store/api";
import { SlideOverDrawer } from "@/components/portal/shared/SlideOverDrawer";
import { formatCurrencyINR, getQuotationSignatory } from "../../quotationUtils";
import { toast } from "@/lib/toast";

export type ApprovalActionKind = "submit" | "approve" | "reject";

type Props = {
  open: boolean;
  action: ApprovalActionKind | null;
  quotation: LeadQuotationRecord | null;
  onClose: () => void;
  onSuccess?: () => void;
};

export function QuotationApprovalActionModal({
  open,
  action,
  quotation,
  onClose,
  onSuccess,
}: Props) {
  const [submitForApproval, { isLoading: isSubmitting }] = useSubmitQuotationForApprovalMutation();
  const [approveQuotation, { isLoading: isApproving }] = useApproveQuotationMutation();
  const [rejectQuotation, { isLoading: isRejecting }] = useRejectQuotationMutation();

  const [reason, setReason] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (open) {
      setReason("");
      setErrorMsg("");
    }
  }, [open, quotation?._id, action]);

  if (!quotation || !action) return null;

  const isLoading = isSubmitting || isApproving || isRejecting;
  const signatory = getQuotationSignatory(quotation);
  const quoteLabel = quotation.ref_no || quotation.quotation_no;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    if (action === "reject" && !reason.trim()) {
      setErrorMsg("Please provide a reason for rejecting this quotation.");
      return;
    }

    try {
      if (action === "submit") {
        await submitForApproval({ quotationId: quotation._id }).unwrap();
        toast.success(`Quotation #${quoteLabel} submitted for signatory approval`);
      } else if (action === "approve") {
        await approveQuotation({ quotationId: quotation._id }).unwrap();
        toast.success(`Quotation #${quoteLabel} approved successfully`);
      } else if (action === "reject") {
        await rejectQuotation({
          quotationId: quotation._id,
          reason: reason.trim(),
        }).unwrap();
        toast.success(`Quotation #${quoteLabel} rejected`);
      }

      if (onSuccess) onSuccess();
      onClose();
    } catch (err: any) {
      const msg = err?.data?.message || err?.message || "Action failed. Please try again.";
      setErrorMsg(msg);
      toast.error(msg);
    }
  };

  const modalConfig = {
    submit: {
      icon: Send,
      title: "Submit Quotation for Approval",
      buttonLabel: "Submit for Approval",
      buttonClass: "bg-indigo-600 hover:bg-indigo-700",
    },
    approve: {
      icon: CheckCircle2,
      title: "Approve Quotation",
      buttonLabel: "Confirm Approval",
      buttonClass: "bg-emerald-600 hover:bg-emerald-700",
    },
    reject: {
      icon: XCircle,
      title: "Reject Quotation Approval",
      buttonLabel: "Confirm Rejection",
      buttonClass: "bg-rose-600 hover:bg-rose-700",
    },
  }[action];

  const footer = (
    <div className="flex items-center justify-end gap-2.5">
      <button
        type="button"
        onClick={onClose}
        className="rounded-xl border border-border bg-card px-4 py-2 text-xs font-bold text-foreground hover:bg-surface-muted transition cursor-pointer"
      >
        Cancel
      </button>
      <button
        type="button"
        onClick={handleSubmit}
        disabled={isLoading || (action === "reject" && !reason.trim())}
        className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white shadow-xs transition disabled:opacity-50 cursor-pointer ${modalConfig.buttonClass}`}
      >
        {isLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
        <span>{modalConfig.buttonLabel}</span>
      </button>
    </div>
  );

  return (
    <SlideOverDrawer
      open={open}
      onClose={onClose}
      size="md"
      icon={modalConfig.icon}
      title={modalConfig.title}
      subtitle={`Quote #${quoteLabel} • ${quotation.customer_name || "Customer"}`}
      footer={footer}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {errorMsg && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300">
            {errorMsg}
          </div>
        )}

        <div className="rounded-2xl border border-border bg-surface-muted/40 p-3.5 text-xs space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground font-medium">Quotation No</span>
            <span className="font-mono font-bold text-foreground">{quoteLabel}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground font-medium">Customer</span>
            <span className="font-semibold text-foreground">{quotation.customer_name || "—"}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground font-medium">Authorized Signatory</span>
            <span className="font-semibold text-primary">{signatory.name}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground font-medium">Grand Total</span>
            <span className="font-bold text-foreground">
              {formatCurrencyINR(quotation.grand_total || 0)}
            </span>
          </div>
        </div>

        {action === "submit" && (
          <div className="rounded-2xl border border-indigo-200/80 bg-indigo-50/70 p-3.5 text-xs text-indigo-800 dark:border-indigo-900/50 dark:bg-indigo-950/30 dark:text-indigo-300 flex items-start gap-2.5">
            <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5 text-indigo-600" />
            <span>
              Submitting this draft will move it to <strong>Pending Approvals</strong> and notify{" "}
              <strong>{signatory.name}</strong> via email and in-app notification for signatory review.
            </span>
          </div>
        )}

        {action === "approve" && (
          <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/70 p-3.5 text-xs text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300 flex items-start gap-2.5">
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
            <span>
              Approving this quotation will authorize it for customer dispatch and notify the creator immediately.
            </span>
          </div>
        )}

        {action === "reject" && (
          <>
            <div>
              <label className="block text-xs font-bold text-foreground mb-1.5">
                Rejection Reason *
              </label>
              <textarea
                rows={4}
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Explain why this quotation is rejected (e.g. margin below threshold, incorrect GST rate, missing terms)..."
                className="w-full rounded-xl border border-border bg-card p-3 text-xs text-foreground shadow-2xs focus:border-rose-500 focus:outline-hidden resize-none"
              />
            </div>

            <div className="rounded-2xl border border-amber-200/80 bg-amber-50/70 p-3.5 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300 flex items-start gap-2.5">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
              <span>
                The quotation creator will be notified with your rejection reason so they can revise and resubmit.
              </span>
            </div>
          </>
        )}
      </form>
    </SlideOverDrawer>
  );
}
