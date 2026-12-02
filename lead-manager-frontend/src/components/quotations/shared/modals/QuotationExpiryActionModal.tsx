"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, PauseCircle, Loader2, Info } from "lucide-react";
import { useUpdateQuotationStatusMutation, type LeadQuotationRecord } from "@/store/api";
import { SlideOverDrawer } from "@/components/portal/shared/SlideOverDrawer";
import { formatCurrencyINR } from "../../quotationUtils";
import { toast } from "@/lib/toast";

export type ExpiryActionKind = "accepted" | "on_hold";

type Props = {
  open: boolean;
  action: ExpiryActionKind | null;
  quotation: LeadQuotationRecord | null;
  onClose: () => void;
  onSuccess?: () => void;
};

export function QuotationExpiryActionModal({
  open,
  action,
  quotation,
  onClose,
  onSuccess,
}: Props) {
  const [updateStatus, { isLoading }] = useUpdateQuotationStatusMutation();
  const [reason, setReason] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (open) {
      setReason("");
      setErrorMsg("");
    }
  }, [open, quotation?._id, action]);

  if (!quotation || !action) return null;

  const isAccept = action === "accepted";
  const leadId =
    typeof quotation.lead === "object" && quotation.lead !== null
      ? quotation.lead._id
      : quotation.lead || undefined;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setErrorMsg("");
      await updateStatus({
        quotationId: quotation._id,
        leadId,
        body: {
          status: action,
          ...(action === "on_hold" && reason.trim() ? { reason: reason.trim() } : {}),
        },
      }).unwrap();

      toast.success(
        isAccept
          ? `Quotation #${quotation.ref_no || quotation.quotation_no} marked as Accepted`
          : `Quotation #${quotation.ref_no || quotation.quotation_no} placed On Hold`
      );
      if (onSuccess) onSuccess();
      onClose();
    } catch (err: any) {
      const msg = err?.data?.message || err?.message || "Failed to update quotation status";
      setErrorMsg(msg);
      toast.error(msg);
    }
  };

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
        disabled={isLoading}
        className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white shadow-xs transition disabled:opacity-50 cursor-pointer ${
          isAccept
            ? "bg-emerald-600 hover:bg-emerald-700"
            : "bg-amber-600 hover:bg-amber-700"
        }`}
      >
        {isLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
        <span>{isAccept ? "Confirm Accepted" : "Confirm On Hold"}</span>
      </button>
    </div>
  );

  return (
    <SlideOverDrawer
      open={open}
      onClose={onClose}
      size="md"
      icon={isAccept ? CheckCircle2 : PauseCircle}
      title={isAccept ? "Mark Quotation as Accepted" : "Place Quotation On Hold"}
      subtitle={`Quote #${quotation.ref_no || quotation.quotation_no} • ${quotation.customer_name || "Customer"}`}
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
            <span className="font-mono font-bold text-foreground">
              {quotation.ref_no || quotation.quotation_no}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground font-medium">Customer</span>
            <span className="font-semibold text-foreground">{quotation.customer_name || "—"}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground font-medium">Grand Total</span>
            <span className="font-bold text-foreground">
              {formatCurrencyINR(quotation.grand_total || 0)}
            </span>
          </div>
        </div>

        {isAccept ? (
          <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/70 p-3.5 text-xs text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300 flex items-start gap-2.5">
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
            <span>
              Marking this quotation as <strong>Accepted</strong> will move the linked lead to{" "}
              <strong>Won</strong> and unlock Order Conversion.
            </span>
          </div>
        ) : (
          <>
            <div>
              <label className="block text-xs font-bold text-foreground mb-1.5">
                Hold Reason / Remarks <span className="text-muted-foreground font-normal">(Optional)</span>
              </label>
              <textarea
                rows={4}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Client requested to pause procurement until next month's budget cycle..."
                className="w-full rounded-xl border border-border bg-card p-3 text-xs text-foreground shadow-2xs focus:border-amber-500 focus:outline-hidden resize-none"
              />
            </div>

            <div className="rounded-2xl border border-amber-200/80 bg-amber-50/70 p-3.5 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300 flex items-start gap-2.5">
              <Info className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
              <span>
                Placing this quotation <strong>On Hold</strong> pauses it from automatic expiry and clears it from the active expiry queue until resumed.
              </span>
            </div>
          </>
        )}
      </form>
    </SlideOverDrawer>
  );
}
