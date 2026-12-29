"use client";

import { useState } from "react";
import { Pencil, Plus, Trash2, Paperclip, Eye, AlertCircle } from "lucide-react";
import { resolvePublicAssetUrl, withFileAccessToken } from "@/lib/env";
import { toast } from "sonner";
import {
  useAddExpenseMutation,
  useUpdateExpenseMutation,
  useRemoveExpenseMutation,
  useSubmitExpenseMutation,
  useSubmitAllExpensesMutation,
  useGetUserSettingsQuery,
  useGetPortalSettingsQuery,
} from "@/store/api/workPlannerApiSlice";
import { getPortalAdminSettings } from "@/utils/portalAdminSettings";
import { isWpElevated, readSessionFromStorage } from "@/utils/authStorage";
import type { WorkPlanExpenseRecord, WorkPlanRecord, WorkPlanExpenseAttachment } from "@/types/workPlanner";
import { ExpenseFormModal, type ExpenseFormPayload } from "./ExpenseFormModal";
import { ConfirmDeleteModal } from "../shared/ConfirmDeleteModal";
import { FilePreviewModal, useFilePreview } from "../shared/FilePreviewModal";
import { canAddExpenseForPlanDate, expenseAddWindowHint, formatPlanDate } from "../shared/workPlanUtils";

export type ExpenseListSectionProps = {
  plan: WorkPlanRecord;
  isManager?: boolean;
  onRefresh?: () => void | Promise<void>;
};

