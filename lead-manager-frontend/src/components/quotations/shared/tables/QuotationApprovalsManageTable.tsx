"use client";

import React from "react";
import Link from "next/link";
import {
  Send,
  CheckCircle2,
  XCircle,
  ExternalLink,
  Clock,
  FileText,
  Building2,
  ShieldAlert,
} from "lucide-react";
import type { QuotationRecord } from "@/store/api";
import {
  formatCurrencyINR,
  getQuotationPrimaryAssignee,
  getQuotationSignatory,
  isAssignedSignatory,
  canSubmitForApproval,
  type QuotationUserRef,
} from "../../quotationUtils";
import { formatLeadDate } from "@/components/leads/leadUtils";
import { TablePaginationBar } from "@/components/portal/shared/pagination/TablePaginationBar";

type Props = {
  records: QuotationRecord[];
  activeTab: "draft" | "pending_approval";
  currentUser: QuotationUserRef | null;
  isLoading?: boolean;
  portalHome?: string;
  page: number;
  limit: number;
  totalCount: number;
  onPageChange: (p: number) => void;
  onLimitChange: (l: number) => void;
  onSubmitForApproval: (record: QuotationRecord) => void;
  onApprove: (record: QuotationRecord) => void;
  onReject: (record: QuotationRecord) => void;
};

