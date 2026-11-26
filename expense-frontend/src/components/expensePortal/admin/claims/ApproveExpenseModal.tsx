"use client";

import React, { useState, useEffect } from "react";
import { X, CheckCircle2, MessageSquare, DollarSign, RotateCcw, AlertTriangle, ArrowDownRight, ArrowUpRight } from "lucide-react";
import { formatCurrency, formatPlanDate, EXPENSE_CATEGORY_LABELS } from "@/components/expensePortal/shared/workPlanUtils";
import type { WorkPlanExpenseRecord } from "@/types/workPlanner";

interface ApproveExpenseModalProps {
  expense: { planId: string; expense: WorkPlanExpenseRecord } | null;
  open: boolean;
  isLoading?: boolean;
  onClose: () => void;
  onConfirm: (remarks?: string, approvedAmount?: number) => void | Promise<void>;
}

export function ApproveExpenseModal({
  expense,
  open,
  isLoading,
  onClose,
  onConfirm,
}: ApproveExpenseModalProps) {
  const [remarks, setRemarks] = useState("");
  const [approvedAmountStr, setApprovedAmountStr] = useState<string>("");

  const exp = expense?.expense;
  const claimedAmount = Number(exp?.amount) || 0;

  useEffect(() => {
    if (open && exp) {
      setRemarks((exp as any).admin_remarks || "");
      const initialApproved =
        exp.approved_amount != null
          ? exp.approved_amount
          : (exp as any).authorized_amount != null
          ? (exp as any).authorized_amount
          : claimedAmount;
      setApprovedAmountStr(String(initialApproved));
    }
  }, [open, exp, claimedAmount]);

  if (!open || !expense || !exp) return null;

  const categoryName = EXPENSE_CATEGORY_LABELS[exp.category] || exp.category;
  const salesUserName =
    typeof exp.sales_user === "object" && exp.sales_user
      ? exp.sales_user.name
      : "Executive";

  const numApproved = parseFloat(approvedAmountStr);
  const isApprovedValid = !isNaN(numApproved) && numApproved >= 0;
  const delta = isApprovedValid ? numApproved - claimedAmount : 0;
  const percentDelta = claimedAmount > 0 && isApprovedValid ? Math.round((delta / claimedAmount) * 100) : 0;

  function handleResetToClaimed() {
    setApprovedAmountStr(String(claimedAmount));
  }

  function handleSubmit() {
    if (!isApprovedValid) return;
    const finalAmount = Math.round(numApproved * 100) / 100;
    void onConfirm(remarks.trim() || undefined, finalAmount);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-5 py-4 bg-emerald-500/10">
          <div className="flex items-center gap-2.5">
            <div className="rounded-xl bg-emerald-600 p-2 text-white shadow-xs">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-foreground">Approve Expense Claim</h2>
              <p className="text-xs text-muted">{categoryName} Claim</p>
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
        <div className="p-5 space-y-4 text-xs">
          <p className="text-foreground">
            Reviewing expense claim submitted by{" "}
            <span className="font-semibold text-foreground">{salesUserName}</span>. You can approve the full claimed amount or specify an adjusted approved figure.
          </p>

          {/* Claim Summary Box */}
          <div className="rounded-xl border border-border bg-surface-muted/50 p-3.5 space-y-2">
            <div className="flex justify-between items-center">
              <span className="text-muted">Claimed by User:</span>
              <span className="font-bold text-foreground text-sm">{formatCurrency(claimedAmount)}</span>
            </div>
            {(exp as any).authorized_amount != null && (
              <div className="flex justify-between items-center rounded-lg bg-indigo-500/10 border border-indigo-500/20 px-2.5 py-1.5">
                <div>
                  <span className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 block">
                    Manager Authorized:
                  </span>
                  {(exp as any).authorized_by && (
                    <span className="text-[10px] text-muted block">
                      by {(exp as any).authorized_by.name || (exp as any).authorized_by.email || "Manager"}
                    </span>
                  )}
                </div>
                <span className="font-bold text-indigo-700 dark:text-indigo-400 text-sm">
                  {formatCurrency((exp as any).authorized_amount)}
                </span>
              </div>
            )}
            {exp.manager_remarks && (
              <div className="pt-1 border-t border-border/50 text-[11px]">
                <span className="text-muted block text-[10px] uppercase font-semibold">Manager Remarks:</span>
                <p className="font-medium text-foreground mt-0.5 line-clamp-2 italic">"{exp.manager_remarks}"</p>
              </div>
            )}
            <div className="flex justify-between items-center">
              <span className="text-muted">Expense Date:</span>
              <span className="font-medium text-foreground">{formatPlanDate(exp.expense_date)}</span>
            </div>
            {exp.description && (
              <div className="pt-1.5 border-t border-border/50">
                <span className="text-muted block text-[10px] uppercase font-semibold">Description:</span>
                <p className="font-medium text-foreground mt-0.5 line-clamp-2">{exp.description}</p>
              </div>
            )}
          </div>

          {/* Approved Amount Input */}
          <div className="space-y-2 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3.5">
            <div className="flex items-center justify-between">
              <label htmlFor="approved_amount_input" className="text-xs font-bold text-foreground flex items-center gap-1.5">
                <DollarSign className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <span>Sanctioned / Approved Amount</span>
              </label>
              {isApprovedValid && numApproved !== claimedAmount && (
                <button
                  type="button"
                  onClick={handleResetToClaimed}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-muted hover:text-primary transition cursor-pointer"
                  title="Reset to claimed amount"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Reset ({formatCurrency(claimedAmount)})</span>
                </button>
              )}
            </div>

            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 font-bold text-foreground text-sm">
                ₹
              </span>
              <input
                id="approved_amount_input"
                type="number"
                step="0.01"
                min="0"
                value={approvedAmountStr}
                onChange={(e) => setApprovedAmountStr(e.target.value)}
                placeholder="0.00"
                className="w-full rounded-xl border border-border bg-card pl-7 pr-3 py-2 text-sm font-bold text-foreground placeholder-muted outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 transition"
              />
            </div>

            {/* Delta Status Badge */}
            {isApprovedValid && (
              <div className="flex items-center justify-between pt-1 text-[11px]">
                {delta === 0 ? (
                  <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Full amount approved ({formatCurrency(numApproved)})</span>
                  </span>
                ) : delta < 0 ? (
                  <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-semibold">
                    <ArrowDownRight className="h-3.5 w-3.5" />
                    <span>{formatCurrency(Math.abs(delta))} less than claimed ({percentDelta}%)</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400 font-semibold">
                    <ArrowUpRight className="h-3.5 w-3.5" />
                    <span>+{formatCurrency(delta)} more than claimed (+{percentDelta}%)</span>
                  </span>
                )}
                <span className="text-muted">Settlement basis</span>
              </div>
            )}

            {!isApprovedValid && (
              <p className="text-[11px] font-medium text-rose-500 flex items-center gap-1">
                <AlertTriangle className="h-3.5 w-3.5" />
                <span>Please enter a valid non-negative approved amount.</span>
              </p>
            )}
          </div>

          {/* Remarks Input */}
          <div className="space-y-1.5 pt-0.5">
            <label className="text-xs font-bold text-foreground flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <MessageSquare className="h-3.5 w-3.5 text-primary" />
                <span>Approval Remarks / Audit Notes</span>
              </span>
              <span className="text-[10px] text-muted">Optional</span>
            </label>
            <textarea
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Add audit notes, reasons for deduction/adjustment, or approval comments..."
              rows={2}
              className="w-full rounded-xl border border-border bg-surface-muted px-3 py-2 text-xs text-foreground placeholder-muted outline-none focus:border-primary focus:ring-1 focus:ring-primary transition"
            />
          </div>

          <p className="text-[11px] text-muted">
            Once approved, the payable settlement liability to this executive will be locked at{" "}
            <strong className="text-foreground">{formatCurrency(isApprovedValid ? numApproved : 0)}</strong>.
          </p>

          {/* Footer */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
            <button
              type="button"
              onClick={onClose}
              disabled={isLoading}
              className="rounded-xl border border-border px-4 py-2 font-semibold text-muted hover:bg-surface-muted hover:text-foreground transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={isLoading || !isApprovedValid}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 active:scale-95 transition shadow-xs cursor-pointer"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>{isLoading ? "Approving..." : `Approve ${formatCurrency(isApprovedValid ? numApproved : 0)}`}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
