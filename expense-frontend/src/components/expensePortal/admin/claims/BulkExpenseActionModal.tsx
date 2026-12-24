"use client";

import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, ShieldCheck, XCircle, RotateCcw } from "lucide-react";
import {
  EXPENSE_CATEGORY_LABELS,
  formatCurrency,
  formatPlanDate,
  renderExpenseStatusBadge,
  stripHtml,
} from "@/components/expensePortal/shared/workPlanUtils";

export type BulkExpenseActionMode = "authorize" | "approve" | "reject" | "revert";

export interface BulkExpenseActionTarget {
  mode: BulkExpenseActionMode;
  expenseIds: string[];
  expenses: any[];
  totalAmount: number;
  userName?: string;
}

export interface BulkExpenseActionModalProps {
  open: boolean;
  target: BulkExpenseActionTarget | null;
  isLoading: boolean;
  onClose: () => void;
  onConfirm: (remarksOrReason: string, amounts?: Record<string, number>) => void | Promise<void>;
}

const MODE_CONFIG: Record<
  BulkExpenseActionMode,
  {
    title: string;
    subtitle: string;
    headerBg: string;
    borderClass: string;
    iconBg: string;
    buttonBg: string;
    buttonLabel: string;
    loadingLabel: string;
    fieldLabel: string;
    placeholder: string;
    requireReason: boolean;
    editableAmountLabel?: string;
    Icon: typeof CheckCircle2;
  }
> = {
  authorize: {
    title: "Bulk Authorize Claims",
    subtitle: "Review and optionally adjust each claim's authorized amount before forwarding to Admin.",
    headerBg: "bg-indigo-500/10",
    borderClass: "border-indigo-500/30",
    iconBg: "bg-indigo-500/15 text-indigo-600 dark:text-indigo-400",
    buttonBg: "bg-indigo-600 hover:bg-indigo-700",
    buttonLabel: "Authorize All",
    loadingLabel: "Authorizing…",
    fieldLabel: "Authorization remarks (optional)",
    placeholder: "Optional remarks for these authorized claims...",
    requireReason: false,
    editableAmountLabel: "Authorized (₹)",
    Icon: ShieldCheck,
  },
  approve: {
    title: "Bulk Approve Claims",
    subtitle: "Review and optionally adjust each claim's final sanctioned amount before approval.",
    headerBg: "bg-emerald-500/10",
    borderClass: "border-emerald-500/30",
    iconBg: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
    buttonBg: "bg-emerald-600 hover:bg-emerald-700",
    buttonLabel: "Approve All",
    loadingLabel: "Approving…",
    fieldLabel: "Approval remarks (optional)",
    placeholder: "Optional sanction remarks for these approved claims...",
    requireReason: false,
    editableAmountLabel: "Approved (₹)",
    Icon: CheckCircle2,
  },
  reject: {
    title: "Bulk Reject Claims",
    subtitle: "Reject all listed claims. The claimant(s) will be notified with the rejection reason.",
    headerBg: "bg-rose-500/10",
    borderClass: "border-rose-500/30",
    iconBg: "bg-rose-500/15 text-rose-600 dark:text-rose-400",
    buttonBg: "bg-rose-600 hover:bg-rose-700",
    buttonLabel: "Reject All",
    loadingLabel: "Rejecting…",
    fieldLabel: "Rejection reason *",
    placeholder: "Why are these expense claims being rejected?",
    requireReason: true,
    Icon: XCircle,
  },
  revert: {
    title: "Bulk Restore Rejected Claims",
    subtitle: "Restore all listed rejected claims back to Submitted status for re-evaluation.",
    headerBg: "bg-amber-500/10",
    borderClass: "border-amber-500/30",
    iconBg: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
    buttonBg: "bg-amber-600 hover:bg-amber-700",
    buttonLabel: "Restore All to Submitted",
    loadingLabel: "Restoring…",
    fieldLabel: "Reason for restoring (optional)",
    placeholder: "Optional note on why these rejected claims are being restored...",
    requireReason: false,
    Icon: RotateCcw,
  },
};

