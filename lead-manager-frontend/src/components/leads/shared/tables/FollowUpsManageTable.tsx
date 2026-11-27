"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Calendar,
  Clock,
  Phone,
  Mail,
  MessageSquare,
  MessageCircle,
  MapPin,
  Tv,
  HelpCircle,
  Users,
  CheckCircle2,
  AlertCircle,
  MoreVertical,
  ExternalLink,
  MessageSquarePlus,
  Check,
  Building2,
  User,
  ArrowUpRight,
} from "lucide-react";
import {
  useGetCompanyInfoQuery,
  type LeadFollowUpRecord,
  type LeadFollowUpType,
  type LeadFollowUpStatus,
} from "@/store/api";
import {
  FOLLOWUP_TYPE_CONFIG,
  formatLeadDate,
  formatLeadDateTime,
  toLocalYmd,
  splitLeadAssignees,
  getFollowUpSalesRepName,
  getFollowUpAssigneesDetails,
  formatCurrencyINR,
  type FollowUpUserEntity,
} from "../../leadUtils";
import { TablePaginationBar } from "@/components/portal/shared/pagination/TablePaginationBar";

type Props = {
  records: LeadFollowUpRecord[];
  isLoading?: boolean;
  portalHome?: string;
  onComplete: (record: LeadFollowUpRecord) => void;
  onAddComment: (record: LeadFollowUpRecord) => void;
  page: number;
  limit: number;
  totalCount: number;
  onPageChange: (p: number) => void;
  onLimitChange: (l: number) => void;
};

function ChannelTypeBadge({ type }: { type: LeadFollowUpType }) {
  const cfg = FOLLOWUP_TYPE_CONFIG[type] || { label: type, icon: "HelpCircle" };
  const getIcon = () => {
    switch (type) {
      case "call":
        return <Phone className="h-3 w-3" />;
      case "meeting":
        return <Users className="h-3 w-3" />;
      case "email":
        return <Mail className="h-3 w-3" />;
      case "whatsapp":
        return <MessageSquare className="h-3 w-3" />;
      case "visit":
        return <MapPin className="h-3 w-3" />;
      case "demo":
        return <Tv className="h-3 w-3" />;
      default:
        return <HelpCircle className="h-3 w-3" />;
    }
  };

  const getStyle = () => {
    switch (type) {
      case "call":
        return "bg-blue-50 text-blue-700 border-blue-200/80 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-900";
      case "meeting":
        return "bg-purple-50 text-purple-700 border-purple-200/80 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-900";
      case "email":
        return "bg-indigo-50 text-indigo-700 border-indigo-200/80 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-900";
      case "whatsapp":
        return "bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900";
      case "visit":
        return "bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900";
      case "demo":
        return "bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900";
      default:
        return "bg-slate-50 text-slate-700 border-slate-200/80 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700";
    }
  };

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${getStyle()}`}
    >
      {getIcon()}
      <span>{cfg.label}</span>
    </span>
  );
}

function StatusBadge({ status }: { status?: LeadFollowUpStatus }) {
  switch (status) {
    case "completed":
      return (
        <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:border-emerald-900/40 dark:bg-emerald-950/30 dark:text-emerald-300">
          <CheckCircle2 className="h-3 w-3" />
          Completed
        </span>
      );
    case "cancelled":
      return (
        <span className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-300">
          Cancelled
        </span>
      );
    case "rescheduled":
      return (
        <span className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-700 dark:border-blue-900/40 dark:bg-blue-950/30 dark:text-blue-300">
          Rescheduled
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-300">
          <Clock className="h-3 w-3" />
          Pending
        </span>
      );
  }
}

function UserAvatar({ name, size = "sm" }: { name?: string; size?: "sm" | "xs" }) {
  const initials = name
    ? name
        .split(" ")
        .map((p) => p[0])
        .filter(Boolean)
        .slice(0, 2)
        .join("")
        .toUpperCase()
    : "?";

  const sizeClass = size === "xs" ? "h-5 w-5 text-[9px]" : "h-6 w-6 text-[10px]";

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full bg-slate-200 dark:bg-slate-700 font-bold text-slate-700 dark:text-slate-200 ${sizeClass}`}
      title={name || "User"}
    >
      {initials}
    </span>
  );
}

