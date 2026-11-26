"use client";

import React, { useState, useEffect } from "react";
import { X, CheckCircle2, MessageSquare, DollarSign, RotateCcw, ShieldCheck, ArrowDownRight, ArrowUpRight } from "lucide-react";
import { formatCurrency, formatPlanDate, EXPENSE_CATEGORY_LABELS } from "@/components/expensePortal/shared/workPlanUtils";
import type { WorkPlanExpenseRecord } from "@/types/workPlanner";

interface AuthorizeExpenseModalProps {
  expense: { planId: string; expense: WorkPlanExpenseRecord } | null;
  open: boolean;
  isLoading?: boolean;
  onClose: () => void;
  onConfirm: (remarks?: string, authorizedAmount?: number) => void | Promise<void>;
}

export function AuthorizeExpenseModal({
  expense,
  open,
  isLoading,
  onClose,
  onConfirm,
}: AuthorizeExpenseModalProps) {
  const [remarks, setRemarks] = useState("");
  const [authorizedAmountStr, setAuthorizedAmountStr] = useState<string>("");

  const exp = expense?.expense;
  const claimedAmount = Number(exp?.amount) || 0;

  useEffect(() => {
    if (open && exp) {
      setRemarks(exp.manager_remarks || "");
      const initialAuthorized = exp.authorized_amount != null ? exp.authorized_amount : claimedAmount;
      setAuthorizedAmountStr(String(initialAuthorized));
    }
  }, [open, exp, claimedAmount]);

  if (!open || !expense || !exp) return null;

  const categoryName = EXPENSE_CATEGORY_LABELS[exp.category] || exp.category;
  const salesUserName =
    typeof exp.sales_user === "object" && exp.sales_user
      ? exp.sales_user.name
      : "Executive";

  const numAuthorized = parseFloat(authorizedAmountStr);
  const isAuthorizedValid = !isNaN(numAuthorized) && numAuthorized >= 0 && numAuthorized <= claimedAmount;
  const delta = isAuthorizedValid ? numAuthorized - claimedAmount : 0;
  const percentDelta = claimedAmount > 0 && isAuthorizedValid ? Math.round((delta / claimedAmount) * 100) : 0;

  function handleResetToClaimed() {
    setAuthorizedAmountStr(String(claimedAmount));
  }

  function handleSubmit() {
    if (!isAuthorizedValid) return;
    const finalAmount = Math.round(numAuthorized * 100) / 100;
    void onConfirm(remarks.trim() || undefined, finalAmount);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-5 py-4 bg-indigo-500/10">
          <div className="flex items-center gap-2.5">
            <div className="rounded-xl bg-indigo-600 p-2 text-white shadow-xs">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-foreground">Authorize Expense Claim</h2>
              <p className="text-xs text-muted">Tier-1 Line Manager Review • {categoryName}</p>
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
            Authorizing expense claim submitted by{" "}
            <span className="font-semibold text-foreground">{salesUserName}</span>. Once authorized, it moves to Admin for final sanction and approval.
          </p>

          {/* Claim Summary Box */}
          <div className="rounded-xl border border-border bg-surface-muted/50 p-3.5 space-y-2">
            <div className="flex justify-between items-center">
              <span className="text-muted">Claimed by User:</span>
              <span className="font-bold text-foreground text-sm">{formatCurrency(claimedAmount)}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-muted">Expense Date:</span>
              <span className="font-medium text-foreground">{formatPlanDate(exp.expense_date)}</span>
            </div>
            {exp.vendor_name && (
              <div className="flex justify-between items-center">
                <span className="text-muted">Vendor:</span>
                <span className="font-medium text-foreground">{exp.vendor_name}</span>
              </div>
            )}
            {exp.description && (
              <div className="pt-1.5 border-t border-border/50">
                <span className="text-muted block text-[10px] uppercase font-semibold">Description:</span>
                <p className="font-medium text-foreground mt-0.5 line-clamp-2">{exp.description}</p>
              </div>
            )}
          </div>

          {/* Authorized Amount Input */}
          <div className="space-y-2 rounded-xl border border-indigo-500/30 bg-indigo-500/5 p-3.5">
            <div className="flex items-center justify-between">
              <label htmlFor="authorized_amount_input" className="text-xs font-bold text-foreground flex items-center gap-1.5">
                <DollarSign className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                <span>Authorized Amount</span>
              </label>
              {isAuthorizedValid && numAuthorized !== claimedAmount && (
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
                id="authorized_amount_input"
                type="number"
                step="0.01"
                min="0"
                max={claimedAmount}
                value={authorizedAmountStr}
                onChange={(e) => setAuthorizedAmountStr(e.target.value)}
                placeholder="0.00"
                className="w-full rounded-xl border border-border bg-card pl-7 pr-3 py-2 text-sm font-bold text-foreground placeholder-muted outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition"
              />
            </div>

            {/* Delta Status Badge */}
            {isAuthorizedValid && (
              <div className="flex items-center justify-between pt-1 text-[11px]">
                {delta === 0 ? (
                  <span className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 font-semibold">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Full claimed amount authorized ({formatCurrency(numAuthorized)})</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-400">
                    <ArrowDownRight className="h-3.5 w-3.5" />
                    <span>Deduction: {formatCurrency(Math.abs(delta))} ({Math.abs(percentDelta)}% cut)</span>
                  </span>
                )}
              </div>
            )}
            {numAuthorized > claimedAmount && (
              <p className="text-[11px] text-rose-500 font-semibold">
                Authorized amount cannot exceed claimed amount ({formatCurrency(claimedAmount)}).
              </p>
            )}
          </div>

          {/* Manager Remarks */}
          <div className="space-y-1.5">
            <label htmlFor="auth_remarks_input" className="text-xs font-semibold text-foreground flex items-center gap-1.5">
              <MessageSquare className="h-3.5 w-3.5 text-muted" />
              <span>Manager Remarks / Notes</span>
              <span className="text-[11px] text-muted font-normal">(Optional)</span>
            </label>
            <textarea
              id="auth_remarks_input"
              rows={3}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Add verification notes, justification for amount adjustments, or instructions..."
              className="w-full rounded-xl border border-border bg-card p-3 text-xs text-foreground placeholder-muted outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 resize-none transition"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 border-t border-border px-5 py-3.5 bg-surface-muted/30">
          <button
            type="button"
            onClick={onClose}
            disabled={isLoading}
            className="rounded-xl border border-border px-4 py-2 text-xs font-semibold text-muted hover:bg-surface-muted hover:text-foreground transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={isLoading || !isAuthorizedValid}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 active:scale-95 disabled:opacity-50 disabled:pointer-events-none transition shadow-sm cursor-pointer"
          >
            {isLoading ? (
              <span>Authorizing...</span>
            ) : (
              <>
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Authorize Claim</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