export function BulkExpenseActionModal({
  open,
  target,
  isLoading,
  onClose,
  onConfirm,
}: BulkExpenseActionModalProps) {
  const [text, setText] = useState("");
  const [amountInputs, setAmountInputs] = useState<Record<string, string>>({});

  const isAmountEditable = target?.mode === "authorize" || target?.mode === "approve";

  useEffect(() => {
    if (!open || !target) {
      setText("");
      setAmountInputs({});
      return;
    }
    setText("");
    const init: Record<string, string> = {};
    for (const exp of target.expenses || []) {
      const id = String(exp?._id || exp?.id || "");
      if (!id) continue;
      const claimed = Number(exp?.amount || 0);
      const defaultAmt =
        target.mode === "authorize"
          ? exp?.authorized_amount != null
            ? Number(exp.authorized_amount)
            : claimed
          : target.mode === "approve"
          ? exp?.approved_amount != null
            ? Number(exp.approved_amount)
            : exp?.authorized_amount != null
            ? Number(exp.authorized_amount)
            : claimed
          : claimed;
      init[id] = String(defaultAmt);
    }
    setAmountInputs(init);
  }, [open, target]);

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

  const { totalClaimed, totalEdited, hasInvalidAmount, parsedAmounts } = useMemo(() => {
    const expenses = target?.expenses || [];
    let claimedSum = 0;
    let editedSum = 0;
    let invalid = false;
    const map: Record<string, number> = {};

    for (const exp of expenses) {
      const id = String(exp?._id || exp?.id || "");
      const claimed = Number(exp?.amount || 0);
      claimedSum += claimed;

      if (isAmountEditable && id) {
        const raw = amountInputs[id];
        const parsed = raw === "" || raw === undefined ? NaN : Number(raw);
        if (isNaN(parsed) || parsed < 0 || parsed > claimed) {
          invalid = true;
        } else {
          editedSum += parsed;
          map[id] = parsed;
        }
      } else {
        editedSum += claimed;
      }
    }

    return {
      totalClaimed: claimedSum,
      totalEdited: editedSum,
      hasInvalidAmount: invalid,
      parsedAmounts: map,
    };
  }, [target, amountInputs, isAmountEditable]);

  if (!open || !target) return null;

  const cfg = MODE_CONFIG[target.mode];
  const Icon = cfg.Icon;
  const isSubmitDisabled =
    isLoading ||
    (cfg.requireReason && !text.trim()) ||
    (isAmountEditable && hasInvalidAmount);

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4 backdrop-blur-xs animate-in fade-in duration-200"
      role="presentation"
      onClick={() => !isLoading && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        className={`w-full sm:max-w-3xl max-h-[92vh] flex flex-col overflow-hidden rounded-t-3xl sm:rounded-2xl border ${cfg.borderClass} bg-card shadow-2xl animate-in slide-in-from-bottom sm:zoom-in-95 duration-200`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile Drag Indicator Handle */}
        <div className="flex justify-center pt-2.5 pb-1 sm:hidden">
          <div className="h-1.5 w-12 rounded-full bg-border" />
        </div>

        <div className={`border-b border-border px-4 sm:px-5 py-3.5 sm:py-4 ${cfg.headerBg} flex items-center gap-2.5 shrink-0`}>
          <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${cfg.iconBg}`}>
            <Icon className="h-4.5 w-4.5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-foreground">
              {cfg.title}
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              {cfg.subtitle}
            </p>
          </div>
        </div>

        <div className="px-4 sm:px-5 py-3.5 sm:py-4 space-y-3 overflow-y-auto flex-1">
          {/* Summary Bar */}
          <div className="rounded-xl border border-border bg-surface-muted/50 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div>
              {target.userName && (
                <div className="font-bold text-foreground">{target.userName}</div>
              )}
              <div className="text-muted">
                <span className="font-semibold text-foreground">{target.expenseIds.length}</span>{" "}
                claim{target.expenseIds.length !== 1 ? "s" : ""} selected
              </div>
            </div>
            <div className="flex items-center gap-4">
              <div className="text-right">
                <div className="text-[10px] uppercase tracking-wider text-muted font-semibold">Total Claimed</div>
                <div className="text-sm font-bold text-foreground">
                  {formatCurrency(totalClaimed)}
                </div>
              </div>
              {isAmountEditable && (
                <div className="text-right">
                  <div className="text-[10px] uppercase tracking-wider text-muted font-semibold">
                    {target.mode === "authorize" ? "Total Authorized" : "Total Approved"}
                  </div>
                  <div className="text-sm font-extrabold text-primary">
                    {formatCurrency(totalEdited)}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Inline Expenses Table */}
          {target.expenses && target.expenses.length > 0 && (
            <div className="rounded-xl border border-border overflow-hidden">
              <div className="max-h-64 overflow-y-auto overflow-x-auto">
                <table className="w-full text-left text-xs text-muted">
                  <thead className="sticky top-0 z-10 border-b border-border bg-surface-muted text-[10px] font-semibold uppercase text-foreground">
                    <tr>
                      <th className="px-3 py-2">Date</th>
                      <th className="px-3 py-2">Category</th>
                      <th className="px-3 py-2">Description</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2 text-right">Claimed</th>
                      {target.mode === "approve" && (
                        <th className="px-3 py-2 text-right">Authorized</th>
                      )}
                      {isAmountEditable && (
                        <th className="px-3 py-2 text-right w-36">{cfg.editableAmountLabel}</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60 bg-card">
                    {target.expenses.map((exp: any, idx: number) => {
                      const id = String(exp?._id || exp?.id || idx);
                      const claimed = Number(exp?.amount || 0);
                      const authorized = exp?.authorized_amount != null ? Number(exp.authorized_amount) : null;
                      const cat = EXPENSE_CATEGORY_LABELS[exp?.category] || exp?.category || "—";
                      const rawInput = amountInputs[id] ?? "";
                      const numVal = rawInput === "" ? NaN : Number(rawInput);
                      const rowInvalid = isAmountEditable && (isNaN(numVal) || numVal < 0 || numVal > claimed);

                      return (
                        <tr key={id} className="hover:bg-surface-muted/30">
                          <td className="px-3 py-2 whitespace-nowrap text-foreground font-medium">
                            {formatPlanDate(exp?.expense_date || exp?.createdAt)}
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap">
                            <div className="font-semibold text-foreground">{cat}</div>
                            {exp?.sub_category && (
                              <div className="text-[10px] text-muted">{exp.sub_category}</div>
                            )}
                          </td>
                          <td className="px-3 py-2 max-w-[200px]">
                            <div className="truncate text-foreground">
                              {exp?.description ? stripHtml(exp.description) : "—"}
                            </div>
                            {target.mode === "revert" && exp?.rejection_reason && (
                              <div className="truncate text-[10px] text-rose-500">
                                Rejected: {exp.rejection_reason}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap">
                            {renderExpenseStatusBadge(exp?.status, exp?.is_amended, exp?.is_authorization_amended)}
                          </td>
                          <td className="px-3 py-2 text-right whitespace-nowrap font-medium text-foreground">
                            {formatCurrency(claimed)}
                          </td>
                          {target.mode === "approve" && (
                            <td className="px-3 py-2 text-right whitespace-nowrap text-indigo-600 dark:text-indigo-400 font-semibold">
                              {authorized != null ? formatCurrency(authorized) : "—"}
                            </td>
                          )}
                          {isAmountEditable && (
                            <td className="px-3 py-1.5 text-right whitespace-nowrap">
                              <input
                                type="number"
                                min={0}
                                max={claimed}
                                step="any"
                                value={rawInput}
                                onChange={(e) =>
                                  setAmountInputs((prev) => ({
                                    ...prev,
                                    [id]: e.target.value,
                                  }))
                                }
                                className={`w-28 rounded-lg border px-2 py-1 text-right text-xs font-bold outline-none transition ${
                                  rowInvalid
                                    ? "border-rose-500 bg-rose-500/10 text-rose-600"
                                    : "border-border bg-surface-muted text-foreground focus:border-primary"
                                }`}
                                title={`Enter amount between 0 and ${claimed}`}
                              />
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {hasInvalidAmount && isAmountEditable && (
                <div className="border-t border-rose-500/20 bg-rose-500/10 px-3 py-1.5 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                  Each edited amount must be between ₹0 and its claimed amount.
                </div>
              )}
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-muted">
              {cfg.fieldLabel}
            </label>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={2}
              className="w-full rounded-xl border border-border bg-surface-muted px-3 py-2 text-xs sm:text-sm text-foreground outline-none focus:border-primary leading-relaxed"
              placeholder={cfg.placeholder}
            />
          </div>
        </div>

        <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center sm:justify-end gap-2 border-t border-border px-4 sm:px-5 py-3 bg-surface-muted/50 shrink-0">
          <button
            type="button"
            disabled={isLoading}
            onClick={onClose}
            className="w-full sm:w-auto rounded-xl border border-border bg-card px-4 py-2.5 text-xs sm:text-sm font-semibold text-foreground transition hover:bg-surface-muted active:scale-[0.98] disabled:opacity-50 cursor-pointer text-center"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isSubmitDisabled}
            onClick={() => void onConfirm(text.trim(), isAmountEditable ? parsedAmounts : undefined)}
            className={`w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl px-5 py-2.5 text-xs sm:text-sm font-bold text-white transition active:scale-[0.98] disabled:opacity-50 cursor-pointer shadow-md ${cfg.buttonBg}`}
          >
            <Icon className="h-3.5 w-3.5" />
            {isLoading ? cfg.loadingLabel : `${cfg.buttonLabel} (${target.expenseIds.length})`}
          </button>
        </div>
      </div>
    </div>
  );
}
