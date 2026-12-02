"use client";

import React from "react";
import Link from "next/link";
import {
  CheckCircle2,
  XCircle,
  PauseCircle,
  CalendarPlus,
  ExternalLink,
  Phone,
  MessageCircle,
  Clock,
  AlertTriangle,
  Building2,
} from "lucide-react";
import {
  useGetCompanyInfoQuery,
  type QuotationExpiryRecord,
} from "@/store/api";
import {
  formatCurrencyINR,
  getQuotationPrimaryAssignee,
  getQuotationSignatory,
} from "../../quotationUtils";
import { formatLeadDate } from "@/components/leads/leadUtils";
import { TablePaginationBar } from "@/components/portal/shared/pagination/TablePaginationBar";

type Props = {
  records: QuotationExpiryRecord[];
  isLoading?: boolean;
  portalHome?: string;
  page: number;
  limit: number;
  totalCount: number;
  onPageChange: (p: number) => void;
  onLimitChange: (l: number) => void;
  onAccept: (record: QuotationExpiryRecord) => void;
  onReject: (record: QuotationExpiryRecord) => void;
  onHold: (record: QuotationExpiryRecord) => void;
  onExtend: (record: QuotationExpiryRecord) => void;
};

function QuotationStatusBadge({ status }: { status?: string }) {
  switch (status) {
    case "approved":
      return (
        <span className="inline-flex items-center rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:border-emerald-900/40 dark:bg-emerald-950/30 dark:text-emerald-300">
          Approved
        </span>
      );
    case "sent":
      return (
        <span className="inline-flex items-center rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:border-indigo-900/40 dark:bg-indigo-950/30 dark:text-indigo-300">
          Sent
        </span>
      );
    case "in_negotiation":
      return (
        <span className="inline-flex items-center rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-700 dark:border-blue-900/40 dark:bg-blue-950/30 dark:text-blue-300">
          In Negotiation
        </span>
      );
    case "expired":
      return (
        <span className="inline-flex items-center rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-300">
          Expired
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center rounded-md border border-border bg-surface-muted px-2 py-0.5 text-[10px] font-bold text-muted-foreground uppercase">
          {status || "—"}
        </span>
      );
  }
}

