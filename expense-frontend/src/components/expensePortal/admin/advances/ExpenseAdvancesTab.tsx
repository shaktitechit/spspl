"use client";

import React, { useState, useMemo, useEffect } from "react";
import {
  Search,
  RefreshCw,
  Plus,
  Wallet,
  CheckCircle2,
  XCircle,
  RotateCcw,
  DollarSign,
  Users,
  CreditCard,
  Building2,
  Zap,
  Filter,
} from "lucide-react";
import { toast } from "sonner";
import {
  useGetTourAdvancesQuery,
  useApproveTourAdvanceMutation,
  useRejectTourAdvanceMutation,
} from "@/store/api/workPlannerApiSlice";
import { formatCurrency, formatPlanDate, salesUserLabel } from "@/components/expensePortal/shared/workPlanUtils";
import {
  canApproveAdvanceRecord,
  canRejectAdvanceRecord,
  canDisburseAdvanceRecord,
  canRefundAdvanceRecord,
  resolveAdvanceOwnerId,
  getExpensePermissions,
} from "@/components/expensePortal/shared/expensePermissions";
import { ExpenseAttachmentList } from "@/components/expensePortal/shared/ExpenseAttachmentList";
import { FilePreviewModal, useFilePreview } from "@/components/expensePortal/shared/FilePreviewModal";
import { SearchableUserSelect, type UserSelectOption } from "@/components/expensePortal/shared/SearchableUserSelect";
import type { AuthUser, WorkPlanTourAdvanceRecord, TourAdvanceStatus, ExpenseAttachmentItem } from "@/types/workPlanner";

interface ExpenseAdvancesTabProps {
  currentUser: AuthUser | null | undefined;
  ownershipScope: "mine" | "team";
  selectedExecutive: string;
  setSelectedExecutive: (id: string) => void;
  executiveOptions: UserSelectOption[];
  dateFrom: string;
  setDateFrom: (d: string) => void;
  dateTo: string;
  setDateTo: (d: string) => void;
  onRequestAdvance: () => void;
  onIssueDirectAdvance?: () => void;
  isElevated?: boolean;
  onApproveAdvance: (advance: WorkPlanTourAdvanceRecord) => void;
  onAmendAdvance?: (advance: WorkPlanTourAdvanceRecord) => void;
  onRejectAdvance: (advance: WorkPlanTourAdvanceRecord) => void;
  onDisburseAdvance: (advance: WorkPlanTourAdvanceRecord) => void;
  onRefundAdvance?: (advance: WorkPlanTourAdvanceRecord) => void;
  sessionToken?: string | null;
  onOpenPreview?: (doc: { name: string; url: string; mime?: string }) => void;
}

