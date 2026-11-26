"use client";

import React, { useState, useEffect } from "react";
import {
  X,
  Sliders,
  CheckCircle2,
  RotateCcw,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  History,
  Undo2,
  DollarSign,
  Calendar,
  User,
  Clock,
  ShieldCheck,
} from "lucide-react";
import { formatCurrency, formatPlanDate } from "@/components/expensePortal/shared/workPlanUtils";
import { useExpenseRole } from "@/context/ExpenseRoleContext";
import type {
  ExpenseRecord,
  TourAdvanceRecord,
  ExpenseAmendmentRecord,
} from "@/types/expense";

export type AmendExpenseTarget =
  | { type: "expense"; planId?: string; expense: ExpenseRecord }
  | { type: "advance"; advance: TourAdvanceRecord };

export interface AmendApprovalModalProps {
  target: AmendExpenseTarget | null;
  open: boolean;
  isLoading?: boolean;
  onClose: () => void;
  onConfirm: (payload: {
    approved_amount?: number;
    authorized_amount?: number;
    reason: string;
    remarks?: string;
    notes?: string;
    revert_to_authorized?: boolean;
    revert_to_submitted?: boolean;
    revert_to_pending?: boolean;
  }) => void | Promise<void>;
}

export function AmendApprovalModal({
  target,
  open,
  isLoading,
  onClose,
  onConfirm,
}: AmendApprovalModalProps) {
  const { isCurrentAdminMode } = useExpenseRole();
  const [actionMode, setActionMode] = useState<"amend_amount" | "revert">("amend_amount");
  const [revertTarget, setRevertTarget] = useState<"submitted" | "authorized">("submitted");
  const [approvedAmountStr, setApprovedAmountStr] = useState<string>("");
  const [reason, setReason] = useState<string>("");
  const [remarks, setRemarks] = useState<string>("");
  const [showHistory, setShowHistory] = useState<boolean>(false);

  const isExpense = target?.type === "expense";
  const expense = isExpense ? target.expense : null;
  const advance = !isExpense && target ? target.advance : null;

  const isAuthorizingMode = isExpense && expense?.status === "authorized";
  const isManagerRevokingApproval = isExpense && expense?.status === "approved" && !isCurrentAdminMode;
  const isAuthAmendment = isAuthorizingMode || isManagerRevokingApproval;

  const originalClaimedAmount = isExpense
    ? Number(expense?.amount) || 0
    : Number(advance?.amount) || 0;

  const currentApprovedAmount = isExpense
    ? isAuthorizingMode
      ? (expense as any)?.authorized_amount != null
        ? Number((expense as any).authorized_amount)
        : originalClaimedAmount
      : expense?.approved_amount != null
      ? Number(expense.approved_amount)
      : (expense as any)?.authorized_amount != null
      ? Number((expense as any).authorized_amount)
      : originalClaimedAmount
    : advance?.approved_amount != null
    ? Number(advance.approved_amount)
    : originalClaimedAmount;

  const disbursedAmount = advance?.disbursed_amount ? Number(advance.disbursed_amount) : 0;
  const isDisbursed = advance?.status === "disbursed" || disbursedAmount > 0;
  const isSettled = expense?.settlement_status === "settled";

  const authHistory = (expense as any)?.authorization_amendment_history || [];
  const apprHistory = expense?.amendment_history || [];
  const amendmentHistory: ExpenseAmendmentRecord[] = isExpense
    ? [...authHistory, ...apprHistory].sort(
        (a: any, b: any) => new Date(b.amended_at || 0).getTime() - new Date(a.amended_at || 0).getTime()
      )
    : advance?.amendment_history || [];

  useEffect(() => {
    if (open && target) {
      setActionMode("amend_amount");
      setRevertTarget(isAuthAmendment ? "submitted" : "authorized");
      setApprovedAmountStr(String(currentApprovedAmount));
      setReason("");
      setRemarks("");
      setShowHistory(false);
    }
  }, [open, target, currentApprovedAmount, isAuthAmendment]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isLoading) onClose();
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, isLoading, onClose]);

  if (!open || !target) return null;

  const salesUser = isExpense ? expense?.sales_user : advance?.sales_user;
  const salesUserName =
    typeof salesUser === "object" && salesUser ? (salesUser as any).name : "Executive";

  const itemTitle = isExpense
    ? `${expense?.category || "Expense"} Claim`
    : `Tour Advance (${advance?.advance_number || "Request"})`;

  const numNewApproved = parseFloat(approvedAmountStr);
  const isAmountValid =
    !isNaN(numNewApproved) &&
    (isExpense ? numNewApproved >= 0 : numNewApproved > 0) &&
    (!isDisbursed || numNewApproved >= disbursedAmount);

  const delta = isAmountValid ? numNewApproved - currentApprovedAmount : 0;
  const percentDelta =
    currentApprovedAmount > 0 && isAmountValid
      ? Math.round((delta / currentApprovedAmount) * 100)
      : 0;

  const isReasonValid = reason.trim().length >= 3;
  const canSubmit =
    !isLoading &&
    !isSettled &&
    isReasonValid &&
    (actionMode === "revert" ? !isDisbursed : isAmountValid);

  function handleSubmit() {
    if (!canSubmit) return;
    if (actionMode === "revert") {
      void onConfirm({
        reason: reason.trim(),
        remarks: remarks.trim() || undefined,
        notes: remarks.trim() || undefined,
        revert_to_authorized: !isAuthAmendment && isExpense && revertTarget === "authorized",
        revert_to_submitted: isAuthAmendment ? true : (isExpense && revertTarget === "submitted"),
        revert_to_pending: !isExpense,
      });
    } else {
      const finalAmount = Math.round(numNewApproved * 100) / 100;
      if (isAuthAmendment) {
        void onConfirm({
          authorized_amount: finalAmount,
          reason: reason.trim(),
          remarks: remarks.trim() || undefined,
          notes: remarks.trim() || undefined,
        });
      } else {
        void onConfirm({
          approved_amount: finalAmount,
          reason: reason.trim(),
          remarks: remarks.trim() || undefined,
          notes: remarks.trim() || undefined,
        });
      }
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-in fade-in duration-200"
      role="presentation"
      onClick={() => !isLoading && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-5 py-4 bg-amber-500/10">
          <div className="flex items-center gap-2.5">
            <div className="rounded-xl bg-amber-600 p-2 text-white shadow-xs">
              <Sliders className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-foreground">
                  {isAuthAmendment ? "Amend Authorization" : "Amend Approval"}
                </h2>
                {amendmentHistory.length > 0 && (
                  <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-extrabold text-amber-600 dark:text-amber-400">
                    Amended {amendmentHistory.length}x
                  </span>
                )}
              </div>
              <p className="text-xs text-muted">{itemTitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-muted hover:bg-surface-muted hover:text-foreground transition cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 text-xs overflow-y-auto">
          {/* Executive & Claim Info */}
          <div className="rounded-xl border border-border bg-surface-muted/40 p-3.5 space-y-2">
            <div className="flex justify-between items-center">
              <span className="text-muted flex items-center gap-1.5">
                <User className="h-3.5 w-3.5" />
                <span>Executive:</span>
              </span>
              <span className="font-semibold text-foreground">{salesUserName}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-muted flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5" />
                <span>Date:</span>
              </span>
              <span className="font-medium text-foreground">
                {formatPlanDate(
                  isExpense ? expense?.expense_date : advance?.request_date
                )}
              </span>
            </div>
            <div className="pt-2 border-t border-border flex justify-between items-center">
              <div>
                <span className="text-[11px] text-muted block">Claimed / Requested</span>
                <span className="font-bold text-foreground text-sm">
                  {formatCurrency(originalClaimedAmount)}
                </span>
              </div>
              <div className="text-right">
                <span className="text-[11px] text-muted block">Currently Sanctioned</span>
                <span className="font-bold text-emerald-600 dark:text-emerald-400 text-sm">
                  {formatCurrency(currentApprovedAmount)}
                </span>
              </div>
            </div>

            {isDisbursed && (
              <div className="pt-1.5 border-t border-border/60 flex justify-between items-center text-amber-600 dark:text-amber-400">
                <span className="font-medium">Already Disbursed:</span>
                <span className="font-bold">{formatCurrency(disbursedAmount)}</span>
              </div>
            )}
          </div>

          {/* Manager Revocation Notice */}
          {isManagerRevokingApproval && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 flex items-start gap-3">
              <div className="p-1 rounded-lg bg-amber-500/20 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5">
                <AlertTriangle className="h-4 w-4" />
              </div>
              <div className="text-xs space-y-1">
                <div className="font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5 flex-wrap">
                  <span>Admin Approval Will Be Revoked</span>
                  <span className="text-[10px] font-extrabold uppercase px-1.5 py-0.2 rounded bg-amber-500/30 text-amber-900 dark:text-amber-200">
                    Re-Approval Required
                  </span>
                </div>
                <p className="text-muted leading-relaxed">
                  This claim was previously approved by Company Admin for <strong>{formatCurrency(currentApprovedAmount)}</strong>. Amending this claim will <strong>revoke Admin approval</strong> and set the authorized amount to <strong>{formatCurrency(numNewApproved || 0)}</strong>. The claim will be returned to <strong>Authorized</strong> status and will require Company Admin re-approval before it can be settled or paid.
                </p>
              </div>
            </div>
          )}

          {/* Settle Warning if settled */}
          {isSettled && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-rose-500 flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <div>
                <strong>Locked:</strong> This claim has already been settled in an expense settlement voucher and its approval cannot be amended.
              </div>
            </div>
          )}

          {/* Action Mode Toggle */}
          {!isSettled && (
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-surface-muted border border-border">
              <button
                type="button"
                onClick={() => setActionMode("amend_amount")}
                className={`py-2 px-3 rounded-lg text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-1.5 ${
                  actionMode === "amend_amount"
                    ? "bg-card text-foreground shadow-xs border border-border"
                    : "text-muted hover:text-foreground"
                }`}
              >
                <DollarSign className="h-3.5 w-3.5 text-amber-500" />
                <span>Adjust Amount</span>
              </button>
              <button
                type="button"
                disabled={isDisbursed}
                onClick={() => setActionMode("revert")}
                title={
                  isDisbursed
                    ? "Cannot revert an advance that has already been disbursed"
                    : "Revoke approval and send back to submitted"
                }
                className={`py-2 px-3 rounded-lg text-xs font-semibold transition flex items-center justify-center gap-1.5 ${
                  isDisbursed
                    ? "opacity-40 cursor-not-allowed text-muted"
                    : actionMode === "revert"
                    ? "bg-rose-500/10 text-rose-500 shadow-xs border border-rose-500/30 cursor-pointer"
                    : "text-muted hover:text-foreground cursor-pointer"
                }`}
              >
                <Undo2 className="h-3.5 w-3.5 text-rose-500" />
                <span>Revert Approval</span>
              </button>
            </div>
          )}

          {/* Mode A: Adjust Amount Input */}
          {!isSettled && actionMode === "amend_amount" && (
            <div className="space-y-2 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="amend_portal_approved_amount"
                  className="text-xs font-bold text-foreground flex items-center gap-1.5"
                >
                  <DollarSign className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                  <span>{isAuthAmendment ? "New Authorized Amount" : "New Sanctioned Amount"}</span>
                </label>
                {isAmountValid && numNewApproved !== currentApprovedAmount && (
                  <button
                    type="button"
                    onClick={() => setApprovedAmountStr(String(currentApprovedAmount))}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-muted hover:text-primary transition cursor-pointer"
                    title="Reset to currently approved"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Reset</span>
                  </button>
                )}
              </div>

              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 font-bold text-foreground text-sm">
                  ₹
                </span>
                <input
                  id="amend_portal_approved_amount"
                  type="number"
                  step="0.01"
                  min={isDisbursed ? disbursedAmount : 0}
                  value={approvedAmountStr}
                  onChange={(e) => setApprovedAmountStr(e.target.value)}
                  placeholder="0.00"
                  className="w-full rounded-xl border border-border bg-card pl-7 pr-3 py-2 text-sm font-bold text-foreground placeholder-muted outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500 transition"
                />
              </div>

              {/* Delta Comparison */}
              {isAmountValid && (
                <div className="flex items-center justify-between pt-1 text-[11px]">
                  {delta === 0 ? (
                    <span className="inline-flex items-center gap-1 text-muted font-medium">
                      <span>No change from current approval</span>
                    </span>
                  ) : delta < 0 ? (
                    <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-semibold">
                      <ArrowDownRight className="h-3.5 w-3.5" />
                      <span>
                        {formatCurrency(Math.abs(delta))} reduction ({Math.abs(percentDelta)}%)
                      </span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold">
                      <ArrowUpRight className="h-3.5 w-3.5" />
                      <span>
                        +{formatCurrency(delta)} increase (+{percentDelta}%)
                      </span>
                    </span>
                  )}
                  <span className="text-muted">
                    vs Claimed: {formatCurrency(numNewApproved - originalClaimedAmount)}
                  </span>
                </div>
              )}

              {isDisbursed && numNewApproved < disbursedAmount && (
                <p className="text-[11px] font-medium text-rose-500">
                  Cannot be less than disbursed amount ({formatCurrency(disbursedAmount)}).
                </p>
              )}
            </div>
          )}

          {/* Mode B: Revert Warning */}
          {!isSettled && actionMode === "revert" && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-3.5 space-y-1.5 text-rose-600 dark:text-rose-400">
              <div className="flex items-center gap-1.5 font-bold">
                <AlertTriangle className="h-4 w-4" />
                <span>Revert Approval to {isExpense ? "Submitted" : "Pending"}</span>
              </div>
              <p className="text-[11px] leading-relaxed">
                This action will revoke the previous approval and reset the record back to{" "}
                <strong>{isExpense ? "Submitted" : "Pending"}</strong>. The field executive will be able to review, correct, or resubmit their documentation.
              </p>
            </div>
          )}

          {/* Mandatory Reason */}
          {!isSettled && (
            <div className="space-y-1.5">
              <label
                htmlFor="amend_portal_reason"
                className="text-xs font-bold text-foreground flex items-center justify-between"
              >
                <span>Amendment Justification / Reason *</span>
                <span className="text-[10px] text-muted font-normal">
                  {reason.trim().length} chars (required)
                </span>
              </label>
              <textarea
                id="amend_portal_reason"
                rows={2}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Explain why this approval is being amended or revoked (audit requirement)..."
                className="w-full rounded-xl border border-border bg-card p-2.5 text-xs text-foreground placeholder-muted outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500 transition resize-none"
              />
              {!isReasonValid && reason.length > 0 && (
                <p className="text-[10px] text-rose-500">
                  Please provide a clear reason for the amendment (minimum 3 characters).
                </p>
              )}
            </div>
          )}

          {/* Optional Internal Remarks */}
          {!isSettled && (
            <div className="space-y-1.5">
              <label htmlFor="amend_portal_remarks" className="text-xs font-semibold text-muted">
                Updated Remarks (Optional)
              </label>
              <input
                id="amend_portal_remarks"
                type="text"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Optional internal note..."
                className="w-full rounded-xl border border-border bg-card px-3 py-2 text-xs text-foreground placeholder-muted outline-none focus:border-primary transition"
              />
            </div>
          )}

          {/* Amendment Audit History Toggle */}
          {amendmentHistory.length > 0 && (
            <div className="rounded-xl border border-border bg-surface-muted/30 overflow-hidden">
              <button
                type="button"
                onClick={() => setShowHistory((prev) => !prev)}
                className="w-full flex items-center justify-between p-3 text-xs font-semibold text-muted hover:text-foreground transition cursor-pointer"
              >
                <div className="flex items-center gap-1.5">
                  <History className="h-4 w-4 text-amber-500" />
                  <span>View Amendment History ({amendmentHistory.length})</span>
                </div>
                <span className="text-[10px] text-primary underline">
                  {showHistory ? "Hide" : "Show"}
                </span>
              </button>

              {showHistory && (
                <div className="p-3 pt-0 space-y-2 border-t border-border/50 divide-y divide-border/40">
                  {amendmentHistory.map((rec, idx) => {
                    const amendedByName =
                      typeof rec.amended_by === "object" && rec.amended_by
                        ? (rec.amended_by as any).name || (rec.amended_by as any).email
                        : "Authority";
                    return (
                      <div key={rec._id || idx} className="pt-2 text-[11px] space-y-1">
                        <div className="flex justify-between items-center text-muted">
                          <span className="font-semibold text-foreground flex items-center gap-1">
                            <ShieldCheck className="h-3 w-3 text-amber-500" />
                            <span>{amendedByName}</span>
                          </span>
                          <span className="text-[10px] flex items-center gap-1">
                            <Clock className="h-2.5 w-2.5" />
                            <span>
                              {rec.amended_at
                                ? new Date(rec.amended_at).toLocaleString()
                                : "Earlier"}
                            </span>
                          </span>
                        </div>
                        <div className="text-foreground">
                          {rec.action === "status_reverted" ? (
                            <span className="text-rose-500 font-semibold">
                              Approval Revoked & Reverted
                            </span>
                          ) : (
                            <span>
                              Sanctioned:{" "}
                              <span className="line-through text-muted">
                                {formatCurrency(rec.previous_approved_amount ?? 0)}
                              </span>{" "}
                              →{" "}
                              <strong className="text-emerald-600 dark:text-emerald-400">
                                {formatCurrency(rec.new_approved_amount ?? 0)}
                              </strong>
                            </span>
                          )}
                        </div>
                        <p className="text-muted italic bg-surface-muted p-1.5 rounded-lg border border-border/40">
                          &ldquo;{rec.reason}&rdquo;
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 border-t border-border px-5 py-3.5 bg-surface-muted/20">
          <button
            type="button"
            onClick={onClose}
            disabled={isLoading}
            className="rounded-xl border border-border px-4 py-2 text-xs font-semibold text-muted hover:bg-surface-muted hover:text-foreground transition cursor-pointer"
          >
            Cancel
          </button>
          {!isSettled && (
            <button
              type="button"
              disabled={!canSubmit}
              onClick={handleSubmit}
              className={`inline-flex items-center gap-1.5 rounded-xl px-5 py-2 text-xs font-bold text-white transition shadow-xs cursor-pointer ${
                !canSubmit
                  ? "opacity-50 cursor-not-allowed bg-muted"
                  : actionMode === "revert"
                  ? "bg-rose-600 hover:bg-rose-700 active:scale-95"
                  : "bg-amber-600 hover:bg-amber-700 active:scale-95"
              }`}
            >
              {isLoading ? (
                <span>Saving...</span>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  <span>
                    {actionMode === "revert"
                      ? isManagerRevokingApproval
                        ? "Revoke Approval & Revert to Submitted"
                        : "Confirm Revocation"
                      : isManagerRevokingApproval
                      ? "Revoke Approval & Request Admin Re-Approval"
                      : isAuthAmendment
                      ? "Confirm Authorization Amendment"
                      : "Confirm Amendment"}
                  </span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default AmendApprovalModal;