export function QuotationApprovalsManageTable({
  records,
  activeTab,
  currentUser,
  isLoading,
  portalHome = "/dashboard",
  page,
  limit,
  totalCount,
  onPageChange,
  onLimitChange,
  onSubmitForApproval,
  onApprove,
  onReject,
}: Props) {
  if (isLoading) {
    return (
      <div className="flex min-h-[300px] flex-col items-center justify-center rounded-2xl border border-border bg-card p-12 text-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent mb-3" />
        <p className="text-xs text-muted-foreground font-medium">Loading quotation approvals...</p>
      </div>
    );
  }

  if (records.length === 0) {
    return (
      <div className="flex min-h-[260px] flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card/60 p-12 text-center">
        <CheckCircle2 className="h-10 w-10 text-emerald-500/60 mb-2" />
        <h3 className="text-sm font-bold text-foreground">
          {activeTab === "draft" ? "No draft quotations found" : "No pending approvals found"}
        </h3>
        <p className="text-xs text-muted-foreground mt-1 max-w-sm">
          No quotations match the selected approvals tab, signatory scope, or search filters.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-2xs">
        <table className="w-full text-left text-xs text-foreground">
          <thead className="border-b border-border bg-surface-muted/60 font-bold uppercase tracking-wider text-[10px] text-muted-foreground">
            <tr>
              <th className="px-4 py-3 min-w-[205px]">Actions</th>
              <th className="px-4 py-3 min-w-[140px]">Quotation #</th>
              <th className="px-4 py-3 min-w-[115px]">Linked Lead</th>
              <th className="px-4 py-3 min-w-[190px]">Customer / Subject</th>
              <th className="px-4 py-3 min-w-[150px]">Signatory</th>
              <th className="px-4 py-3 min-w-[150px]">Primary Assignee</th>
              <th className="px-4 py-3 min-w-[130px]">Department</th>
              <th className="px-4 py-3 text-center min-w-[125px]">Status</th>
              <th className="px-4 py-3 min-w-[115px]">Valid Until</th>
              <th className="px-4 py-3 text-right min-w-[120px]">Grand Total</th>
              <th className="px-4 py-3 min-w-[140px]">Created By</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {records.map((q) => {
              const leadObj = typeof q.lead === "object" && q.lead !== null ? (q.lead as any) : null;
              const leadId = leadObj?._id ? String(leadObj._id) : typeof q.lead === "string" ? q.lead : "";
              const signatory = getQuotationSignatory(q);
              const primaryAssignee = getQuotationPrimaryAssignee(q);
              const createdByName =
                typeof q.created_by === "object" && q.created_by !== null
                  ? q.created_by.name || "—"
                  : "—";

              const canSubmit = canSubmitForApproval(currentUser, q as any);
              const canApproveOrReject = isAssignedSignatory(currentUser, q);

              const quoteUrl = `${portalHome}/quotations/${q._id}`;
              const leadUrl = leadId ? `${portalHome}/leads/${leadId}` : "";

              return (
                <tr key={q._id} className="hover:bg-surface-muted/30 transition-colors">
                  {/* Tab-specific Actions */}
                  <td className="px-4 py-3 align-top whitespace-nowrap">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {activeTab === "draft" ? (
                        canSubmit ? (
                          <button
                            type="button"
                            onClick={() => onSubmitForApproval(q)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-bold text-white shadow-2xs hover:bg-indigo-700 transition cursor-pointer"
                            title="Submit draft for signatory approval"
                          >
                            <Send className="h-3 w-3" />
                            <span>Submit for Approval</span>
                          </button>
                        ) : (
                          <span className="inline-flex items-center rounded-md border border-border bg-surface-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                            View Only
                          </span>
                        )
                      ) : canApproveOrReject ? (
                        <>
                          <button
                            type="button"
                            onClick={() => onApprove(q)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white shadow-2xs hover:bg-emerald-700 transition cursor-pointer"
                            title="Approve quotation"
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            <span>Approve</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onReject(q)}
                            className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-bold text-white shadow-2xs hover:bg-rose-700 transition cursor-pointer"
                            title="Reject quotation"
                          >
                            <XCircle className="h-3 w-3" />
                            <span>Reject</span>
                          </button>
                        </>
                      ) : (
                        <span
                          className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 text-[10px] font-semibold text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-300"
                          title={`Only ${signatory.name} or an Administrator can approve or reject`}
                        >
                          <ShieldAlert className="h-3 w-3 shrink-0" />
                          <span className="max-w-[140px] truncate">Awaiting {signatory.name}</span>
                        </span>
                      )}

                      <Link
                        href={quoteUrl}
                        className="rounded-lg border border-border px-2 py-1 text-[11px] font-semibold text-muted-foreground hover:bg-surface-muted hover:text-foreground transition"
                        title="Open quotation details"
                      >
                        View
                      </Link>
                    </div>
                  </td>

                  {/* Quotation # */}
                  <td className="px-4 py-3 align-top whitespace-nowrap">
                    <Link
                      href={quoteUrl}
                      className="inline-flex items-center gap-1 font-mono font-bold text-primary hover:underline"
                    >
                      <span>{q.ref_no || q.quotation_no}</span>
                      <ExternalLink className="h-2.5 w-2.5 opacity-60" />
                    </Link>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-muted-foreground">
                      <span className="font-mono">{q.quotation_no}</span>
                      {q.version && q.version > 1 && (
                        <span className="rounded bg-surface-muted px-1 py-0.2 font-bold">
                          v{q.version}
                        </span>
                      )}
                    </div>
                  </td>

                  {/* Linked Lead */}
                  <td className="px-4 py-3 align-top whitespace-nowrap">
                    {leadId && leadObj?.lead_no ? (
                      <Link
                        href={leadUrl}
                        className="inline-flex items-center gap-1 font-mono font-semibold text-foreground hover:text-primary hover:underline"
                      >
                        <span>#{leadObj.lead_no}</span>
                        <ExternalLink className="h-2.5 w-2.5 opacity-50" />
                      </Link>
                    ) : (
                      <span className="text-muted-foreground">Direct</span>
                    )}
                  </td>

                  {/* Customer / Subject */}
                  <td className="px-4 py-3 align-top max-w-[220px]">
                    <p
                      className="font-semibold text-foreground truncate flex items-center gap-1"
                      title={q.customer_name || "—"}
                    >
                      <Building2 className="h-3 w-3 shrink-0 text-muted-foreground" />
                      <span className="truncate">{q.customer_name || "—"}</span>
                    </p>
                    {q.subject && (
                      <p
                        className="mt-0.5 text-[11px] text-muted-foreground truncate"
                        title={q.subject}
                      >
                        {q.subject}
                      </p>
                    )}
                  </td>

                  {/* Signatory (Scope Basis) */}
                  <td className="px-4 py-3 align-top whitespace-nowrap">
                    <span className="inline-flex items-center rounded-md bg-purple-50 px-2 py-0.5 text-[11px] font-semibold text-purple-800 dark:bg-purple-950/60 dark:text-purple-300">
                      {signatory.name}
                    </span>
                  </td>

                  {/* Primary Assignee */}
                  <td className="px-4 py-3 align-top whitespace-nowrap text-muted-foreground font-medium">
                    {primaryAssignee.name}
                  </td>

                  {/* Department */}
                  <td className="px-4 py-3 align-top whitespace-nowrap">
                    <span className="inline-flex items-center rounded-md bg-surface-muted px-2 py-0.5 text-[10px] font-semibold text-foreground">
                      {q.department || "—"}
                    </span>
                  </td>

                  {/* Status */}
                  <td className="px-4 py-3 align-top text-center whitespace-nowrap">
                    {q.status === "pending_approval" ? (
                      <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
                        <Clock className="h-3 w-3" />
                        <span>Pending Approval</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        <FileText className="h-3 w-3" />
                        <span>Draft</span>
                      </span>
                    )}
                  </td>

                  {/* Valid Until */}
                  <td className="px-4 py-3 align-top whitespace-nowrap font-medium text-foreground">
                    {q.valid_until ? formatLeadDate(q.valid_until) : "—"}
                  </td>

                  {/* Grand Total */}
                  <td className="px-4 py-3 align-top text-right font-bold text-foreground whitespace-nowrap">
                    {formatCurrencyINR(q.grand_total || 0)}
                  </td>

                  {/* Created By & Date */}
                  <td className="px-4 py-3 align-top whitespace-nowrap">
                    <div className="font-medium text-foreground">{createdByName}</div>
                    {q.createdAt && (
                      <div className="text-[10px] text-muted-foreground mt-0.5">
                        {formatLeadDate(q.createdAt)}
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {totalCount > 0 && (
        <TablePaginationBar
          startEntry={totalCount === 0 ? 0 : (page - 1) * limit + 1}
          endEntry={Math.min(page * limit, totalCount)}
          totalEntries={totalCount}
          itemsPerPage={limit}
          onItemsPerPageChange={onLimitChange}
          currentPage={page}
          totalPages={Math.max(1, Math.ceil(totalCount / limit))}
          onPageChange={onPageChange}
        />
      )}
    </div>
  );
}