export function FollowUpsManageTable({
  records,
  isLoading,
  portalHome = "/dashboard",
  onComplete,
  onAddComment,
  page,
  limit,
  totalCount,
  onPageChange,
  onLimitChange,
}: Props) {
  const todayYmd = toLocalYmd(new Date());
  const { data: companyData } = useGetCompanyInfoQuery();
  const dynamicCompanyName = companyData?.trade_name || companyData?.legal_name || "";

  if (isLoading) {
    return (
      <div className="flex min-h-[300px] flex-col items-center justify-center rounded-2xl border border-border bg-card p-12 text-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent mb-3" />
        <p className="text-xs text-muted-foreground font-medium">Loading follow-ups data...</p>
      </div>
    );
  }

  if (records.length === 0) {
    return (
      <div className="flex min-h-[260px] flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card/60 p-12 text-center">
        <CheckCircle2 className="h-10 w-10 text-emerald-500/60 mb-2" />
        <h3 className="text-sm font-bold text-foreground">No follow-ups found</h3>
        <p className="text-xs text-muted-foreground mt-1 max-w-sm">
          No follow-up records match the selected tab, scope, or search criteria.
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
              <th className="px-4 py-3 min-w-[170px]">Actions</th>
              <th className="px-4 py-3 min-w-[130px]">Ref No</th>
              <th className="px-4 py-3 min-w-[180px]">Customer / Organization</th>
              <th className="px-4 py-3 min-w-[140px]">Assignee (Owner)</th>
              <th className="px-4 py-3 min-w-[130px]">Created By</th>
              <th className="px-4 py-3 min-w-[200px]">Requirements &amp; Scope</th>
              <th className="px-4 py-3 min-w-[200px]">Products Requirements</th>
              <th className="px-4 py-3 min-w-[200px]">Last Remarks</th>
              <th className="px-4 py-3 text-center min-w-[100px]">Channel</th>
              <th className="px-4 py-3 text-center min-w-[110px]">Status</th>
              <th className="px-4 py-3 min-w-[130px]">Scheduled Date</th>
              <th className="px-4 py-3 min-w-[180px]">Notes / Context</th>
              <th className="px-4 py-3 text-right min-w-[110px]">Value (₹)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {records.map((fu) => {
              const itemYmd = fu.follow_up_date ? toLocalYmd(fu.follow_up_date) : "";
              const isPending = fu.status !== "completed" && fu.status !== "cancelled";
              const isOverdue = isPending && itemYmd < todayYmd;
              const isDueToday = isPending && itemYmd === todayYmd;

              const leadObj =
                typeof fu.lead === "object" && fu.lead !== null ? (fu.lead as any) : null;

              const leadId = leadObj?._id ? String(leadObj._id) : (fu.lead ? String(fu.lead) : "");

              const refNo = leadObj?.lead_no ? `#${leadObj.lead_no}` : "—";

              const customerName =
                leadObj?.name ||
                leadObj?.company_name ||
                leadObj?.party_id?.legal_name ||
                leadObj?.party_id?.party_name ||
                "—";

              const companyName =
                leadObj?.company_name && leadObj.company_name !== customerName
                  ? leadObj.company_name
                  : leadObj?.party_id?.legal_name && leadObj.party_id.legal_name !== customerName
                  ? leadObj.party_id.legal_name
                  : null;

              const phone = leadObj?.phone || leadObj?.alternate_phone || leadObj?.contacts?.[0]?.phone || "";
              const cleanPhone = phone.replace(/[^0-9]/g, "");
              const companySuffix = dynamicCompanyName ? ` with ${dynamicCompanyName}` : "";
              const whatsappLink = cleanPhone
                ? `https://wa.me/${cleanPhone.startsWith("91") ? cleanPhone : `91${cleanPhone}`}?text=${encodeURIComponent(
                    `Hello, following up on your requirement${companySuffix}.`
                  )}`
                : "";

              const createdByName =
                typeof leadObj?.created_by === "object" && leadObj?.created_by !== null
                  ? leadObj.created_by.name || "—"
                  : "—";

              const requirementText = [leadObj?.requirement_details, leadObj?.requirement, leadObj?.notes]
                .filter(Boolean)
                .join(" — ");

              const productsList = Array.isArray(leadObj?.products) ? leadObj.products : [];
              const lastAction = leadObj?.last_action || (Array.isArray(fu.actions) && fu.actions.length > 0 ? fu.actions[fu.actions.length - 1] : null);
              const commercialValue = Number(leadObj?.estimated_value || 0);

              const ownerName = getFollowUpSalesRepName(fu);

              const targetUrl = leadId ? `${portalHome}/leads/${leadId}` : "#";

              return (
                <tr
                  key={fu._id}
                  className={`hover:bg-surface-muted/30 transition-colors ${
                    isOverdue ? "bg-rose-500/[0.02]" : ""
                  }`}
                >
                  {/* Actions: Call, WA, Resolve, Comment, View */}
                  <td className="px-4 py-3 align-top whitespace-nowrap">
                    <div className="flex items-center gap-1.5">
                      {phone && (
                        <a
                          href={`tel:${phone}`}
                          className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2 py-1 text-[11px] font-bold text-blue-700 hover:bg-blue-100 dark:bg-blue-950/60 dark:text-blue-300 transition"
                          title={`Call ${phone}`}
                        >
                          <Phone className="h-3 w-3" />
                          <span>Call</span>
                        </a>
                      )}
                      {whatsappLink && (
                        <a
                          href={whatsappLink}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-bold text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300 transition"
                          title="WhatsApp"
                        >
                          <MessageCircle className="h-3 w-3" />
                          <span>WA</span>
                        </a>
                      )}
                      {isPending && (
                        <button
                          type="button"
                          onClick={() => onComplete(fu)}
                          className="inline-flex items-center gap-1 rounded-lg bg-primary px-2.5 py-1 text-[11px] font-bold text-white shadow-xs hover:bg-primary/90 transition cursor-pointer"
                          title="Resolve and complete follow-up"
                        >
                          <Check className="h-3 w-3" />
                          <span>Resolve</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onAddComment(fu)}
                        className="rounded-lg border border-border p-1 text-muted-foreground hover:bg-surface-muted hover:text-foreground transition cursor-pointer"
                        title="Add action note / comment"
                      >
                        <MessageSquarePlus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>

                  {/* Ref No */}
                  <td className="px-4 py-3 align-top whitespace-nowrap">
                    {leadId ? (
                      <Link
                        href={targetUrl}
                        className="inline-flex items-center gap-1 font-mono font-bold text-primary hover:underline"
                      >
                        <span>{refNo}</span>
                        <ExternalLink className="h-2.5 w-2.5 opacity-60" />
                      </Link>
                    ) : (
                      <span className="font-mono font-bold text-foreground">{refNo}</span>
                    )}
                    {leadObj?.priority && (
                      <div className="mt-1">
                        <span className="rounded bg-surface-muted px-1.5 py-0.5 text-[9px] font-bold uppercase text-muted-foreground">
                          {leadObj.priority}
                        </span>
                      </div>
                    )}
                  </td>

                  {/* Customer / Organization */}
                  <td className="px-4 py-3 align-top">
                    <p className="font-semibold text-foreground truncate max-w-[180px]" title={customerName}>
                      {customerName}
                    </p>
                    {companyName && (
                      <p className="text-[11px] text-muted-foreground truncate max-w-[180px] flex items-center gap-1 mt-0.5" title={companyName}>
                        <Building2 className="h-2.5 w-2.5 shrink-0" />
                        <span>{companyName}</span>
                      </p>
                    )}
                  </td>

                  {/* Assignee (Owner) */}
                  <td className="px-4 py-3 align-top whitespace-nowrap">
                    <span className="inline-flex items-center rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-800 dark:bg-blue-950/60 dark:text-blue-300">
                      {ownerName || "Unassigned"}
                    </span>
                  </td>

                  {/* Created By */}
                  <td className="px-4 py-3 align-top whitespace-nowrap text-muted-foreground font-medium">
                    {createdByName}
                  </td>

                  {/* Requirements & Scope */}
                  <td className="px-4 py-3 align-top max-w-[220px]">
                    {requirementText ? (
                      <p className="line-clamp-2 text-[11px] leading-relaxed text-foreground/90" title={requirementText}>
                        {requirementText}
                      </p>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>

                  {/* Products Requirements */}
                  <td className="px-4 py-3 align-top">
                    {productsList.length > 0 ? (
                      <div className="flex flex-wrap gap-1 max-w-[220px]">
                        {productsList.map((p: any, idx: number) => (
                          <span
                            key={`${p.product_name || "prod"}-${idx}`}
                            className="inline-flex items-center rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300"
                          >
                            {p.product_name || "Product"}
                            {p.quantity ? ` (${p.quantity})` : ""}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>

                  {/* Last Remarks */}
                  <td className="px-4 py-3 align-top max-w-[220px]">
                    {lastAction?.remarks || lastAction?.message ? (
                      <div>
                        <p className="line-clamp-2 text-[11px] font-medium text-foreground/90" title={lastAction.remarks || lastAction.message}>
                          {lastAction.remarks || lastAction.message}
                        </p>
                        {(lastAction.timestamp || lastAction.by_user?.name) && (
                          <p className="mt-0.5 text-[10px] text-muted-foreground">
                            {lastAction.timestamp ? formatLeadDate(lastAction.timestamp) : ""}
                            {lastAction.by_user?.name ? ` • ${lastAction.by_user.name}` : ""}
                          </p>
                        )}
                      </div>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>

                  {/* Channel */}
                  <td className="px-4 py-3 align-top text-center">
                    <ChannelTypeBadge type={fu.type || "call"} />
                  </td>

                  {/* Status */}
                  <td className="px-4 py-3 align-top text-center whitespace-nowrap">
                    {isOverdue ? (
                      <span className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300">
                        OVERDUE
                      </span>
                    ) : isDueToday ? (
                      <span className="inline-flex items-center gap-1 rounded-md border border-teal-200 bg-teal-50 px-2 py-0.5 text-[10px] font-bold text-teal-700 dark:border-teal-800 dark:bg-teal-950/40 dark:text-teal-300">
                        DUE TODAY
                      </span>
                    ) : (
                      <StatusBadge status={fu.status} />
                    )}
                  </td>

                  {/* Scheduled Date */}
                  <td className="px-4 py-3 align-top whitespace-nowrap">
                    <div className="font-medium text-foreground">
                      {fu.follow_up_date ? formatLeadDate(fu.follow_up_date) : "—"}
                    </div>
                    {fu.follow_up_time && (
                      <div className="text-[11px] text-muted-foreground mt-0.5">
                        {fu.follow_up_time}
                      </div>
                    )}
                  </td>

                  {/* Notes / Context */}
                  <td className="px-4 py-3 align-top max-w-[200px]">
                    {fu.notes ? (
                      <p className="line-clamp-2 font-medium text-foreground/90" title={fu.notes}>
                        {fu.notes}
                      </p>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                    {fu.outcome && (
                      <div className="mt-1 rounded bg-emerald-50/70 p-1 text-[10px] text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300">
                        <span className="font-bold">Outcome: </span>
                        <span>{fu.outcome}</span>
                      </div>
                    )}
                  </td>

                  {/* Value (₹) */}
                  <td className="px-4 py-3 align-top text-right font-semibold text-foreground whitespace-nowrap">
                    {commercialValue > 0 ? formatCurrencyINR(commercialValue) : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Pagination Bar */}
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