export function QuotationExpiryManageTable({
  records,
  isLoading,
  portalHome = "/dashboard",
  page,
  limit,
  totalCount,
  onPageChange,
  onLimitChange,
  onAccept,
  onReject,
  onHold,
  onExtend,
}: Props) {
  const { data: companyData } = useGetCompanyInfoQuery();
  const dynamicCompanyName = companyData?.trade_name || companyData?.legal_name || "";

  if (isLoading) {
    return (
      <div className="flex min-h-[300px] flex-col items-center justify-center rounded-2xl border border-border bg-card p-12 text-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent mb-3" />
        <p className="text-xs text-muted-foreground font-medium">Loading quotation expiries...</p>
      </div>
    );
  }

  if (records.length === 0) {
    return (
      <div className="flex min-h-[260px] flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card/60 p-12 text-center">
        <CheckCircle2 className="h-10 w-10 text-emerald-500/60 mb-2" />
        <h3 className="text-sm font-bold text-foreground">No expiring quotations found</h3>
        <p className="text-xs text-muted-foreground mt-1 max-w-sm">
          No quotations match the selected expiry tab, scope, or search filters.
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
              <th className="px-4 py-3 min-w-[270px]">Actions</th>
              <th className="px-4 py-3 min-w-[140px]">Quotation #</th>
              <th className="px-4 py-3 min-w-[115px]">Linked Lead</th>
              <th className="px-4 py-3 min-w-[190px]">Customer / Subject</th>
              <th className="px-4 py-3 min-w-[150px]">Primary Assignee</th>
              <th className="px-4 py-3 min-w-[140px]">Signatory</th>
              <th className="px-4 py-3 min-w-[130px]">Department</th>
              <th className="px-4 py-3 text-center min-w-[135px]">Expiry State</th>
              <th className="px-4 py-3 text-center min-w-[110px]">Status</th>
              <th className="px-4 py-3 min-w-[120px]">Valid Until</th>
              <th className="px-4 py-3 text-right min-w-[120px]">Grand Total</th>
              <th className="px-4 py-3 min-w-[130px]">Created By</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {records.map((q) => {
              const isOverdue = q.expiry_bucket === "overdue";
              const leadObj = typeof q.lead === "object" && q.lead !== null ? (q.lead as any) : null;
              const leadId = leadObj?._id ? String(leadObj._id) : typeof q.lead === "string" ? q.lead : "";
              const primaryAssignee = getQuotationPrimaryAssignee(q);
              const signatory = getQuotationSignatory(q);
              const createdByName =
                typeof q.created_by === "object" && q.created_by !== null
                  ? q.created_by.name || "—"
                  : "—";

              const phone = q.phone || q.cell || leadObj?.phone || "";
              const cleanPhone = phone.replace(/[^0-9]/g, "");
              const companySuffix = dynamicCompanyName ? ` from ${dynamicCompanyName}` : "";
              const whatsappLink = cleanPhone
                ? `https://wa.me/${cleanPhone.startsWith("91") ? cleanPhone : `91${cleanPhone}`}?text=${encodeURIComponent(
                    `Hello, following up regarding Quotation #${q.ref_no || q.quotation_no}${companySuffix}.`
                  )}`
                : "";

              const quoteUrl = `${portalHome}/quotations/${q._id}`;
              const leadUrl = leadId ? `${portalHome}/leads/${leadId}` : "";

              return (
                <tr
                  key={q._id}
                  className={`hover:bg-surface-muted/30 transition-colors ${
                    isOverdue ? "bg-rose-500/[0.02]" : ""
                  }`}
                >
                  {/* 4 Required Actions + Quick Contact */}
                  <td className="px-4 py-3 align-top whitespace-nowrap">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onAccept(q)}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2 py-1 text-[11px] font-bold text-white shadow-2xs hover:bg-emerald-700 transition cursor-pointer"
                        title="Mark Quotation Accepted"
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        <span>Accepted</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onReject(q)}
                        className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2 py-1 text-[11px] font-bold text-white shadow-2xs hover:bg-rose-700 transition cursor-pointer"
                        title="Mark Quotation Rejected"
                      >
                        <XCircle className="h-3 w-3" />
                        <span>Rejected</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onHold(q)}
                        className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2 py-1 text-[11px] font-bold text-white shadow-2xs hover:bg-amber-600 transition cursor-pointer"
                        title="Mark Quotation On Hold"
                      >
                        <PauseCircle className="h-3 w-3" />
                        <span>On Hold</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onExtend(q)}
                        className="inline-flex items-center gap-1 rounded-lg bg-primary px-2 py-1 text-[11px] font-bold text-white shadow-2xs hover:bg-primary/90 transition cursor-pointer"
                        title="Extend Quotation Expiry"
                      >
                        <CalendarPlus className="h-3 w-3" />
                        <span>Extend</span>
                      </button>
                      {phone && (
                        <a
                          href={`tel:${phone}`}
                          className="rounded-lg border border-blue-200 bg-blue-50 p-1 text-blue-700 hover:bg-blue-100 dark:border-blue-900 dark:bg-blue-950/60 dark:text-blue-300 transition"
                          title={`Call ${phone}`}
                        >
                          <Phone className="h-3 w-3" />
                        </a>
                      )}
                      {whatsappLink && (
                        <a
                          href={whatsappLink}
                          target="_blank"
                          rel="noreferrer"
                          className="rounded-lg border border-emerald-200 bg-emerald-50 p-1 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300 transition"
                          title="WhatsApp Customer"
                        >
                          <MessageCircle className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </td>

                  {/* Quotation # & Ref */}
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

                  {/* Primary Assignee (Scope Basis) */}
                  <td className="px-4 py-3 align-top whitespace-nowrap">
                    <span className="inline-flex items-center rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-800 dark:bg-blue-950/60 dark:text-blue-300">
                      {primaryAssignee.name}
                    </span>
                  </td>

                  {/* Signatory */}
                  <td className="px-4 py-3 align-top whitespace-nowrap text-muted-foreground font-medium">
                    {signatory.name}
                  </td>

                  {/* Department */}
                  <td className="px-4 py-3 align-top whitespace-nowrap">
                    <span className="inline-flex items-center rounded-md bg-surface-muted px-2 py-0.5 text-[10px] font-semibold text-foreground">
                      {q.department || "—"}
                    </span>
                  </td>

                  {/* Expiry State */}
                  <td className="px-4 py-3 align-top text-center whitespace-nowrap">
                    {isOverdue ? (
                      <span className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300">
                        <AlertTriangle className="h-3 w-3" />
                        <span>
                          {q.days_overdue && q.days_overdue > 0
                            ? `Overdue ${q.days_overdue}d`
                            : "Overdue"}
                        </span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
                        <Clock className="h-3 w-3" />
                        <span>Expiring Today</span>
                      </span>
                    )}
                  </td>

                  {/* Status */}
                  <td className="px-4 py-3 align-top text-center whitespace-nowrap">
                    <QuotationStatusBadge status={q.status} />
                  </td>

                  {/* Valid Until */}
                  <td className="px-4 py-3 align-top whitespace-nowrap font-medium text-foreground">
                    {q.valid_until ? formatLeadDate(q.valid_until) : "—"}
                  </td>

                  {/* Grand Total */}
                  <td className="px-4 py-3 align-top text-right font-bold text-foreground whitespace-nowrap">
                    {formatCurrencyINR(q.grand_total || 0)}
                  </td>

                  {/* Created By */}
                  <td className="px-4 py-3 align-top whitespace-nowrap text-muted-foreground font-medium">
                    {createdByName}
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