function formatMoney(n?: number) {
  const v = Number(n) || 0;
  return v.toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

function statusBadge(status?: string, isAmended?: boolean) {
  const s = status || "draft";
  const styles: Record<string, string> = {
    draft: "bg-surface-muted text-muted",
    submitted: "bg-primary/10 text-primary",
    approved: "bg-emerald-500/10 text-emerald-500",
    rejected: "bg-rose-500/10 text-rose-500",
  };
  return (
    <div className="inline-flex items-center gap-1">
      <span
        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${styles[s] || styles.draft}`}
      >
        {s === "submitted" ? "Pending Approval" : s}
      </span>
      {isAmended ? (
        <span
          className="inline-flex rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-extrabold text-amber-600 dark:text-amber-400 border border-amber-500/30"
          title="This expense claim approval has been amended"
        >
          Amended
        </span>
      ) : null}
    </div>
  );
}

function extractErrorMsg(err: unknown, fallback: string): string {
  if (!err) return fallback;
  const anyErr = err as any;
  return anyErr?.data?.message || anyErr?.data?.error || anyErr?.message || (err instanceof Error ? err.message : fallback);
}

export function ExpenseListSection({
  plan,
  isManager: isManagerProp,
  onRefresh,
}: ExpenseListSectionProps) {
  const sessionUser = readSessionFromStorage()?.user;
  const sessionToken = readSessionFromStorage()?.token;
  const isElevated = isWpElevated(sessionUser);
  const isManager = isManagerProp ?? isElevated;
  const { previewDoc, previewBlobUrl, previewLoading, openPreview, closePreview, downloadFile } =
    useFilePreview(sessionToken);
  const [formOpen, setFormOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<WorkPlanExpenseRecord | null>(null);
  const [deleteTargetExpense, setDeleteTargetExpense] = useState<WorkPlanExpenseRecord | null>(null);
  const [loading, setLoading] = useState(false);

  const [addExpenseMut] = useAddExpenseMutation();
  const [updateExpenseMut] = useUpdateExpenseMutation();
  const [removeExpenseMut] = useRemoveExpenseMutation();
  const [submitExpenseMut] = useSubmitExpenseMutation();
  const [submitAllExpensesMut] = useSubmitAllExpensesMutation();

  const expenses = plan.expenses || [];
  const planId = plan._id || plan.id || "";
  const visits = plan.visits || [];

  const isPlanCompleted = plan.status === "completed";
  const planSalesUserId =
    typeof plan.sales_user === "object" && plan.sales_user
      ? String(plan.sales_user._id || plan.sales_user.id || "")
      : String(plan.sales_user || "");
  const { data: userSettingsData } = useGetUserSettingsQuery(planSalesUserId, {
    skip: !planSalesUserId,
  });
  const { data: portalSettingsData } = useGetPortalSettingsQuery(undefined);
  const effectivePolicy =
    (userSettingsData as any)?.effectivePolicies ||
    portalSettingsData ||
    getPortalAdminSettings();
  const expenseTemplate = (userSettingsData as any)?.expenseTemplate || null;
  const effectiveExpenseRules: Array<any> = Array.isArray((userSettingsData as any)?.effectiveExpenseRules)
    ? (userSettingsData as any).effectiveExpenseRules
    : [];
  const expenseWindowDays = Math.max(1, Number(effectivePolicy?.expenseSubmissionWindowDays ?? 3));
  const bikeRate = expenseTemplate ? Number(effectivePolicy?.fuelRateTwoWheelerPerKm ?? 0) : 0;
  const fourWheelerRate = expenseTemplate ? Number(effectivePolicy?.fuelRateFourWheelerPerKm ?? 0) : 0;
  const dailyOutstationLimit = expenseTemplate ? Number(effectivePolicy?.dailyOutstationAllowanceLimit ?? 0) : 0;
  const receiptThreshold = expenseTemplate ? Number(effectivePolicy?.receiptRequiredThresholdAmount ?? 0) : 0;
  const twoLevelApproval = expenseTemplate ? Boolean(effectivePolicy?.twoLevelApprovalRequired) : false;

  function matchExpenseRule(exp: WorkPlanExpenseRecord) {
    if (!effectiveExpenseRules.length) return null;
    const cat = String(exp.category || "");
    const sub = String(exp.sub_category || "").toLowerCase();
    return (
      effectiveExpenseRules.find(
        (r) =>
          r.category === cat &&
          r.sub_category &&
          sub &&
          String(r.sub_category).toLowerCase() === sub
      ) ||
      effectiveExpenseRules.find((r) => r.category === cat && !r.sub_category) ||
      null
    );
  }

  const windowOpen = isElevated || canAddExpenseForPlanDate(plan.plan_date, new Date(), expenseWindowDays);
  const windowHint = isElevated
    ? "Elevated Authority: You can add and edit expense claims anytime for yourself and subordinates without date restrictions."
    : expenseAddWindowHint(plan.plan_date, expenseWindowDays);

  const canAddExpense = windowOpen;
  const disabledReason = !windowOpen ? windowHint : "";

  const draftCount = expenses.filter((e) => e.status === "draft" || e.status === "rejected").length;
  const submittedCount = expenses.filter((e) => e.status === "submitted").length;

  async function handleAddOrUpdate(payload: ExpenseFormPayload) {
    setLoading(true);
    try {
      if (editingExpense) {
        await updateExpenseMut({
          planId,
          expenseId: editingExpense._id || editingExpense.id || "",
          body: payload,
        }).unwrap();
        toast.success("Expense updated successfully");
      } else {
        await addExpenseMut({ planId, body: payload }).unwrap();
        toast.success("Expense claim added successfully");
      }
      setFormOpen(false);
      setEditingExpense(null);
      await onRefresh?.();
    } catch (err: unknown) {
      const msg = extractErrorMsg(err, "Failed to save expense");
      toast.error(msg);
      throw err;
    } finally {
      setLoading(false);
    }
  }

  function handleDelete(exp: WorkPlanExpenseRecord) {
    const id = exp._id || exp.id;
    if (!id) return;
    setDeleteTargetExpense(exp);
  }

  async function handleConfirmDelete() {
    if (!deleteTargetExpense) return;
    const id = deleteTargetExpense._id || deleteTargetExpense.id;
    if (!id) return;

    setLoading(true);
    try {
      await removeExpenseMut({ planId, expenseId: id }).unwrap();
      toast.success("Expense claim deleted");
      setDeleteTargetExpense(null);
      await onRefresh?.();
    } catch (err: unknown) {
      const msg = extractErrorMsg(err, "Failed to delete expense");
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmitSingle(exp: WorkPlanExpenseRecord) {
    const id = exp._id || exp.id;
    if (!id) return;

    setLoading(true);
    try {
      await submitExpenseMut({ planId, expenseId: id }).unwrap();
      toast.success("Expense submitted for manager approval");
      await onRefresh?.();
    } catch (err: unknown) {
      const msg = extractErrorMsg(err, "Failed to submit expense");
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmitAll() {
    setLoading(true);
    try {
      await submitAllExpensesMut({ planId }).unwrap();
      toast.success("All draft expenses submitted for approval");
      await onRefresh?.();
    } catch (err: unknown) {
      const msg = extractErrorMsg(err, "Failed to submit all expenses");
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-foreground">
            Expense Claims ({expenses.length})
          </h3>
          <p className="text-xs text-muted">
            Total Claimed: ₹{formatMoney(plan.expense_total)} · Approved: ₹{formatMoney(plan.expense_approved_total)}
          </p>
          <p className="mt-0.5 text-[11px] text-muted font-medium">
            ℹ️ {windowHint}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          {draftCount > 0 && (windowOpen || isManager) ? (
            <button
              type="button"
              disabled={loading}
              onClick={handleSubmitAll}
              className="rounded-lg border border-primary/20 bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary/20 transition cursor-pointer"
            >
              Submit All Claims ({draftCount})
            </button>
          ) : null}

          <button
            type="button"
            disabled={!canAddExpense}
            title={disabledReason || "Add expense claim"}
            onClick={() => {
              if (!canAddExpense) return;
              setEditingExpense(null);
              setFormOpen(true);
            }}
            className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${canAddExpense
                ? "bg-primary text-primary-foreground hover:bg-primary-hover cursor-pointer"
                : "bg-surface-muted border border-border text-muted cursor-not-allowed opacity-60"
              }`}
          >
            <Plus className="h-4 w-4" />
            Add Expense Claim
          </button>
        </div>
      </div>

      {expenseTemplate ? (
        <div className="rounded-xl border border-primary/20 bg-primary/5 px-3.5 py-2.5 text-[11px] flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <span className="font-bold text-primary">
              Expense Template: {expenseTemplate.name}
            </span>
            <span className="text-muted">•</span>
            <span className="font-semibold text-foreground">
              Claimed: ₹{formatMoney(plan.expense_total)}
              {dailyOutstationLimit > 0 ? ` / ₹${dailyOutstationLimit} Daily Limit` : ""}
            </span>
            {dailyOutstationLimit > 0 && Number(plan.expense_total || 0) > dailyOutstationLimit && (
              <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-400">
                Exceeds Daily Limit
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-muted">
            <span>2W: ₹{bikeRate}/km</span>
            <span>•</span>
            <span>4W: ₹{fourWheelerRate}/km</span>
            <span>•</span>
            <span>Receipt &gt; ₹{receiptThreshold}</span>
            <span>•</span>
            <span>Window: {expenseWindowDays}d</span>
            {twoLevelApproval && (
              <span className="rounded bg-sky-500/10 px-1.5 py-0.5 text-[10px] font-bold text-sky-600 dark:text-sky-400">
                2-Level Approval
              </span>
            )}
          </div>
        </div>
      ) : null}

      {expenses.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-8 text-center">
          <p className="text-sm font-medium text-muted">
            No expenses logged for this work plan.
          </p>
          {canAddExpense ? (
            <button
              type="button"
              onClick={() => {
                setEditingExpense(null);
                setFormOpen(true);
              }}
              className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              + Add first expense claim
            </button>
          ) : null}
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          {/* Mobile Card View (< md) */}
          <div className="md:hidden divide-y divide-border">
            {expenses.map((exp) => {
              const id = exp._id || exp.id || "";
              const isDraft = exp.status === "draft" || exp.status === "rejected";
              const isSubmitted = exp.status === "submitted";
              const isBike = exp.category === "Travel" && (exp.sub_category === "Private Bike" || exp.sub_category === "Private Car");

              const attList: (WorkPlanExpenseAttachment | string)[] = [];
              if (Array.isArray(exp.attachments) && exp.attachments.length > 0) {
                attList.push(...exp.attachments);
              } else if (exp.receipt_attachment) {
                attList.push(exp.receipt_attachment);
              }

              return (
                <div key={id} className="p-4 space-y-2.5 hover:bg-surface-muted/30 transition">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-bold text-foreground">
                          {exp.category}
                        </span>
                        {exp.sub_category && (
                          <span className="text-[11px] text-muted">
                            • {exp.sub_category}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-muted flex items-center gap-1 mt-0.5">
                        <span>{formatPlanDate(exp.expense_date)}</span>
                        {exp.payment_mode && (
                          <>
                            <span>•</span>
                            <span>{exp.payment_mode}</span>
                          </>
                        )}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-sm font-extrabold tabular-nums text-foreground">
                        {exp.status === "approved" ? (
                          <>
                            <div>₹{formatMoney(exp.approved_amount ?? exp.amount)}</div>
                            {exp.approved_amount != null && exp.approved_amount !== exp.amount ? (
                              <div className="text-[10px] text-muted line-through font-normal">
                                Claimed: ₹{formatMoney(exp.amount)}
                              </div>
                            ) : null}
                          </>
                        ) : (
                          <div>₹{formatMoney(exp.amount)}</div>
                        )}
                      </div>
                      <div className="mt-0.5">{statusBadge(exp.status, exp.is_amended)}</div>
                    </div>
                  </div>

                  {/* Bike KM info */}
                  {isBike && exp.start_reading != null && exp.closing_reading != null && (
                    <div className="rounded-lg bg-surface-muted p-2 text-[11px] text-primary font-medium">
                      🏍️ Bike Odometer: {exp.start_reading} → {exp.closing_reading} KM ({Math.max(0, exp.closing_reading - exp.start_reading)} KM @ ₹3.5/km)
                    </div>
                  )}

                  {/* Vendor & Bill details */}
                  {(exp.vendor_name || exp.bill_number) && (
                    <div className="text-xs text-muted">
                      {exp.vendor_name && <span className="font-medium text-foreground">{exp.vendor_name}</span>}
                      {exp.bill_number && <span className="ml-1.5 text-[11px] text-muted">• Bill: {exp.bill_number}</span>}
                    </div>
                  )}

                  {/* Description */}
                  {exp.description && (
                    <p className="text-xs text-muted leading-relaxed">
                      {exp.description}
                    </p>
                  )}

                  {/* Rejection Reason */}
                  {exp.rejection_reason && (
                    <div className="rounded-lg bg-rose-500/10 p-2 text-xs text-rose-500">
                      <strong>Rejection Reason:</strong> {exp.rejection_reason}
                    </div>
                  )}

                  {/* Attachments / Receipts */}
                  {attList.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      {attList.map((att, attIdx) => {
                        const attObj = typeof att === "object" && att !== null ? (att as any) : null;
                        const rawUrl =
                          attObj
                            ? attObj.url || (attObj._id ? `/api/work-planner/attachments/${attObj._id}/view` : "") || (attObj.id ? `/api/work-planner/attachments/${attObj.id}/view` : "") || (attObj.storage_path || "")
                            : typeof att === "string"
                              ? att
                              : "";
                        const docName =
                          attObj
                            ? attObj.original_name || attObj.file_name || `Receipt #${attIdx + 1}`
                            : `Receipt #${attIdx + 1}`;
                        const mimeType = attObj ? attObj.mime_type || "" : "";
                        const baseUrl = rawUrl ? resolvePublicAssetUrl(rawUrl, sessionToken) : "#";
                        const fullUrl = withFileAccessToken(baseUrl, sessionToken);
                        return (
                          <div key={attIdx} className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                openPreview({
                                  name: docName,
                                  url: fullUrl,
                                  mime: mimeType,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-md bg-primary/10 px-2 py-1 text-[11px] font-semibold text-primary hover:bg-primary/20 transition cursor-pointer"
                            >
                              <Eye className="h-3 w-3" />
                              <span>{docName}</span>
                            </button>
                            <a
                              href={fullUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="p-1 text-muted hover:text-foreground"
                            >
                              <Paperclip className="h-3 w-3" />
                            </a>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Mobile Actions Toolbar */}
                  <div className="flex flex-wrap items-center justify-end gap-1.5 pt-2 border-t border-border">
                    {isDraft && (windowOpen || isManager) ? (
                      <button
                        type="button"
                        onClick={() => handleSubmitSingle(exp)}
                        className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary-hover transition cursor-pointer"
                      >
                        Submit Claim
                      </button>
                    ) : null}

                    {(isDraft && windowOpen) || isManager ? (
                      <div className="flex items-center gap-1 ml-auto">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingExpense(exp);
                            setFormOpen(true);
                          }}
                          className="rounded-lg border border-border p-2 text-muted hover:bg-surface-muted hover:text-foreground transition"
                          title="Edit expense"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(exp)}
                          className="rounded-lg border border-rose-500/30 p-2 text-rose-500 hover:bg-rose-500/10 transition"
                          title="Delete expense"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table View (>= md) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-surface-muted font-medium text-muted">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Sub-Category</th>
                  <th className="px-4 py-3">Claimed</th>
                  <th className="px-4 py-3">Authorized</th>
                  <th className="px-4 py-3">Approved</th>
                  <th className="px-4 py-3">Payment Mode</th>
                  <th className="px-4 py-3">Vendor / Bill</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border text-foreground">
                {expenses.map((exp) => {
                  const id = exp._id || exp.id || "";
                  const isDraft = exp.status === "draft" || exp.status === "rejected";
                  const isSubmitted = exp.status === "submitted";

                  return (
                    <tr key={id} className="hover:bg-surface-muted/50 transition">
                      <td className="px-4 py-3 font-medium whitespace-nowrap">
                        {formatPlanDate(exp.expense_date)}
                      </td>
                      <td className="px-4 py-3 font-semibold">{exp.category}</td>
                      <td className="px-4 py-3 text-muted">
                        <div className="font-medium text-foreground">{exp.sub_category || "—"}</div>
                        {exp.category === "Travel" && (exp.sub_category === "Private Bike" || exp.sub_category === "Private Car") ? (
                          <div className="mt-0.5 text-[10px] text-primary font-medium">
                            {exp.start_reading ?? "—"} → {exp.closing_reading ?? "—"} KM
                            {exp.start_reading != null && exp.closing_reading != null ? (
                              <span className="ml-1 text-muted">
                                ({Math.max(0, exp.closing_reading - exp.start_reading)} KM @ ₹
                                {(exp as any).rate_per_km ?? (exp.sub_category === "Private Car" ? fourWheelerRate : bikeRate)}/km)
                              </span>
                            ) : null}
                          </div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 font-medium tabular-nums text-foreground">
                        <div>₹{formatMoney(exp.amount)}</div>
                        {(() => {
                          const rule = matchExpenseRule(exp);
                          if (!rule) return null;
                          const cap = Number(rule.max_amount || 0);
                          const exceedsCap = cap > 0 && Number(exp.amount || 0) > cap;
                          const hasAtt =
                            Boolean(exp.receipt_attachment) ||
                            (Array.isArray(exp.attachments) && exp.attachments.length > 0);
                          const missingReceipt = Boolean(rule.receipt_required) && !hasAtt;
                          return (
                            <div className="mt-0.5 flex flex-wrap gap-1 text-[10px]">
                              {cap > 0 && (
                                <span
                                  className={`rounded px-1.5 py-0.2 font-semibold ${
                                    exceedsCap
                                      ? "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                                      : "bg-surface-muted text-muted"
                                  }`}
                                >
                                  {exceedsCap ? `Exceeds Cap ₹${cap}` : `Cap ₹${cap}`}
                                </span>
                              )}
                              {missingReceipt && (
                                <span className="rounded bg-amber-500/15 px-1.5 py-0.2 font-semibold text-amber-600 dark:text-amber-400">
                                  Receipt Missing
                                </span>
                              )}
                            </div>
                          );
                        })()}
                      </td>
                      <td className="px-4 py-3 font-bold tabular-nums">
                        {(exp as any).authorized_amount != null || exp.status === "authorized" || exp.status === "approved" ? (
                          <div className="flex flex-col">
                            <span className="text-indigo-600 dark:text-indigo-400">
                              ₹{formatMoney((exp as any).authorized_amount ?? exp.amount)}
                            </span>
                            {(exp as any).authorized_by && (
                              <span className="text-[10px] text-muted">
                                by {typeof (exp as any).authorized_by === "object" ? (exp as any).authorized_by.name || (exp as any).authorized_by.email : (exp as any).authorized_by}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-muted">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-bold tabular-nums">
                        {exp.status === "approved" ? (
                          <div className="flex flex-col">
                            <span className="text-emerald-600 dark:text-emerald-400">
                              ₹{formatMoney(exp.approved_amount ?? exp.amount)}
                            </span>
                            {exp.approved_amount != null && exp.approved_amount !== exp.amount ? (
                              <span
                                className={`text-[10px] font-semibold ${exp.approved_amount < exp.amount
                                    ? "text-rose-500"
                                    : "text-blue-500"
                                  }`}
                              >
                                {exp.approved_amount < exp.amount
                                  ? `-₹${formatMoney(exp.amount - exp.approved_amount)}`
                                  : `+₹${formatMoney(exp.approved_amount - exp.amount)}`}
                              </span>
                            ) : null}
                          </div>
                        ) : (
                          <span className="text-muted">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-muted">{exp.payment_mode}</td>
                      <td className="px-4 py-3">
                        <div>{exp.vendor_name || "—"}</div>
                        {exp.bill_number ? (
                          <div className="text-[10px] text-muted">Bill: {exp.bill_number}</div>
                        ) : null}
                        {(() => {
                          const attList: (WorkPlanExpenseAttachment | string)[] = [];
                          if (Array.isArray(exp.attachments) && exp.attachments.length > 0) {
                            attList.push(...exp.attachments);
                          } else if (exp.receipt_attachment) {
                            attList.push(exp.receipt_attachment);
                          }

                          if (attList.length === 0) return null;

                          return (
                            <div className="mt-1 flex flex-wrap items-center gap-1.5">
                              {attList.map((att, attIdx) => {
                                const attObj = typeof att === "object" && att !== null ? (att as any) : null;
                                const rawUrl =
                                  attObj
                                    ? attObj.url || (attObj._id ? `/api/work-planner/attachments/${attObj._id}/view` : "") || (attObj.id ? `/api/work-planner/attachments/${attObj.id}/view` : "") || (attObj.storage_path || "")
                                    : typeof att === "string"
                                      ? att
                                      : "";
                                const docName =
                                  attObj
                                    ? attObj.original_name || attObj.file_name || `Receipt #${attIdx + 1}`
                                    : `Receipt #${attIdx + 1}`;
                                const mimeType = attObj ? attObj.mime_type || "" : "";
                                const baseUrl = rawUrl ? resolvePublicAssetUrl(rawUrl, sessionToken) : "#";
                                const fullUrl = withFileAccessToken(baseUrl, sessionToken);
                                return (
                                  <div key={attIdx} className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        openPreview({
                                          name: docName,
                                          url: fullUrl,
                                          mime: mimeType,
                                        })
                                      }
                                      className="inline-flex items-center gap-1 rounded bg-primary/10 px-1.5 py-0.5 text-[11px] font-semibold text-primary hover:bg-primary/20 transition cursor-pointer"
                                      title="Preview document"
                                    >
                                      <Eye className="h-3 w-3" />
                                      {docName}
                                    </button>
                                    <a
                                      href={fullUrl}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="text-muted hover:text-foreground transition p-0.5"
                                      title="Open in new tab"
                                    >
                                      <Paperclip className="h-3 w-3" />
                                    </a>
                                  </div>
                                );
                              })}
                            </div>
                          );
                        })()}
                      </td>
                      <td className="px-4 py-3">
                        {statusBadge(exp.status, exp.is_amended)}
                        {exp.rejection_reason ? (
                          <div className="mt-0.5 text-[10px] text-rose-500">
                            Reason: {exp.rejection_reason}
                          </div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1">
                          {isDraft && (windowOpen || isManager) ? (
                            <button
                              type="button"
                              onClick={() => handleSubmitSingle(exp)}
                              className="rounded px-2 py-1 text-xs font-semibold text-primary hover:bg-primary/10 transition cursor-pointer"
                              title="Submit expense for approval"
                            >
                              Submit
                            </button>
                          ) : null}

                          {(isDraft && windowOpen) || isManager ? (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingExpense(exp);
                                  setFormOpen(true);
                                }}
                                className="rounded p-1 text-muted hover:bg-surface-muted hover:text-foreground transition cursor-pointer"
                                title="Edit expense"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(exp)}
                                className="rounded p-1 text-muted hover:bg-rose-500/10 hover:text-rose-500 transition cursor-pointer"
                                title="Delete expense"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {formOpen ? (
        <ExpenseFormModal
          open={formOpen}
          isSaving={loading}
          visits={visits}
          initial={editingExpense}
          defaultDate={plan.plan_date}
          planStatus={plan.status}
          salesUserId={planSalesUserId}
          isReviewScope={isManager}
          windowDays={expenseWindowDays}
          onClose={() => {
            setFormOpen(false);
            setEditingExpense(null);
          }}
          onConfirm={handleAddOrUpdate}
        />
      ) : null}

      {deleteTargetExpense && (
        <ConfirmDeleteModal
          open={Boolean(deleteTargetExpense)}
          title="Delete Expense Claim"
          description={`Are you sure you want to delete this expense claim (${deleteTargetExpense.category || "Expense"} - ${formatMoney(deleteTargetExpense.amount)})? This action cannot be undone.`}
          confirmLabel="Delete"
          isDeleting={loading}
          onClose={() => {
            if (!loading) setDeleteTargetExpense(null);
          }}
          onConfirm={handleConfirmDelete}
        />
      )}

      <FilePreviewModal
        doc={previewDoc}
        blobUrl={previewBlobUrl}
        loading={previewLoading}
        onClose={closePreview}
        onDownload={downloadFile}
      />
    </div>
  );
}

export default ExpenseListSection;