export function ExpenseAdvancesTab({
  currentUser,
  ownershipScope,
  selectedExecutive,
  setSelectedExecutive,
  executiveOptions,
  dateFrom,
  setDateFrom,
  dateTo,
  setDateTo,
  onRequestAdvance,
  onIssueDirectAdvance,
  isElevated = false,
  onApproveAdvance,
  onAmendAdvance,
  onRejectAdvance,
  onDisburseAdvance,
  onRefundAdvance,
  sessionToken,
  onOpenPreview,
}: ExpenseAdvancesTabProps) {
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [draftSearch, setDraftSearch] = useState<string>("");
  const [draftExecutive, setDraftExecutive] = useState<string>(selectedExecutive);
  const [draftDateFrom, setDraftDateFrom] = useState<string>(dateFrom);
  const [draftDateTo, setDraftDateTo] = useState<string>(dateTo);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const perms = useMemo(() => getExpensePermissions(currentUser), [currentUser]);

  const {
    previewDoc,
    previewBlobUrl,
    previewLoading,
    openPreview,
    closePreview,
    downloadFile,
  } = useFilePreview(sessionToken);

  const handlePreview = onOpenPreview || openPreview;

  const [approveTourAdvanceMut] = useApproveTourAdvanceMutation();
  const [rejectTourAdvanceMut] = useRejectTourAdvanceMutation();

  const queryParams = useMemo(() => {
    const p: Record<string, string | number | undefined> = {
      page: currentPage,
      limit: 50,
    };
    if (statusFilter !== "all") p.status = statusFilter;
    if (selectedExecutive && selectedExecutive !== "all") p.user_id = selectedExecutive;
    if (dateFrom) p.from_date = dateFrom;
    if (dateTo) p.to_date = dateTo;
    return p;
  }, [currentPage, statusFilter, selectedExecutive, dateFrom, dateTo]);

  const { data: advancesRes, isLoading, refetch } = useGetTourAdvancesQuery(queryParams);

  const advances = advancesRes?.data || [];
  const total = advancesRes?.total || 0;
  const pages = advancesRes?.pages || 1;

  async function handleApprove(advanceId: string) {
    try {
      await approveTourAdvanceMut({ advanceId }).unwrap();
      toast.success("Tour advance request approved");
    } catch (err: any) {
      const msg = err?.data?.message || err?.message || "Failed to approve advance";
      toast.error(msg);
    }
  }

  async function handleReject(advanceId: string) {
    const reason = window.prompt("Enter rejection reason for this tour advance:");
    if (!reason || !reason.trim()) return;

    try {
      await rejectTourAdvanceMut({ advanceId, rejection_reason: reason.trim() }).unwrap();
      toast.success("Tour advance rejected");
    } catch (err: any) {
      const msg = err?.data?.message || err?.message || "Failed to reject advance";
      toast.error(msg);
    }
  }

  const filteredAdvances = useMemo(() => {
    if (!searchQuery.trim()) return advances;
    const q = searchQuery.toLowerCase();
    return advances.filter((adv) => {
      const num = (adv.advance_number || "").toLowerCase();
      const purpose = (adv.purpose || "").toLowerCase();
      const userLabel = salesUserLabel(adv.sales_user, executiveOptions).toLowerCase();
      return num.includes(q) || purpose.includes(q) || userLabel.includes(q);
    });
  }, [advances, searchQuery, executiveOptions]);

  function renderStatusBadge(status: TourAdvanceStatus, isAmended?: boolean) {
    let badge: React.ReactNode = null;
    switch (status) {
      case "pending":
        badge = (
          <span className="rounded-md bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
            Pending Approval
          </span>
        );
        break;
      case "approved":
        badge = (
          <span className="rounded-md bg-sky-500/10 px-2 py-0.5 text-[11px] font-semibold text-sky-600 dark:text-sky-400">
            Approved (To Disburse)
          </span>
        );
        break;
      case "disbursed":
        badge = (
          <span className="rounded-md bg-purple-500/10 px-2 py-0.5 text-[11px] font-semibold text-purple-600 dark:text-purple-400">
            Disbursed / In Hand
          </span>
        );
        break;
      case "settled":
        badge = (
          <span className="rounded-md bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
            Fully Settled
          </span>
        );
        break;
      case "refunded":
        badge = (
          <span className="rounded-md bg-zinc-500/10 px-2 py-0.5 text-[11px] font-semibold text-zinc-600 dark:text-zinc-400">
            Refunded / Closed
          </span>
        );
        break;
      case "rejected":
        badge = (
          <span className="rounded-md bg-rose-500/10 px-2 py-0.5 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
            Rejected
          </span>
        );
        break;
      default:
        badge = (
          <span className="rounded-md bg-surface-muted px-2 py-0.5 text-[11px] font-semibold text-muted">
            {status}
          </span>
        );
        break;
    }

    return (
      <div className="inline-flex items-center gap-1 flex-wrap">
        {badge}
        {isAmended ? (
          <span
            className="rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-amber-700 dark:text-amber-400 border border-amber-500/30"
            title="Advance approval has been amended"
          >
            Amended
          </span>
        ) : null}
      </div>
    );
  }

  useEffect(() => {
    setDraftExecutive(selectedExecutive);
  }, [selectedExecutive]);

  useEffect(() => {
    setDraftDateFrom(dateFrom);
  }, [dateFrom]);

  useEffect(() => {
    setDraftDateTo(dateTo);
  }, [dateTo]);

  const hasActiveFilters = Boolean(
    statusFilter !== "all" ||
    (selectedExecutive && selectedExecutive !== "all") ||
    (draftExecutive && draftExecutive !== "all") ||
    dateFrom ||
    dateTo ||
    draftDateFrom ||
    draftDateTo ||
    searchQuery ||
    draftSearch
  );

  function applyFilters() {
    if (draftDateFrom && draftDateTo && draftDateFrom > draftDateTo) {
      toast.error("From Date cannot be later than To Date.");
      return;
    }
    setSearchQuery(draftSearch);
    setSelectedExecutive(draftExecutive);
    setDateFrom(draftDateFrom);
    setDateTo(draftDateTo);
    setCurrentPage(1);
  }

  function resetFilters() {
    setStatusFilter("all");
    setDraftExecutive("all");
    setSelectedExecutive("all");
    setDraftDateFrom("");
    setDateFrom("");
    setDraftDateTo("");
    setDateTo("");
    setDraftSearch("");
    setSearchQuery("");
    setCurrentPage(1);
  }

  return (
    <div className="space-y-3.5">
      {/* Top Controls & Request Button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-card p-3.5 rounded-2xl border border-border shadow-2xs">
        <div className="flex items-center gap-1 rounded-xl border border-border bg-surface-muted/50 p-1 overflow-x-auto scrollbar-none">
          {["all", "pending", "approved", "disbursed", "settled", "refunded", "rejected"].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => {
                setStatusFilter(st);
                setCurrentPage(1);
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize whitespace-nowrap active:scale-95 transition shrink-0 cursor-pointer ${statusFilter === st
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted hover:bg-surface-muted hover:text-foreground"
                }`}
            >
              {st}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {getExpensePermissions(currentUser).isAdmin ? (
            <button
              type="button"
              onClick={onIssueDirectAdvance || onRequestAdvance}
              className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 active:scale-95 transition shadow-xs shrink-0 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Sanction Advance</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onRequestAdvance}
              className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 active:scale-95 transition shadow-xs shrink-0 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Request Tour Advance</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3 bg-card p-3 rounded-2xl border border-border shadow-2xs flex-wrap">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted pointer-events-none" />
          <input
            type="text"
            value={draftSearch}
            onChange={(e) => setDraftSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                applyFilters();
              }
            }}
            placeholder="Search advance number, purpose, executive..."
            className="w-full rounded-lg border border-border bg-surface-muted pl-9 pr-3 py-1.5 text-xs text-foreground outline-none focus:border-primary"
          />
        </div>

        {executiveOptions.length > 0 && (
          <div className="flex items-center gap-1.5">
            <Users className="h-3.5 w-3.5 text-muted shrink-0" />
            <SearchableUserSelect
              options={executiveOptions}
              value={draftExecutive}
              onChange={(val) => setDraftExecutive(val)}
              allLabel="All Users"
              buttonClassName="min-w-[155px] max-w-[210px]"
            />
          </div>
        )}

        <div className="flex items-center gap-1.5 flex-wrap">
          <input
            type="date"
            value={draftDateFrom}
            onChange={(e) => setDraftDateFrom(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                applyFilters();
              }
            }}
            className="rounded-lg border border-border bg-surface-muted px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-primary"
          />
          <span className="text-xs text-muted">to</span>
          <input
            type="date"
            value={draftDateTo}
            onChange={(e) => setDraftDateTo(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                applyFilters();
              }
            }}
            className="rounded-lg border border-border bg-surface-muted px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-primary"
          />
          <button
            type="button"
            onClick={applyFilters}
            disabled={isLoading}
            className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground hover:bg-primary-hover active:scale-95 transition cursor-pointer whitespace-nowrap shadow-2xs disabled:opacity-50"
            title="Apply search, user, and date filters"
          >
            <Filter className="h-3.5 w-3.5" />
            <span>Filter</span>
          </button>
        </div>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={resetFilters}
            className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 active:scale-95 transition cursor-pointer whitespace-nowrap"
          >
            Clear Filters
          </button>
        )}

        <button
          type="button"
          onClick={() => refetch()}
          disabled={isLoading}
          className="rounded-lg p-2 text-muted hover:bg-surface-muted hover:text-foreground transition cursor-pointer"
          title="Refresh table"
        >
          <RefreshCw className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`} />
        </button>
      </div>

      {/* Advances Table Container */}
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        {/* Mobile View */}
        <div className="md:hidden divide-y divide-border">
          {isLoading ? (
            <div className="p-8 text-center text-xs text-muted">Loading tour advances…</div>
          ) : filteredAdvances.length === 0 ? (
            <div className="p-8 text-center text-xs text-muted">No tour advances found.</div>
          ) : (
            filteredAdvances.map((adv) => {
              const advId = adv._id || adv.id || "";
              const sUserName = salesUserLabel(adv.sales_user, executiveOptions);
              const remaining = adv.remaining_balance ?? (adv.disbursed_amount ?? adv.amount);

              const canApprove = canApproveAdvanceRecord(currentUser, adv);
              const canReject = canRejectAdvanceRecord(currentUser, adv);
              const canDisburse = canDisburseAdvanceRecord(currentUser, adv);
              const canRefund = canRefundAdvanceRecord(currentUser, adv);

              return (
                <div key={advId} className="p-4 space-y-2 hover:bg-surface-muted/30 transition">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono text-xs font-bold text-foreground">
                        {adv.advance_number}
                      </span>
                      <div className="text-[11px] text-muted mt-0.5">
                        {formatPlanDate(adv.request_date)} • {sUserName}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-xs font-extrabold text-foreground">
                        {formatCurrency(adv.amount)}
                      </div>
                      {adv.status !== "pending" && adv.status !== "rejected" && (
                        <div className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                          Appr: {formatCurrency(adv.approved_amount != null ? adv.approved_amount : adv.amount)}
                        </div>
                      )}
                      <div className="mt-1">{renderStatusBadge(adv.status, adv.is_amended)}</div>
                    </div>
                  </div>

                  <p className="text-xs text-muted">{adv.purpose}</p>

                  {adv.status === "disbursed" && (
                    <div className="rounded-lg bg-surface-muted/50 p-2 text-[11px] flex justify-between">
                      <span className="text-muted">Unspent Balance:</span>
                      <span className="font-bold text-purple-600 dark:text-purple-400">
                        {formatCurrency(remaining)}
                      </span>
                    </div>
                  )}

                  {/* Attachments preview list */}
                  {((adv.attachment_details && adv.attachment_details.length > 0) ||
                    (adv.disbursement_attachment_details && adv.disbursement_attachment_details.length > 0) ||
                    (adv.attachments && adv.attachments.length > 0)) && (
                      <div className="pt-1">
                        <ExpenseAttachmentList
                          attachments={[
                            ...(adv.attachment_details || []),
                            ...(adv.disbursement_attachment_details || []),
                          ]}
                          attachmentIds={[
                            ...(adv.attachments || []),
                            ...(adv.disbursement_attachments || []),
                          ]}
                          onPreview={handlePreview}
                          onDownload={downloadFile}
                        />
                      </div>
                    )}

                  {/* Actions */}
                  <div className="flex items-center justify-end gap-1.5 pt-1 border-t border-border/50">
                    {canApprove && (
                      <button
                        type="button"
                        onClick={() => onApproveAdvance(adv)}
                        className="rounded bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700 transition cursor-pointer"
                      >
                        Approve
                      </button>
                    )}
                    {(adv.status === "approved" || adv.status === "disbursed") && perms.isAdmin && onAmendAdvance && (
                      <button
                        type="button"
                        onClick={() => onAmendAdvance(adv)}
                        className="rounded border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold text-amber-700 dark:text-amber-400 hover:bg-amber-500/20 transition cursor-pointer"
                      >
                        Amend Approval
                      </button>
                    )}
                    {canReject && (
                      <button
                        type="button"
                        onClick={() => onRejectAdvance(adv)}
                        className="rounded bg-rose-500/10 px-2.5 py-1 text-[11px] font-semibold text-rose-500 hover:bg-rose-500/20 transition cursor-pointer"
                      >
                        Reject
                      </button>
                    )}
                    {canDisburse && (
                      <button
                        type="button"
                        onClick={() => onDisburseAdvance(adv)}
                        className="rounded bg-purple-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-purple-700 transition cursor-pointer"
                      >
                        Disburse
                      </button>
                    )}
                    {canRefund && onRefundAdvance && (
                      <button
                        type="button"
                        onClick={() => onRefundAdvance(adv)}
                        className="rounded border border-purple-500/30 bg-purple-500/10 px-2.5 py-1 text-[11px] font-semibold text-purple-600 hover:bg-purple-500/20 transition cursor-pointer"
                      >
                        Refund / Recover
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Desktop View */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs text-muted">
            <thead className="border-b border-border bg-surface-muted/50 text-[11px] font-semibold uppercase text-foreground">
              <tr>
                <th className="px-4 py-3">Adv Number</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Executive</th>
                <th className="px-4 py-3">Purpose / Notes</th>
                <th className="px-4 py-3">Req Amount</th>
                <th className="px-4 py-3">Approved Amount</th>
                <th className="px-4 py-3">Disbursed / Balance</th>
                <th className="px-4 py-3">Attachments</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Approved By</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                <tr>
                  <td colSpan={11} className="p-8 text-center text-xs text-muted">
                    Loading tour advances…
                  </td>
                </tr>
              ) : filteredAdvances.length === 0 ? (
                <tr>
                  <td colSpan={11} className="p-8 text-center text-xs text-muted">
                    No tour advances found.
                  </td>
                </tr>
              ) : (
                filteredAdvances.map((adv) => {
                  const advId = adv._id || adv.id || "";
                  const sUserName = salesUserLabel(adv.sales_user, executiveOptions);
                  const remaining = adv.remaining_balance ?? (adv.disbursed_amount ?? adv.amount);

                  const canApprove = canApproveAdvanceRecord(currentUser, adv);
                  const canReject = canRejectAdvanceRecord(currentUser, adv);
                  const canDisburse = canDisburseAdvanceRecord(currentUser, adv);
                  const canRefund = canRefundAdvanceRecord(currentUser, adv);

                  const allAtts = [
                    ...(adv.attachment_details || []),
                    ...(adv.disbursement_attachment_details || []),
                  ];
                  const allAttIds = [
                    ...(adv.attachments || []),
                    ...(adv.disbursement_attachments || []),
                  ];

                  return (
                    <tr key={advId} className="hover:bg-surface-muted/30 transition">
                      <td className="px-4 py-3 font-mono font-bold text-foreground whitespace-nowrap">
                        {adv.advance_number}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap font-medium text-foreground">
                        {formatPlanDate(adv.request_date)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap font-semibold text-foreground">
                        {sUserName}
                      </td>
                      <td className="px-4 py-3 max-w-xs">
                        <p className="text-xs text-foreground font-medium line-clamp-1">{adv.purpose}</p>
                        {adv.notes && <p className="text-[11px] text-muted line-clamp-1">{adv.notes}</p>}
                      </td>
                      <td className="px-4 py-3 font-medium text-foreground whitespace-nowrap">
                        {formatCurrency(adv.amount)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {adv.status === "pending" ? (
                          <span className="text-[11px] text-muted italic">Pending</span>
                        ) : adv.status === "rejected" ? (
                          <span className="text-[11px] font-semibold text-rose-500">Rejected</span>
                        ) : (
                          <div>
                            <span className="font-bold text-emerald-600 dark:text-emerald-400">
                              {formatCurrency(adv.approved_amount != null ? adv.approved_amount : adv.amount)}
                            </span>
                            {adv.approved_amount != null && adv.approved_amount !== adv.amount && (
                              <span className={`block text-[10px] font-semibold ${adv.approved_amount < adv.amount ? "text-amber-600 dark:text-amber-400" : "text-sky-600 dark:text-sky-400"
                                }`}>
                                {adv.approved_amount < adv.amount
                                  ? `-${formatCurrency(adv.amount - adv.approved_amount)}`
                                  : `+${formatCurrency(adv.approved_amount - adv.amount)}`}
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {adv.disbursed_amount != null ? (
                          <div>
                            <span className="font-semibold text-foreground">
                              {formatCurrency(adv.disbursed_amount)}
                            </span>
                            <span className="text-[11px] text-purple-600 dark:text-purple-400 block font-medium">
                              Bal: {formatCurrency(remaining)}
                            </span>
                          </div>
                        ) : (
                          <span className="text-muted">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap max-w-[180px]">
                        {allAtts.length > 0 || allAttIds.length > 0 ? (
                          <ExpenseAttachmentList
                            attachments={allAtts}
                            attachmentIds={allAttIds}
                            onPreview={handlePreview}
                            onDownload={downloadFile}
                          />
                        ) : (
                          <span className="text-muted text-[11px]">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">{renderStatusBadge(adv.status, adv.is_amended)}</td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {adv.approved_by ? (
                          <div>
                            <span className="font-semibold text-foreground text-xs block">
                              {typeof adv.approved_by === "object"
                                ? (adv.approved_by as any).name || (adv.approved_by as any).email
                                : adv.approved_by}
                            </span>
                            {adv.approved_at && (
                              <span className="text-[10px] text-muted block">
                                {formatPlanDate(adv.approved_at)}
                              </span>
                            )}
                          </div>
                        ) : adv.status === "approved" || adv.status === "disbursed" || adv.status === "settled" ? (
                          <span className="text-emerald-600 font-semibold text-xs">Approved</span>
                        ) : (
                          <span className="text-muted text-[11px]">— Pending</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          {canApprove && (
                            <button
                              type="button"
                              onClick={() => onApproveAdvance(adv)}
                              className="rounded bg-emerald-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700 transition cursor-pointer"
                            >
                              Approve
                            </button>
                          )}
                          {(adv.status === "approved" || adv.status === "disbursed") && perms.isAdmin && onAmendAdvance && (
                            <button
                              type="button"
                              onClick={() => onAmendAdvance(adv)}
                              className="rounded border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-[11px] font-semibold text-amber-700 dark:text-amber-400 hover:bg-amber-500/20 transition cursor-pointer"
                              title="Amend Sanctioned Amount or Revoke Approval"
                            >
                              Amend Approval
                            </button>
                          )}
                          {canReject && (
                            <button
                              type="button"
                              onClick={() => onRejectAdvance(adv)}
                              className="rounded bg-rose-500/10 px-2 py-1 text-[11px] font-semibold text-rose-500 hover:bg-rose-500/20 transition cursor-pointer"
                            >
                              Reject
                            </button>
                          )}
                          {canDisburse && (
                            <button
                              type="button"
                              onClick={() => onDisburseAdvance(adv)}
                              className="rounded bg-purple-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-purple-700 transition cursor-pointer"
                            >
                              Disburse
                            </button>
                          )}
                          {canRefund && onRefundAdvance && (
                            <button
                              type="button"
                              onClick={() => onRefundAdvance(adv)}
                              className="rounded border border-purple-500/30 bg-purple-500/10 px-2 py-1 text-[11px] font-semibold text-purple-600 hover:bg-purple-500/20 transition cursor-pointer"
                              title="Record unspent advance refund"
                            >
                              Refund
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {pages > 1 && (
          <div className="flex items-center justify-between border-t border-border px-4 py-3 text-xs">
            <div className="text-muted">
              Showing page <span className="font-semibold text-foreground">{currentPage}</span> of{" "}
              <span className="font-semibold text-foreground">{pages}</span> ({total} items)
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={currentPage <= 1 || isLoading}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-border px-3 py-1 font-medium text-foreground hover:bg-surface-muted disabled:opacity-50 transition"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={currentPage >= pages || isLoading}
                onClick={() => setCurrentPage((p) => Math.min(pages, p + 1))}
                className="rounded-lg border border-border px-3 py-1 font-medium text-foreground hover:bg-surface-muted disabled:opacity-50 transition"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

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
