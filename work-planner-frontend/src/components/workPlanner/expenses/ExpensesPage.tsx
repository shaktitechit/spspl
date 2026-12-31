"use client";

import React, { useState, useMemo, useEffect } from "react";
import {
  BookOpen,
  Wallet,
  Receipt,
  FileCheck,
  RotateCcw,
  CreditCard,
  Printer,
  Search,
  Calendar,
  RefreshCw,
  Scale,
  Eye,
  Info,
  User,
  Plus,
  Clock,
  CheckCircle,
  XCircle,
  FileText,
  Download,
  FileSpreadsheet,
  ChevronDown,
  ChevronRight,
  UserCheck,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { usePdfCompanyLetterhead } from "../shared/pdfCompanyLetterhead";
import {
  downloadPdfReport,
  formatAmountForPdf,
  formatCurrencyForPdf,
  type PdfReportColumn,
  type PdfReportRow,
} from "../shared/exportPdfReport";
import { downloadExcelReport } from "../shared/exportExcelReport";
import {
  useGetExecutivePassbookQuery,
  useGetExpenseKpisQuery,
  useCreateDirectExpenseMutation,
  useSubmitDirectExpenseMutation,
  useDeleteDirectExpenseMutation,
} from "@/store/api/workPlannerApiSlice";
import { readSessionFromStorage } from "@/utils/authStorage";
import {
  formatCurrency,
  formatPlanDate,
  hasTimeComponent,
  formatTimeWithSeconds,
} from "../shared/workPlanUtils";
import { ExpenseAttachmentList } from "./ExpenseAttachmentList";
import { FilePreviewModal, useFilePreview } from "../shared/FilePreviewModal";
import { SettlementVoucherModal } from "./SettlementVoucherModal";
import { RequestAdvanceModal } from "./RequestAdvanceModal";
import { DownloadExpensesModal } from "./DownloadExpensesModal";
import { ExpenseFormModal, type ExpenseFormPayload } from "./ExpenseFormModal";
import type { PassbookLedgerEntry } from "@/types/workPlanner";
import { calculateDateRange } from "../dashboard/DashboardDateFilter";

function renderPassbookStatusBadge(status: string | undefined, entryType: string) {
  const s = (status || "").toLowerCase();
  if (
    entryType === "advance_disbursement" ||
    entryType === "payment_entry" ||
    entryType === "settlement_voucher" ||
    s === "approved" ||
    s === "settled" ||
    s === "disbursed"
  ) {
    return (
      <span className="inline-flex items-center gap-1 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 px-2 py-0.5 text-[10px] font-bold uppercase whitespace-nowrap">
        <CheckCircle className="h-2.5 w-2.5" />
        {s || (entryType === "payment_entry" ? "PAID" : entryType === "settlement_voucher" ? "SETTLED" : "DISBURSED")}
      </span>
    );
  }
  if (s === "submitted" || s === "pending" || entryType === "advance_requested") {
    return (
      <span className="inline-flex items-center gap-1 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 px-2 py-0.5 text-[10px] font-bold uppercase whitespace-nowrap">
        <Clock className="h-2.5 w-2.5" />
        {s || "PENDING"}
      </span>
    );
  }
  if (entryType === "advance_approved") {
    return (
      <span className="inline-flex items-center gap-1 rounded bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20 px-2 py-0.5 text-[10px] font-bold uppercase whitespace-nowrap">
        <CheckCircle className="h-2.5 w-2.5" />
        APPROVED
      </span>
    );
  }
  if (s === "rejected" || entryType === "advance_rejected" || entryType === "expense_rejected") {
    return (
      <span className="inline-flex items-center gap-1 rounded bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 px-2 py-0.5 text-[10px] font-bold uppercase whitespace-nowrap">
        <XCircle className="h-2.5 w-2.5" />
        REJECTED
      </span>
    );
  }
  if (s === "draft" || entryType === "expense_draft") {
    return (
      <span className="inline-flex items-center gap-1 rounded bg-slate-500/10 text-slate-600 dark:text-slate-400 border border-slate-500/20 px-2 py-0.5 text-[10px] font-bold uppercase whitespace-nowrap">
        <FileText className="h-2.5 w-2.5" />
        DRAFT
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded bg-surface-muted text-muted border border-border px-2 py-0.5 text-[10px] font-bold uppercase whitespace-nowrap">
      {s || "POSTED"}
    </span>
  );
}

function renderEventTypeBadge(entry: PassbookLedgerEntry) {
  switch (entry.entry_type) {
    case "advance_disbursement":
      return (
        <span className="inline-flex items-center gap-1 rounded bg-purple-500/10 text-purple-700 dark:text-purple-300 border border-purple-500/20 px-2 py-0.5 text-[10px] font-bold uppercase whitespace-nowrap">
          <Wallet className="h-3 w-3" />
          <span>Adv Disbursed</span>
        </span>
      );
    case "advance_requested":
      return (
        <span className="inline-flex items-center gap-1 rounded bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20 px-2 py-0.5 text-[10px] font-bold uppercase whitespace-nowrap">
          <Clock className="h-3 w-3" />
          <span>Adv Requested</span>
        </span>
      );
    case "advance_approved":
      return (
        <span className="inline-flex items-center gap-1 rounded bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-500/20 px-2 py-0.5 text-[10px] font-bold uppercase whitespace-nowrap">
          <CheckCircle className="h-3 w-3" />
          <span>Adv Approved</span>
        </span>
      );
    case "advance_refund":
      return (
        <span className="inline-flex items-center gap-1 rounded bg-teal-500/10 text-teal-700 dark:text-teal-300 border border-teal-500/20 px-2 py-0.5 text-[10px] font-bold uppercase whitespace-nowrap">
          <RotateCcw className="h-3 w-3" />
          <span>Adv Refund</span>
        </span>
      );
    case "advance_rejected":
      return (
        <span className="inline-flex items-center gap-1 rounded bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/20 px-2 py-0.5 text-[10px] font-bold uppercase whitespace-nowrap">
          <XCircle className="h-3 w-3" />
          <span>Adv Rejected</span>
        </span>
      );
    case "expense_authorized":
      return (
        <span className="inline-flex items-center gap-1 rounded bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-500/20 px-2 py-0.5 text-[10px] font-bold uppercase whitespace-nowrap">
          <ShieldCheck className="h-3 w-3" />
          <span>Claim Authorized</span>
        </span>
      );
    case "expense_approved":
      return (
        <span className="inline-flex items-center gap-1 rounded bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-500/20 px-2 py-0.5 text-[10px] font-bold uppercase whitespace-nowrap">
          <Receipt className="h-3 w-3" />
          <span>Approved Claim</span>
        </span>
      );
    case "expense_submitted":
      return (
        <span className="inline-flex items-center gap-1 rounded bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20 px-2 py-0.5 text-[10px] font-bold uppercase whitespace-nowrap">
          <Clock className="h-3 w-3" />
          <span>Claim Submitted</span>
        </span>
      );
    case "expense_draft":
      return (
        <span className="inline-flex items-center gap-1 rounded bg-slate-500/10 text-slate-700 dark:text-slate-300 border border-slate-500/20 px-2 py-0.5 text-[10px] font-bold uppercase whitespace-nowrap">
          <FileText className="h-3 w-3" />
          <span>Draft Claim</span>
        </span>
      );
    case "expense_rejected":
      return (
        <span className="inline-flex items-center gap-1 rounded bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/20 px-2 py-0.5 text-[10px] font-bold uppercase whitespace-nowrap">
          <XCircle className="h-3 w-3" />
          <span>Claim Rejected</span>
        </span>
      );
    case "payment_entry":
      return (
        <span className="inline-flex items-center gap-1 rounded bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-500/20 px-2 py-0.5 text-[10px] font-bold uppercase whitespace-nowrap">
          <CreditCard className="h-3 w-3" />
          <span>Treasury Payment</span>
        </span>
      );
    case "settlement_voucher":
      return (
        <span className="inline-flex items-center gap-1 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 px-2 py-0.5 text-[10px] font-bold uppercase whitespace-nowrap">
          <FileCheck className="h-3 w-3" />
          <span>Settlement Voucher</span>
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 rounded bg-surface-muted text-muted border border-border px-2 py-0.5 text-[10px] font-bold uppercase whitespace-nowrap">
          <span>{entry.title || "Transaction"}</span>
        </span>
      );
  }
}

export function ExpensesPage() {
  const session = readSessionFromStorage();
  const currentUser = session?.user;
  const sessionToken = session?.token;
  const userId = String(currentUser?._id || (currentUser as any)?.id || "");

  // Filter States - Default to unqueried initially until user filters
  const defaultRange = useMemo(() => calculateDateRange("current_month"), []);
  const [fromDate, setFromDate] = useState<string>("");
  const [toDate, setToDate] = useState<string>("");
  const [hasFiltered, setHasFiltered] = useState<boolean>(false);
  const [appliedFromDate, setAppliedFromDate] = useState<string>("");
  const [appliedToDate, setAppliedToDate] = useState<string>("");
  const [typeFilter, setTypeFilter] = useState<"all" | "advance" | "payment" | "expense" | "settlement">("all");
  const [advanceSubFilter, setAdvanceSubFilter] = useState<"all" | "disbursed" | "pending" | "refund" | "rejected">("all");
  const [claimSubFilter, setClaimSubFilter] = useState<"all" | "draft" | "submitted" | "approved" | "rejected">("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [expandedEntryId, setExpandedEntryId] = useState<string | null>(null);
  const [tableViewMode, setTableViewMode] = useState<"grouped" | "flat">("grouped");
  const LEDGER_PAGE_SIZE = 10;
  const [currentPage, setCurrentPage] = useState<number>(1);

  const isCurrentMonthActive = Boolean(
    hasFiltered &&
    appliedFromDate &&
    appliedToDate &&
    appliedFromDate === defaultRange.from &&
    appliedToDate === defaultRange.to
  );

  const handleApplyThisMonth = () => {
    const range = calculateDateRange("current_month");
    setFromDate(range.from);
    setToDate(range.to);
    setAppliedFromDate(range.from);
    setAppliedToDate(range.to);
    setHasFiltered(true);
  };

  const handleApplyDateFilter = () => {
    if (!fromDate && !toDate) {
      toast.error("Please select at least a From or To date to filter.");
      return;
    }
    if (fromDate && toDate && fromDate > toDate) {
      toast.error("From Date cannot be later than To Date.");
      return;
    }
    setAppliedFromDate(fromDate);
    setAppliedToDate(toDate);
    setHasFiltered(true);
  };

  const handleResetFilters = () => {
    setFromDate("");
    setToDate("");
    setAppliedFromDate("");
    setAppliedToDate("");
    setSearchQuery("");
    setTypeFilter("all");
    setClaimSubFilter("all");
    setAdvanceSubFilter("all");
    setHasFiltered(false);
  };

  // Modals State
  const [requestAdvanceOpen, setRequestAdvanceOpen] = useState<boolean>(false);
  const [addClaimOpen, setAddClaimOpen] = useState<boolean>(false);
  const [selectedVoucherId, setSelectedVoucherId] = useState<string | null>(null);
  const [exportClaimsModalOpen, setExportClaimsModalOpen] = useState<boolean>(false);

  const [createDirectExpense, { isLoading: creatingDirectClaim }] = useCreateDirectExpenseMutation();
  const [submitDirectExpense] = useSubmitDirectExpenseMutation();
  const [deleteDirectExpense] = useDeleteDirectExpenseMutation();

  // PDF & Export Download State
  const letterhead = usePdfCompanyLetterhead();
  const [downloadingPdf, setDownloadingPdf] = useState<boolean>(false);
  const [downloadingExcel, setDownloadingExcel] = useState<boolean>(false);
  const [downloadingCsv, setDownloadingCsv] = useState<boolean>(false);

  // File Preview Hook
  const {
    previewDoc,
    previewBlobUrl,
    previewLoading,
    openPreview,
    closePreview,
    downloadFile,
  } = useFilePreview(sessionToken);

  // 1. All-time Passbook query for top dossier KPI summary cards (ALWAYS populated)
  const {
    data: allTimePassbookData,
    isLoading: isAllTimeLoading,
    isFetching: isAllTimeFetching,
    refetch: refetchAllTimePassbook,
  } = useGetExecutivePassbookQuery(
    { userId },
    { skip: !userId }
  );

  // 2. Query Passbook for statement table filtered by date (when applied)
  const {
    data: filteredPassbookData,
    isLoading: isFilteredLoading,
    isFetching: isFilteredFetching,
    refetch: refetchFilteredPassbook,
  } = useGetExecutivePassbookQuery(
    {
      userId,
      from_date: appliedFromDate || undefined,
      to_date: appliedToDate || undefined,
    },
    { skip: !userId || !hasFiltered }
  );

  // Query KPI summary for logged-in user
  const {
    data: kpiSummary,
    isFetching: isKpiFetching,
    refetch: refetchKpis,
  } = useGetExpenseKpisQuery(
    {
      scope: "mine",
      user_id: userId,
    },
    { skip: !userId }
  );

  const passbookData = hasFiltered ? filteredPassbookData : allTimePassbookData;
  const isLoading = hasFiltered ? isFilteredLoading : isAllTimeLoading;
  const isFetching = isAllTimeFetching || isFilteredFetching || isKpiFetching;
  const refetch = () => {
    refetchAllTimePassbook();
    if (hasFiltered) refetchFilteredPassbook();
    refetchKpis();
  };

  const rawEntries: PassbookLedgerEntry[] = passbookData?.entries || [];

  // Counts by category
  const counts = useMemo(() => {
    let advances = 0;
    let advancesDisbursed = 0;
    let advancesPending = 0;
    let advancesRefund = 0;
    let advancesRejected = 0;
    let payments = 0;
    let expenses = 0;
    let settlements = 0;
    let draftClaims = 0;
    let submittedClaims = 0;
    let approvedClaims = 0;
    let rejectedClaims = 0;

    for (const e of rawEntries) {
      if (
        e.entry_type === "advance_disbursement" ||
        e.entry_type === "advance_requested" ||
        e.entry_type === "advance_approved" ||
        e.entry_type === "advance_refund" ||
        e.entry_type === "advance_rejected"
      ) {
        advances++;
        if (e.entry_type === "advance_disbursement") {
          advancesDisbursed++;
        } else if (e.entry_type === "advance_requested" || e.entry_type === "advance_approved") {
          advancesPending++;
        } else if (e.entry_type === "advance_refund") {
          advancesRefund++;
        } else if (e.entry_type === "advance_rejected") {
          advancesRejected++;
        }
      } else if (e.entry_type === "payment_entry") {
        payments++;
      } else if (
        e.entry_type === "expense_approved" ||
        e.entry_type === "expense_submitted" ||
        e.entry_type === "expense_rejected" ||
        e.entry_type === "expense_draft"
      ) {
        expenses++;
        if (e.entry_type === "expense_draft" || e.claim_status === "draft") {
          draftClaims++;
        } else if (e.entry_type === "expense_submitted" || e.claim_status === "submitted") {
          submittedClaims++;
        } else if (e.entry_type === "expense_approved" || e.claim_status === "approved") {
          approvedClaims++;
        } else if (e.entry_type === "expense_rejected" || e.claim_status === "rejected") {
          rejectedClaims++;
        }
      } else if (e.entry_type === "settlement_voucher") {
        settlements++;
      }
    }

    return {
      all: rawEntries.length,
      advances,
      advancesDisbursed,
      advancesPending,
      advancesRefund,
      advancesRejected,
      payments,
      expenses,
      settlements,
      draftClaims,
      submittedClaims,
      approvedClaims,
      rejectedClaims,
    };
  }, [rawEntries]);

  // Filtered entries by type, sub-filter and search query, sorted latest-to-oldest
  const filteredEntries = useMemo(() => {
    let list = rawEntries;

    if (typeFilter === "advance") {
      list = list.filter(
        (e) =>
          e.entry_type === "advance_disbursement" ||
          e.entry_type === "advance_requested" ||
          e.entry_type === "advance_approved" ||
          e.entry_type === "advance_refund" ||
          e.entry_type === "advance_rejected"
      );
      if (advanceSubFilter === "disbursed") {
        list = list.filter((e) => e.entry_type === "advance_disbursement");
      } else if (advanceSubFilter === "pending") {
        list = list.filter((e) => e.entry_type === "advance_requested" || e.entry_type === "advance_approved");
      } else if (advanceSubFilter === "refund") {
        list = list.filter((e) => e.entry_type === "advance_refund");
      } else if (advanceSubFilter === "rejected") {
        list = list.filter((e) => e.entry_type === "advance_rejected");
      }
    } else if (typeFilter === "payment") {
      list = list.filter((e) => e.entry_type === "payment_entry");
    } else if (typeFilter === "expense") {
      list = list.filter(
        (e) =>
          e.entry_type === "expense_approved" ||
          e.entry_type === "expense_submitted" ||
          e.entry_type === "expense_rejected" ||
          e.entry_type === "expense_draft"
      );
      if (claimSubFilter === "draft") {
        list = list.filter(
          (e) => e.entry_type === "expense_draft" || e.claim_status === "draft"
        );
      } else if (claimSubFilter === "submitted") {
        list = list.filter(
          (e) => e.entry_type === "expense_submitted" || e.claim_status === "submitted"
        );
      } else if (claimSubFilter === "approved") {
        list = list.filter(
          (e) => e.entry_type === "expense_approved" || e.claim_status === "approved"
        );
      } else if (claimSubFilter === "rejected") {
        list = list.filter(
          (e) => e.entry_type === "expense_rejected" || e.claim_status === "rejected"
        );
      }
    } else if (typeFilter === "settlement") {
      list = list.filter((e) => e.entry_type === "settlement_voucher");
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter((e) => {
        const ref = (e.reference || "").toLowerCase();
        const title = (e.title || "").toLowerCase();
        const details = (e.details || "").toLowerCase();
        const method = (e.payment_method || "").toLowerCase();
        const txRef = (e.transaction_reference || "").toLowerCase();
        const category = (e.category || "").toLowerCase();
        const vendor = (e.vendor_name || "").toLowerCase();
        const remarks = (e.rejection_reason || e.remarks || "").toLowerCase();
        return (
          ref.includes(q) ||
          title.includes(q) ||
          details.includes(q) ||
          method.includes(q) ||
          txRef.includes(q) ||
          category.includes(q) ||
          vendor.includes(q) ||
          remarks.includes(q)
        );
      });
    }

    // Stable chronological sort matching the passbook service
    const typePriority: Record<string, number> = {
      advance_disbursement: 1,
      advance_approved: 2,
      advance_requested: 3,
      expense_draft: 4,
      expense_submitted: 5,
      expense_approved: 6,
      settlement_voucher: 7,
      payment_entry: 8,
      advance_refund: 9,
      advance_rejected: 10,
      expense_rejected: 11,
    };

    return [...list].sort((a, b) => {
      const tA = new Date(a.date).getTime() || 0;
      const tB = new Date(b.date).getTime() || 0;
      const diff = tB - tA; // most recent first for timeline / UI view
      if (diff !== 0) return diff;
      return (typePriority[b.entry_type] || 50) - (typePriority[a.entry_type] || 50);
    });
  }, [rawEntries, typeFilter, advanceSubFilter, claimSubFilter, searchQuery]);

  // Group filtered entries by date for section headers
  const totalPages = Math.max(1, Math.ceil(filteredEntries.length / LEDGER_PAGE_SIZE));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const paginatedEntries = useMemo(() => {
    const start = (safeCurrentPage - 1) * LEDGER_PAGE_SIZE;
    return filteredEntries.slice(start, start + LEDGER_PAGE_SIZE);
  }, [filteredEntries, safeCurrentPage]);

  useEffect(() => {
    setCurrentPage(1);
  }, [typeFilter, claimSubFilter, advanceSubFilter, searchQuery, appliedFromDate, appliedToDate, hasFiltered]);

  const groupedByDate = useMemo(() => {
    const groups: { dateKey: string; dateLabel: string; entries: typeof filteredEntries }[] = [];
    const map = new Map<string, typeof filteredEntries>();

    for (const entry of paginatedEntries) {
      const dateKey = entry.date ? entry.date.slice(0, 10) : "unknown";
      if (!map.has(dateKey)) {
        map.set(dateKey, []);
      }
      map.get(dateKey)!.push(entry);
    }

    for (const [dateKey, entries] of map) {
      groups.push({
        dateKey,
        dateLabel: dateKey !== "unknown" ? formatPlanDate(dateKey) : "Unknown Date",
        entries,
      });
    }

    return groups;
  }, [paginatedEntries]);

  const currentUserName = currentUser?.name || allTimePassbookData?.sales_user?.name || passbookData?.sales_user?.name || "Executive";
  const currentUserEmail = currentUser?.email || allTimePassbookData?.sales_user?.email || passbookData?.sales_user?.email || "";
  const currentDepartment = currentUser?.department || allTimePassbookData?.sales_user?.department || passbookData?.sales_user?.department || "Operations";

  // Use allTimePassbookData summary for the top dossier KPI summary cards so they always show all-time data
  const summary = (allTimePassbookData as any)?.summary || (passbookData as any)?.summary;
  const netPosition = Number(summary?.net_balance ?? allTimePassbookData?.current_net_position ?? 0);
  const isCompanyPayable = netPosition > 0;
  const isUserOwes = netPosition < 0;

  const activeAdvanceBalance = Number(summary?.active_advance_balance ?? allTimePassbookData?.current_advance_balance ?? 0);
  const totalAdvancesReceived = Number(summary?.total_advances_received ?? summary?.total_advances_approved ?? 0);
  const totalAdvancesRefunded = Number(summary?.total_advances_refunded ?? 0);
  const netAdvancesDisbursed = Number(
    summary?.net_advances_disbursed ?? Math.max(0, totalAdvancesReceived - totalAdvancesRefunded)
  );
  const totalAdvancesAdjusted = Number(
    summary?.total_advances_adjusted ?? Math.max(0, netAdvancesDisbursed - activeAdvanceBalance)
  );

  const totalTreasuryPayouts = Number(
    summary?.total_treasury_payouts ??
    ((summary?.total_payment_entries_amount || 0) + (summary?.total_direct_payouts_amount || 0) ||
      (allTimePassbookData?.current_payment_entry ?? allTimePassbookData?.total_payment_entries ?? 0))
  );
  const totalDirectPaymentEntries = Number(
    summary?.total_payment_entries_amount ??
    (allTimePassbookData?.current_payment_entry ?? allTimePassbookData?.total_payment_entries ?? 0)
  );
  const totalDirectPayouts = Number(summary?.total_direct_payouts_amount ?? 0);

  const totalClaimsSubmittedAmount = Number(summary?.total_claims_submitted_amount ?? 0);
  const totalClaimsSubmittedCount = Number(
    summary?.total_claims_submitted_count ?? 0
  );

  const totalClaimsApprovedAmount = Number(
    summary?.total_claims_approved_amount ?? allTimePassbookData?.approved_claim_amount ?? 0
  );
  const totalClaimsApprovedCount = Number(
    summary?.total_claims_approved_count ?? allTimePassbookData?.approved_claim_count ?? 0
  );

  const totalClaimsDisallowedAmount = Number(summary?.total_claims_disallowed_amount ?? 0);
  const totalClaimsApprovedClaimedAmount = Number(
    (summary as any)?.total_claims_approved_claimed_amount ??
    (summary as any)?.total_claims_decided_claimed_amount ??
    0
  );
  const sanctionRate = Number(
    summary?.sanction_rate ??
    (totalClaimsApprovedClaimedAmount > 0
      ? Math.round((totalClaimsApprovedAmount / totalClaimsApprovedClaimedAmount) * 100)
      : 100)
  );

  const unapprovedClaimsAmount = Number(
    (summary as any)?.unapproved_claims_amount ?? allTimePassbookData?.submitted_claim_amount ?? 0
  );
  const unapprovedClaimsCount = Number(
    (summary as any)?.unapproved_claims_count ?? allTimePassbookData?.submitted_claim_count ?? 0
  );

  const draftClaimsAmount = Number(
    (summary as any)?.draft_claims_amount ?? allTimePassbookData?.draft_claim_amount ?? 0
  );
  const draftClaimsCount = Number(
    (summary as any)?.draft_claims_count ?? allTimePassbookData?.draft_claim_count ?? 0
  );

  const submittedClaimAmount = unapprovedClaimsAmount;
  const submittedClaimCount = unapprovedClaimsCount;

  const statementTotals = useMemo(() => {
    let totalClaimed = 0;
    let totalAuthorized = 0;
    let totalSanctioned = 0;
    for (const e of filteredEntries) {
      const rawAmt = Number(e.amount || 0);
      const isAdv = e.entry_type?.startsWith("advance");
      const isExp = e.entry_type?.startsWith("expense");
      if (isAdv) {
        totalClaimed +=
          e.requested_amount != null
            ? Number(e.requested_amount)
            : e.entry_type === "advance_requested" || e.entry_type === "advance_rejected"
              ? rawAmt
              : 0;
        totalSanctioned +=
          e.entry_type === "advance_disbursement" || e.entry_type === "advance_approved"
            ? e.approved_amount != null
              ? Number(e.approved_amount)
              : rawAmt
            : 0;
      } else if (isExp) {
        totalClaimed += e.claimed_amount != null ? Number(e.claimed_amount) : rawAmt;
        totalAuthorized +=
          (e as any).authorized_amount != null
            ? Number((e as any).authorized_amount)
            : e.claim_status === "authorized" || e.claim_status === "approved" || e.entry_type === "expense_authorized" || e.entry_type === "expense_approved"
              ? rawAmt
              : 0;
        totalSanctioned +=
          e.entry_type === "expense_approved"
            ? e.approved_amount != null
              ? Number(e.approved_amount)
              : rawAmt
            : 0;
      } else {
        totalSanctioned += rawAmt;
      }
    }
    const latestAdvBal =
      filteredEntries.length > 0 ? Number(filteredEntries[0].running_advance_balance || 0) : 0;
    const latestClaimsRec =
      filteredEntries.length > 0 ? Number(filteredEntries[0].running_claim_receivable || 0) : 0;
    const latestNetPos =
      filteredEntries.length > 0 ? Number(filteredEntries[0].running_net_position || 0) : 0;
    return {
      totalClaimed,
      totalAuthorized,
      totalSanctioned,
      latestAdvBal,
      latestClaimsRec,
      latestNetPos,
    };
  }, [filteredEntries]);

  function handlePrint() {
    if (typeof window !== "undefined") {
      window.print();
    }
  }

  function buildLedgerExportData() {
    let globalIdx = 0;
    const typePriority: Record<string, number> = {
      expense_draft: 1,
      expense_submitted: 2,
      expense_approved: 3,
      payment_entry: 4,
      settlement_voucher: 5,
      advance_requested: 6,
      advance_approved: 7,
      advance_disbursement: 8,
      advance_refund: 9,
      advance_rejected: 10,
      expense_rejected: 11,
    };

    // Standard chronological ascending order for ledger statements (oldest first)
    const sortedEntries = [...filteredEntries].sort((a: any, b: any) => {
      const tA = new Date(a.date).getTime() || 0;
      const tB = new Date(b.date).getTime() || 0;
      const diff = tA - tB;
      if (diff !== 0) return diff;
      return (typePriority[a.entry_type] || 50) - (typePriority[b.entry_type] || 50);
    });

    const rows = sortedEntries.map((e) => {
      globalIdx++;
      let typeLabel = "Transaction";
      let statusLabel = "POSTED";

      if (e.entry_type === "advance_requested") {
        typeLabel = "Advance Requested";
        statusLabel = "PENDING";
      } else if (e.entry_type === "advance_approved") {
        typeLabel = "Advance Approved";
        statusLabel = "APPROVED";
      } else if (e.entry_type === "advance_disbursement") {
        typeLabel = "Advance Disbursed";
        statusLabel = "DISBURSED";
      } else if (e.entry_type === "advance_refund") {
        typeLabel = "Advance Refund";
        statusLabel = "REFUNDED";
      } else if (e.entry_type === "advance_rejected") {
        typeLabel = "Advance Rejected";
        statusLabel = "REJECTED";
      } else if (e.entry_type === "expense_draft") {
        typeLabel = `Draft Claim (${e.category || "General"})`;
        statusLabel = "DRAFT";
      } else if (e.entry_type === "expense_submitted") {
        typeLabel = `Submitted Claim (${e.category || "General"})`;
        statusLabel = "PENDING";
      } else if (e.entry_type === "expense_approved") {
        typeLabel = `Approved Claim (${e.category || "General"})`;
        statusLabel = "APPROVED";
      } else if (e.entry_type === "expense_rejected") {
        typeLabel = `Rejected Claim (${e.category || "General"})`;
        statusLabel = "REJECTED";
      } else if (e.entry_type === "payment_entry") {
        typeLabel = "Treasury Payment";
        statusLabel = "PAID";
      } else if (e.entry_type === "settlement_voucher") {
        typeLabel = "Settlement Voucher";
        statusLabel = "SETTLED";
      }

      const particulars = [
        e.title,
        e.details && e.details !== e.title ? e.details : "",
        e.rejection_reason ? `Reason: ${e.rejection_reason}` : "",
        e.vendor_name ? `Vendor: ${e.vendor_name}` : "",
      ]
        .filter(Boolean)
        .join(" • ");

      const paymentInfo = [
        e.payment_method ? String(e.payment_method).toUpperCase() : "",
        e.transaction_reference ? `UTR: ${e.transaction_reference}` : "",
      ]
        .filter(Boolean)
        .join(" / ");

      // Extract Approved By
      const isExp =
        e.entry_type?.startsWith("expense") ||
        e.claim_status != null;
      const isAdv =
        e.entry_type?.startsWith("advance") ||
        e.advance_status != null;

      const isApproved =
        e.entry_type === "expense_approved" ||
        e.claim_status === "approved" ||
        e.entry_type === "advance_approved" ||
        e.entry_type === "advance_disbursement" ||
        e.advance_status === "approved" ||
        e.advance_status === "disbursed" ||
        (!isExp && !isAdv && (e.entry_type === "payment_entry" || e.entry_type === "settlement_voucher"));

      let approvedByName = "";
      if (isApproved) {
        const approver =
          e.approved_by ||
          e.settled_by ||
          e.disbursed_by ||
          e.refunded_by ||
          (e.actor_name && !["Self", "Executive", "—", "-"].includes(e.actor_name) ? e.actor_name : null);

        if (approver) {
          if (typeof approver === "object" && (approver as any).name) {
            approvedByName = (approver as any).name;
          } else if (typeof approver === "string") {
            if (/^[0-9a-fA-F]{24}$/.test(approver)) {
              approvedByName = e.actor_name && !["Self", "Executive", "—", "-"].includes(e.actor_name) ? e.actor_name : "";
            } else {
              approvedByName = approver;
            }
          }
        }
        if (!approvedByName && (e.entry_type === "expense_approved" || e.entry_type === "advance_approved")) {
          approvedByName = e.actor_name || "Manager";
        }
      }

      // Extract Authorized By & Authorized Amount
      let authorizedByName = "";
      const authorizer = (e as any).authorized_by;
      if (authorizer) {
        if (typeof authorizer === "object" && (authorizer as any).name) {
          authorizedByName = (authorizer as any).name;
        } else if (typeof authorizer === "string") {
          authorizedByName = /^[0-9a-fA-F]{24}$/.test(authorizer) ? "" : authorizer;
        }
      }
      if (!authorizedByName && (e.entry_type === "expense_authorized" || e.claim_status === "authorized")) {
        authorizedByName = "Manager";
      }

      const netPos = Number(e.running_net_position || 0);
      let netPosStr = "0.00";
      if (netPos < 0) {
        netPosStr = `${Math.abs(netPos).toFixed(2)} (Due Co)`;
      } else if (netPos > 0) {
        netPosStr = `${netPos.toFixed(2)} (Due Empl)`;
      }

      const rawAmt = Number(e.amount || 0);
      const isAdvance = e.entry_type?.startsWith("advance");
      const isExpense = e.entry_type?.startsWith("expense");

      let claimedVal: number | null = null;
      let authorizedVal: number | null = null;
      let sanctionedVal: number = rawAmt;

      if (isAdvance) {
        claimedVal = e.requested_amount != null ? Number(e.requested_amount) : Number(rawAmt);
        sanctionedVal = e.approved_amount != null ? Number(e.approved_amount) : Number(rawAmt);
      } else if (isExpense) {
        claimedVal = e.claimed_amount != null ? Number(e.claimed_amount) : Number(rawAmt);
        authorizedVal =
          (e as any).authorized_amount != null
            ? Number((e as any).authorized_amount)
            : e.claim_status === "authorized" || e.claim_status === "approved" || e.entry_type === "expense_authorized" || e.entry_type === "expense_approved"
              ? Number(rawAmt)
              : null;
        sanctionedVal = e.approved_amount != null ? Number(e.approved_amount) : Number(rawAmt);
      }

      return {
        rowNum: globalIdx,
        rawDate: e.date,
        date: hasTimeComponent(e.date)
          ? `${formatPlanDate(e.date)}\n${formatTimeWithSeconds(e.date)}`
          : formatPlanDate(e.date),
        ref: e.reference || "—",
        type: typeLabel,
        particulars: particulars || "—",
        authorizedBy: authorizedByName,
        approvedBy: approvedByName,
        paymentInfo: paymentInfo || "—",
        status: statusLabel,
        claimedAmt: claimedVal,
        authorizedAmt: authorizedVal,
        sanctionedAmt: sanctionedVal,
        advBal: Number(e.running_advance_balance || 0),
        claimsRec: Number(e.running_claim_receivable || 0),
        runningNet: netPos,
        runningNetStr: netPosStr,
      };
    });

    const totalSanctioned = rows.reduce((s, r) => s + (r.sanctionedAmt || 0), 0);
    const totalClaimed = rows.reduce((s, r) => s + (r.claimedAmt || 0), 0);
    const totalAuthorized = rows.reduce((s, r) => s + (r.authorizedAmt || 0), 0);
    const lastRow = rows.length > 0 ? rows[rows.length - 1] : null;
    const latestAdvBal = lastRow ? Number(lastRow.advBal || 0) : 0;
    const latestClaimsRec = lastRow ? Number(lastRow.claimsRec || 0) : 0;
    const latestNetPos = lastRow ? Number(lastRow.runningNet || 0) : 0;
    let finalNetStr = "0.00";
    if (latestNetPos < 0) {
      finalNetStr = `${Math.abs(latestNetPos).toFixed(2)} (Due Co)`;
    } else if (latestNetPos > 0) {
      finalNetStr = `${latestNetPos.toFixed(2)} (Due Empl)`;
    }

    return {
      rows,
      totals: {
        totalSanctioned,
        totalClaimed,
        totalAuthorized,
        latestAdvBal,
        latestClaimsRec,
        latestNetPos,
        finalNetStr,
      },
    };
  }

  async function handleDownloadPdf() {
    if (downloadingPdf) return;
    setDownloadingPdf(true);
    try {
      const activeFilterPanel: Array<{ label: string; value: string }> = [
        { label: "Executive", value: currentUserName },
        { label: "Department", value: currentDepartment },
        {
          label: "Period",
          value:
            appliedFromDate && appliedToDate
              ? `${formatPlanDate(appliedFromDate)} to ${formatPlanDate(appliedToDate)}`
              : appliedFromDate
                ? `From ${formatPlanDate(appliedFromDate)}`
                : appliedToDate
                  ? `Up to ${formatPlanDate(appliedToDate)}`
                  : "All Filtered Records",
        },
        {
          label: "Type Filter",
          value:
            typeFilter === "all"
              ? "All Transactions"
              : typeFilter === "advance"
                ? `Tour Advances (${advanceSubFilter.toUpperCase()})`
                : typeFilter === "payment"
                  ? "Direct Treasury Payments"
                  : typeFilter === "expense"
                    ? `Claims (${claimSubFilter.toUpperCase()})`
                    : "Settlement Vouchers",
        },
        { label: "Records", value: `${filteredEntries.length} entries` },
      ];

      const advanceSubtext = [
        `Given: ${formatCurrencyForPdf(totalAdvancesReceived)}`,
        totalAdvancesRefunded > 0 ? `• Refunded: ${formatCurrencyForPdf(totalAdvancesRefunded)}` : "",
        activeAdvanceBalance > 0
          ? `• In Hand: ${formatCurrencyForPdf(activeAdvanceBalance)}`
          : totalAdvancesAdjusted > 0
            ? `• Adjusted: ${formatCurrencyForPdf(totalAdvancesAdjusted)}`
            : "",
      ]
        .filter(Boolean)
        .join(" ");

      const paymentsSubtext =
        totalDirectPaymentEntries > 0 && totalDirectPayouts > 0
          ? `Direct: ${formatCurrencyForPdf(totalDirectPaymentEntries)} • Reimb: ${formatCurrencyForPdf(totalDirectPayouts)}`
          : totalDirectPaymentEntries > 0
            ? `Direct: ${formatCurrencyForPdf(totalDirectPaymentEntries)}`
            : totalDirectPayouts > 0
              ? `Reimb: ${formatCurrencyForPdf(totalDirectPayouts)}`
              : "Direct payments & payouts";

      const approvedSubtext = [
        `${totalClaimsApprovedCount} Claims`,
        totalClaimsDisallowedAmount > 0
          ? `• Cut: -${formatCurrencyForPdf(totalClaimsDisallowedAmount)}`
          : "",
      ]
        .filter(Boolean)
        .join(" ");

      const activeMetadata: Array<{ label: string; value: string; subtext?: string }> = [
        {
          label: "Net Running Position",
          value: formatCurrencyForPdf(Math.abs(netPosition)),
          subtext: summary?.position || (netPosition > 0 ? "Company Payable" : netPosition < 0 ? "Executive Payable" : "Balanced"),
        },
        {
          label: "Tour Advances Disbursed",
          value: formatCurrencyForPdf(netAdvancesDisbursed),
          subtext: advanceSubtext,
        },
        {
          label: "Paid by Company",
          value: formatCurrencyForPdf(totalTreasuryPayouts),
          subtext: paymentsSubtext,
        },
        {
          label: "Claimed Amount",
          value: formatCurrencyForPdf(totalClaimsSubmittedAmount),
          subtext: `${totalClaimsSubmittedCount} Total Claims Submitted`,
        },
        {
          label: "Approved / Sanctioned",
          value: formatCurrencyForPdf(totalClaimsApprovedAmount),
          subtext: approvedSubtext,
        },
        {
          label: "Claims Variance / Cut",
          value: totalClaimsDisallowedAmount > 0 ? `-${formatCurrencyForPdf(totalClaimsDisallowedAmount)}` : "Rs. 0.00",
          subtext: `${sanctionRate}% Sanction Rate on Decided Claims`,
        },
        {
          label: "Unapproved Claims",
          value: formatCurrencyForPdf(unapprovedClaimsAmount),
          subtext: `Pending Sanction: ${unapprovedClaimsCount} claim(s)`,
        },
        {
          label: "Draft Claims",
          value: formatCurrencyForPdf(draftClaimsAmount),
          subtext: `Drafts: ${draftClaimsCount} claim(s)`,
        },
      ];

      const columns: PdfReportColumn[] = [
        { key: "rowNum", label: "#", width: 0.35, align: "center" },
        { key: "date", label: "Date & Time", width: 1.15, align: "center" },
        { key: "ref", label: "Reference", width: 1.1, align: "left" },
        { key: "type", label: "Type / Category", width: 1.3, align: "left" },
        { key: "particulars", label: "Particulars & Description", width: 2.0, align: "left" },
        { key: "authorizedBy", label: "Authorized By", width: 1.0, align: "left" },
        { key: "approvedBy", label: "Approved By", width: 1.0, align: "left" },
        { key: "paymentInfo", label: "Payment / UTR", width: 1.0, align: "left" },
        { key: "status", label: "Status", width: 0.75, align: "center" },
        { key: "claimedAmt", label: "Claimed (INR)", width: 1.0, align: "right" },
        { key: "authorizedAmt", label: "Authorized (INR)", width: 1.05, align: "right" },
        { key: "amount", label: "Sanctioned (INR)", width: 1.1, align: "right" },
        { key: "advBal", label: "Adv Bal (INR)", width: 1.0, align: "right" },
        { key: "claimsRec", label: "Claims Rec (INR)", width: 1.05, align: "right" },
        { key: "runningNet", label: "Net Position (INR)", width: 1.35, align: "right" },
      ];

      const { rows: prepRows, totals } = buildLedgerExportData();

      const rows: PdfReportRow[] = prepRows.map((r) => ({
        rowNum: r.rowNum,
        date: r.date,
        ref: r.ref,
        type: r.type,
        particulars: r.particulars,
        authorizedBy: r.authorizedBy || "",
        approvedBy: r.approvedBy || "",
        paymentInfo: r.paymentInfo,
        status: r.status,
        claimedAmt: r.claimedAmt != null ? formatAmountForPdf(r.claimedAmt) : "—",
        authorizedAmt: r.authorizedAmt != null ? formatAmountForPdf(r.authorizedAmt) : "—",
        amount: formatAmountForPdf(r.sanctionedAmt),
        advBal: formatAmountForPdf(r.advBal),
        claimsRec: formatAmountForPdf(r.claimsRec),
        runningNet: r.runningNetStr,
      }));

      // Closing totals row
      rows.push({
        _rowType: "SUBTOTAL",
        rowNum: "",
        date: "",
        ref: "",
        type: "CLOSING TOTALS",
        particulars: `Total entries: ${filteredEntries.length}`,
        authorizedBy: "",
        approvedBy: "",
        paymentInfo: "",
        status: "",
        claimedAmt: formatAmountForPdf(totals.totalClaimed),
        authorizedAmt: formatAmountForPdf(totals.totalAuthorized),
        amount: formatAmountForPdf(totals.totalSanctioned),
        advBal: formatAmountForPdf(totals.latestAdvBal),
        claimsRec: formatAmountForPdf(totals.latestClaimsRec),
        runningNet: totals.finalNetStr,
      });

      const safeName = (currentUserName || "Executive").toLowerCase().replace(/[^a-z0-9]+/g, "_");
      const dateStr = new Date().toISOString().slice(0, 10);

      await downloadPdfReport({
        letterhead,
        filename: `passbook_statement_${safeName}_${dateStr}.pdf`,
        title: "Executive Financial Passbook & Statement of Account",
        subtitle: `Statement of Account & Claims Ledger for ${currentUserName} (${currentDepartment})`,
        downloadedBy: `${currentUserName} (${currentUserEmail || currentDepartment})`,
        timestamp: new Date().toLocaleString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          hour12: true,
        }),
        filterPanel: activeFilterPanel,
        metadata: activeMetadata,
        columns,
        rows,
      });

      toast.success("Passbook statement downloaded with company letterhead");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to generate PDF";
      toast.error(msg);
    } finally {
      setDownloadingPdf(false);
    }
  }

  function handleDownloadExcel() {
    try {
      setDownloadingExcel(true);
      const safeName = (currentUserName || "Executive").toLowerCase().replace(/[^a-z0-9]+/g, "_");
      const dateStr = new Date().toISOString().slice(0, 10);
      const { rows: prepRows, totals } = buildLedgerExportData();

      const columns = [
        { key: "rowNum", label: "#" },
        { key: "date", label: "Date" },
        { key: "ref", label: "Reference #" },
        { key: "type", label: "Type / Category" },
        { key: "particulars", label: "Particulars & Description" },
        { key: "authorizedBy", label: "Authorized By" },
        { key: "approvedBy", label: "Approved By" },
        { key: "paymentInfo", label: "Payment Mode / UTR" },
        { key: "status", label: "Status" },
        { key: "claimedAmt", label: "Claimed / Requested (₹)" },
        { key: "authorizedAmt", label: "Authorized (₹)" },
        { key: "sanctionedAmt", label: "Sanctioned / Approved (₹)" },
        { key: "advBal", label: "Advance Balance (₹)" },
        { key: "claimsRec", label: "Claims Receivable (₹)" },
        { key: "runningNet", label: "Running Net Position (₹)" },
      ];

      const excelRows: any[] = prepRows.map((r: any) => ({
        rowNum: r.rowNum,
        date: hasTimeComponent(r.rawDate || r.date)
          ? `${formatPlanDate(r.rawDate || r.date)} ${formatTimeWithSeconds(r.rawDate || r.date)}`
          : formatPlanDate(r.rawDate || r.date),
        ref: r.ref,
        type: r.type,
        particulars: r.particulars,
        authorizedBy: r.authorizedBy || "",
        approvedBy: r.approvedBy || "",
        paymentInfo: r.paymentInfo,
        status: r.status,
        claimedAmt: r.claimedAmt != null ? r.claimedAmt : "—",
        authorizedAmt: r.authorizedAmt != null ? r.authorizedAmt : "—",
        sanctionedAmt: r.sanctionedAmt,
        advBal: r.advBal,
        claimsRec: r.claimsRec,
        runningNet: r.runningNet,
      }));

      excelRows.push({
        rowNum: "",
        date: "",
        ref: "",
        type: "CLOSING TOTALS",
        particulars: `Total entries: ${filteredEntries.length}`,
        authorizedBy: "",
        approvedBy: "",
        paymentInfo: "",
        status: "",
        claimedAmt: totals.totalClaimed,
        authorizedAmt: totals.totalAuthorized,
        sanctionedAmt: totals.totalSanctioned,
        advBal: totals.latestAdvBal,
        claimsRec: totals.latestClaimsRec,
        runningNet: totals.latestNetPos,
      });

      downloadExcelReport({
        filename: `passbook_ledger_${safeName}_${dateStr}.xlsx`,
        sheetName: "Passbook Ledger",
        title: `Financial Passbook & Statement of Account — ${currentUserName}`,
        columns,
        rows: excelRows,
      });

      toast.success("Passbook statement exported to Excel (.xlsx)");
    } catch (err: any) {
      console.error("Export Excel error:", err);
      toast.error(err?.message || "Failed to export Excel report");
    } finally {
      setDownloadingExcel(false);
    }
  }

  function handleDownloadCsv() {
    try {
      setDownloadingCsv(true);
      const safeName = (currentUserName || "Executive").toLowerCase().replace(/[^a-z0-9]+/g, "_");
      const dateStr = new Date().toISOString().slice(0, 10);
      const { rows: prepRows, totals } = buildLedgerExportData();

      const headers = [
        "Row #",
        "Date",
        "Reference #",
        "Type / Category",
        "Particulars & Description",
        "Authorized By",
        "Approved By",
        "Payment Mode / UTR",
        "Status",
        "Claimed / Requested (₹)",
        "Authorized (₹)",
        "Sanctioned / Approved (₹)",
        "Advance Balance (₹)",
        "Claims Receivable (₹)",
        "Running Net Position (₹)",
      ];

      const csvRows: (string | number)[][] = [headers];

      for (const r of prepRows as any[]) {
        const dateDisplay = hasTimeComponent(r.rawDate || r.date)
          ? `${formatPlanDate(r.rawDate || r.date)} ${formatTimeWithSeconds(r.rawDate || r.date)}`
          : formatPlanDate(r.rawDate || r.date);
        csvRows.push([
          r.rowNum,
          `"${dateDisplay.replace(/"/g, '""')}"`,
          `"${r.ref.replace(/"/g, '""')}"`,
          `"${r.type.replace(/"/g, '""')}"`,
          `"${r.particulars.replace(/"/g, '""')}"`,
          r.authorizedBy ? `"${r.authorizedBy.replace(/"/g, '""')}"` : "",
          r.approvedBy ? `"${r.approvedBy.replace(/"/g, '""')}"` : "",
          `"${r.paymentInfo.replace(/"/g, '""')}"`,
          r.status,
          r.claimedAmt != null ? r.claimedAmt : "—",
          r.authorizedAmt != null ? r.authorizedAmt : "—",
          r.sanctionedAmt,
          r.advBal,
          r.claimsRec,
          r.runningNet,
        ]);
      }

      csvRows.push([
        "",
        "",
        "",
        `"CLOSING TOTALS (${filteredEntries.length} entries)"`,
        "",
        "",
        "",
        "",
        "",
        totals.totalClaimed,
        totals.totalAuthorized,
        totals.totalSanctioned,
        totals.latestAdvBal,
        totals.latestClaimsRec,
        totals.latestNetPos,
      ]);

      const csvContent = "\uFEFF" + csvRows.map((row) => row.join(",")).join("\r\n");
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `passbook_ledger_${safeName}_${dateStr}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      toast.success("Passbook statement exported to CSV");
    } catch (err: any) {
      console.error("Export CSV error:", err);
      toast.error(err?.message || "Failed to export CSV report");
    } finally {
      setDownloadingCsv(false);
    }
  }

  return (
    <div className="space-y-4 font-sans w-full max-w-full pb-8">
      {/* Top Header Card */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 bg-card p-3 sm:p-4 rounded-2xl border border-border shadow-2xs">
        <div className="flex items-center gap-3">
          <div className="rounded-2xl bg-purple-500/10 p-3 text-purple-600 dark:text-purple-400 shrink-0">
            <BookOpen className="h-6 w-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-lg sm:text-xl font-bold text-foreground">
                My Passbook & Ledger
              </h1>
              <span className="rounded-lg bg-surface-muted px-2 py-0.5 text-xs font-semibold text-muted">
                {currentUserName}
              </span>
              <span className="rounded-lg bg-purple-500/10 px-2 py-0.5 text-[10px] font-bold text-purple-600 dark:text-purple-400 uppercase">
                {currentDepartment}
              </span>
            </div>
            <p className="text-[11px] sm:text-xs text-muted mt-0.5">
              Live personal financial dossier, field claim reimbursements, tour advances & running ledger
            </p>
          </div>
        </div>

        {/* Action Toolbar */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => refetch()}
            disabled={isLoading || isFetching}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground hover:bg-surface-muted active:scale-95 transition shrink-0 cursor-pointer"
            title="Refresh Ledger"
          >
            <RefreshCw className={`h-4 w-4 text-muted ${isFetching ? "animate-spin" : ""}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>

          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground hover:bg-surface-muted active:scale-95 transition shrink-0 cursor-pointer"
            title="Print Passbook"
          >
            <Printer className="h-4 w-4 text-muted" />
            <span className="hidden sm:inline">Print</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={downloadingPdf || isLoading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground hover:bg-surface-muted active:scale-95 transition shrink-0 cursor-pointer disabled:opacity-50"
            title="Download Statement of Account on Company Letterhead"
          >
            <Download className={`h-4 w-4 text-primary ${downloadingPdf ? "animate-bounce" : ""}`} />
            <span>{downloadingPdf ? "Generating PDF…" : "Download PDF"}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadExcel}
            disabled={downloadingExcel || isLoading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/20 active:scale-95 transition shrink-0 cursor-pointer disabled:opacity-50"
            title="Export Ledger Statement to Excel (.xlsx)"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <span>{downloadingExcel ? "Generating Excel…" : "Export Excel"}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadCsv}
            disabled={downloadingCsv || isLoading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground hover:bg-surface-muted active:scale-95 transition shrink-0 cursor-pointer disabled:opacity-50"
            title="Export Ledger Statement to CSV"
          >
            <FileText className="h-4 w-4 text-muted" />
            <span>{downloadingCsv ? "Generating CSV…" : "Export CSV"}</span>
          </button>

          <button
            type="button"
            onClick={() => setExportClaimsModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-teal-600/30 bg-teal-500/10 px-3 py-2 text-xs font-semibold text-teal-700 dark:text-teal-300 hover:bg-teal-500/20 active:scale-95 transition shrink-0 cursor-pointer"
            title="Export My Expense Claims (Excel, CSV, PDF Report)"
          >
            <FileSpreadsheet className="h-4 w-4 text-teal-600 dark:text-teal-400" />
            <span>Export Claims</span>
          </button>

          <button
            type="button"
            onClick={() => setAddClaimOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover active:scale-95 transition shadow-2xs shrink-0 cursor-pointer"
            title="Add Direct Expense Claim"
          >
            <Plus className="h-4 w-4" />
            <span>Add Expense Claim</span>
          </button>

          <button
            type="button"
            onClick={() => setRequestAdvanceOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-purple-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-purple-700 active:scale-95 transition shadow-2xs shrink-0 cursor-pointer"
            title="Request Tour Advance Funds"
          >
            <Plus className="h-4 w-4" />
            <span>Request Advance</span>
          </button>
        </div>
      </div>

      {/* Financial Dossier KPI Cards (Always Showing All-Time Data) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-4 xl:grid-cols-8 gap-3">
        {/* 1. Net Running Position */}
        <div
          onClick={() => {
            setTypeFilter("all");
            setClaimSubFilter("all");
            setAdvanceSubFilter("all");
          }}
          className={`rounded-2xl border p-3 flex flex-col justify-between cursor-pointer transition hover:shadow-xs ${netPosition > 0
              ? "border-emerald-500/20 bg-emerald-500/5 hover:border-emerald-500/40"
              : netPosition < 0
                ? "border-rose-500/20 bg-rose-500/5 hover:border-rose-500/40"
                : "border-border bg-card"
            } ${typeFilter === "all" ? "ring-2 ring-primary/40" : ""}`}
          title="Show All Transactions / Running Net Balance"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-muted">
              Net Running Position
            </span>
            <div className="rounded-lg bg-surface-muted p-1 text-muted">
              <Scale className="h-3.5 w-3.5" />
            </div>
          </div>
          <div className="mt-2">
            <div
              className={`text-lg font-black ${netPosition > 0
                  ? "text-emerald-600 dark:text-emerald-400"
                  : netPosition < 0
                    ? "text-rose-600 dark:text-rose-400"
                    : "text-foreground"
                }`}
            >
              {isAllTimeLoading ? "…" : formatCurrency(Math.abs(netPosition))}
            </div>
            <span
              className={`inline-block text-[9px] font-bold uppercase rounded px-1.5 py-0.5 mt-1 ${netPosition > 0
                  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                  : netPosition < 0
                    ? "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                    : "bg-surface-muted text-muted"
                }`}
            >
              {summary?.position || (netPosition > 0 ? "Company Payable" : netPosition < 0 ? "Executive Payable" : "Balanced")}
            </span>
          </div>
        </div>

        {/* 2. Tour Advances Disbursed */}
        <div
          onClick={() => {
            setTypeFilter("advance");
            setAdvanceSubFilter("all");
          }}
          className={`rounded-2xl border border-purple-500/20 bg-purple-500/5 p-3 flex flex-col justify-between cursor-pointer transition hover:border-purple-500/40 hover:shadow-xs ${typeFilter === "advance" ? "ring-2 ring-purple-500/50" : ""
            }`}
          title="Filter by Tour Advances"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-purple-700 dark:text-purple-300">
              Tour Advances Disbursed
            </span>
            <div className="rounded-lg bg-purple-500/10 p-1 text-purple-600 dark:text-purple-400">
              <Wallet className="h-3.5 w-3.5" />
            </div>
          </div>
          <div className="mt-2">
            <div className="text-lg font-bold text-purple-600 dark:text-purple-400">
              {isAllTimeLoading ? "…" : formatCurrency(netAdvancesDisbursed)}
            </div>
            <div className="text-[10px] text-muted flex flex-wrap items-center gap-x-1 gap-y-0.5 mt-1">
              <span>Given: <strong className="text-foreground">{formatCurrency(totalAdvancesReceived)}</strong></span>
              {totalAdvancesRefunded > 0 && (
                <span className="text-teal-600 dark:text-teal-400 font-semibold">
                  • Refunded: {formatCurrency(totalAdvancesRefunded)}
                </span>
              )}
              {activeAdvanceBalance > 0 ? (
                <span className="text-amber-600 dark:text-amber-400 font-semibold">
                  • In Hand: {formatCurrency(activeAdvanceBalance)}
                </span>
              ) : totalAdvancesAdjusted > 0 ? (
                <span className="text-muted">
                  • Adjusted: {formatCurrency(totalAdvancesAdjusted)}
                </span>
              ) : null}
            </div>
          </div>
        </div>

        {/* 3. Paid by Company */}
        <div
          onClick={() => {
            setTypeFilter("payment");
          }}
          className={`rounded-2xl border border-indigo-500/20 bg-indigo-500/5 p-3 flex flex-col justify-between cursor-pointer transition hover:border-indigo-500/40 hover:shadow-xs ${typeFilter === "payment" ? "ring-2 ring-indigo-500/50" : ""
            }`}
          title="Filter by Direct Company Payments"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
              Paid by Company
            </span>
            <div className="rounded-lg bg-indigo-500/10 p-1 text-indigo-600 dark:text-indigo-400">
              <CreditCard className="h-3.5 w-3.5" />
            </div>
          </div>
          <div className="mt-2">
            <div className="text-lg font-bold text-indigo-600 dark:text-indigo-400">
              {isAllTimeLoading ? "…" : formatCurrency(totalTreasuryPayouts)}
            </div>
            <div className="text-[10px] text-muted flex flex-wrap items-center gap-x-1 gap-y-0.5 mt-1">
              {totalDirectPaymentEntries > 0 && (
                <span>Direct: <strong className="text-foreground">{formatCurrency(totalDirectPaymentEntries)}</strong></span>
              )}
              {totalDirectPayouts > 0 && (
                <span>{totalDirectPaymentEntries > 0 ? "• " : ""}Reimb: <strong className="text-foreground">{formatCurrency(totalDirectPayouts)}</strong></span>
              )}
              {totalDirectPaymentEntries <= 0 && totalDirectPayouts <= 0 && (
                <span>Direct payment &amp; payouts</span>
              )}
            </div>
          </div>
        </div>

        {/* 4. Claimed Amount */}
        <div
          onClick={() => {
            setTypeFilter("expense");
            setClaimSubFilter("all");
          }}
          className={`rounded-2xl border border-blue-500/20 bg-blue-500/5 p-3 flex flex-col justify-between cursor-pointer transition hover:border-blue-500/40 hover:shadow-xs ${typeFilter === "expense" && claimSubFilter === "all" ? "ring-2 ring-blue-500/50" : ""
            }`}
          title="Filter by All Submitted Claims"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-300">
              Claimed Amount
            </span>
            <div className="rounded-lg bg-blue-500/10 p-1 text-blue-600 dark:text-blue-400">
              <FileText className="h-3.5 w-3.5" />
            </div>
          </div>
          <div className="mt-2">
            <div className="text-lg font-bold text-foreground">
              {isAllTimeLoading ? "…" : formatCurrency(totalClaimsSubmittedAmount)}
            </div>
            <span className="text-[10px] text-muted block mt-1">
              {`${totalClaimsSubmittedCount} Total Claims Submitted`}
            </span>
          </div>
        </div>

        {/* 5. Approved / Sanctioned */}
        <div
          onClick={() => {
            setTypeFilter("expense");
            setClaimSubFilter("approved");
          }}
          className={`rounded-2xl border border-sky-500/20 bg-sky-500/5 p-3 flex flex-col justify-between cursor-pointer transition hover:border-sky-500/40 hover:shadow-xs ${typeFilter === "expense" && claimSubFilter === "approved" ? "ring-2 ring-sky-500/50" : ""
            }`}
          title="Filter by Approved Claims"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300">
              Approved / Sanctioned
            </span>
            <div className="rounded-lg bg-sky-500/10 p-1 text-sky-600 dark:text-sky-400">
              <CheckCircle className="h-3.5 w-3.5" />
            </div>
          </div>
          <div className="mt-2">
            <div className="text-lg font-bold text-sky-600 dark:text-sky-400">
              {isAllTimeLoading ? "…" : formatCurrency(totalClaimsApprovedAmount)}
            </div>
            <div className="text-[10px] text-muted flex flex-wrap items-center gap-x-1 gap-y-0.5 mt-1">
              <span>{totalClaimsApprovedCount} Claims</span>
              {totalClaimsDisallowedAmount > 0 && (
                <span className="text-rose-500 font-semibold">
                  • Cut: -{formatCurrency(totalClaimsDisallowedAmount)}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* 6. Claims Variance / Cut */}
        <div
          onClick={() => {
            setTypeFilter("expense");
            setClaimSubFilter("approved");
          }}
          className={`rounded-2xl border border-rose-500/20 bg-rose-500/5 p-3 flex flex-col justify-between cursor-pointer transition hover:border-rose-500/40 hover:shadow-xs ${typeFilter === "expense" && claimSubFilter === "approved" ? "ring-2 ring-rose-500/50" : ""
            }`}
          title="Filter by Approved Claims with Cuts/Disallowances"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-300">
              Claims Variance / Cut
            </span>
            <div className="rounded-lg bg-rose-500/10 p-1 text-rose-600 dark:text-rose-400">
              <RotateCcw className="h-3.5 w-3.5" />
            </div>
          </div>
          <div className="mt-2">
            <div className="text-lg font-bold text-rose-500">
              {isAllTimeLoading ? "…" : totalClaimsDisallowedAmount > 0 ? `-${formatCurrency(totalClaimsDisallowedAmount)}` : "₹0.00"}
            </div>
            <span className="text-[10px] text-muted block mt-1">
              {`${sanctionRate}% Sanction Rate on Decided Claims`}
            </span>
          </div>
        </div>

        {/* 7. Unapproved Claims */}
        <div
          onClick={() => {
            setTypeFilter("expense");
            setClaimSubFilter("submitted");
          }}
          className={`rounded-2xl border border-amber-500/20 bg-amber-500/5 p-3 flex flex-col justify-between cursor-pointer transition hover:border-amber-500/40 hover:shadow-xs ${typeFilter === "expense" && claimSubFilter === "submitted" ? "ring-2 ring-amber-500/50" : ""
            }`}
          title="Filter by Submitted Claims (Pending Approval)"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
              Unapproved Claims
            </span>
            <div className="rounded-lg bg-amber-500/10 p-1 text-amber-600 dark:text-amber-400">
              <Clock className="h-3.5 w-3.5" />
            </div>
          </div>
          <div className="mt-2">
            <div className="text-lg font-bold text-amber-600 dark:text-amber-400">
              {isAllTimeLoading ? "…" : formatCurrency(unapprovedClaimsAmount)}
            </div>
            <div className="text-[10px] text-muted flex flex-wrap items-center gap-x-1 gap-y-0.5 mt-1">
              <span>Pending Sanction: <strong className="text-foreground">{unapprovedClaimsCount} claim(s)</strong></span>
            </div>
          </div>
        </div>

        {/* 8. Draft Claims */}
        <div
          onClick={() => {
            setTypeFilter("expense");
            setClaimSubFilter("draft");
          }}
          className={`rounded-2xl border border-slate-500/20 bg-slate-500/5 p-3 flex flex-col justify-between cursor-pointer transition hover:border-slate-500/40 hover:shadow-xs ${typeFilter === "expense" && claimSubFilter === "draft" ? "ring-2 ring-slate-500/50" : ""
            }`}
          title="Filter by Unsubmitted Draft Claims"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              Draft Claims
            </span>
            <div className="rounded-lg bg-slate-500/10 p-1 text-slate-600 dark:text-slate-400">
              <Receipt className="h-3.5 w-3.5" />
            </div>
          </div>
          <div className="mt-2">
            <div className="text-lg font-bold text-slate-600 dark:text-slate-400">
              {isAllTimeLoading ? "…" : formatCurrency(draftClaimsAmount)}
            </div>
            <div className="text-[10px] text-muted flex flex-wrap items-center gap-x-1 gap-y-0.5 mt-1">
              <span>Drafts: <strong className="text-foreground">{draftClaimsCount} claim(s)</strong> (Unsubmitted)</span>
            </div>
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-card p-3 rounded-2xl border border-border shadow-2xs">
        {/* Search Input */}
        <div className="relative flex-1 min-w-0 max-w-md">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search reference #, notes, category, UTR..."
            className="w-full rounded-xl border border-border bg-surface-muted pl-9 pr-3 py-1.5 text-xs text-foreground outline-none focus:border-primary"
          />
        </div>

        {/* Category Tabs */}
        <div className="flex items-center gap-1 rounded-xl border border-border bg-surface-muted/50 p-1 overflow-x-auto scrollbar-none">
          <button
            type="button"
            onClick={() => setTypeFilter("all")}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap active:scale-95 transition cursor-pointer ${typeFilter === "all"
                ? "bg-primary text-primary-foreground shadow-xs font-bold"
                : "text-muted hover:text-foreground"
              }`}
          >
            All ({counts.all})
          </button>

          <button
            type="button"
            onClick={() => {
              setTypeFilter("advance");
              setAdvanceSubFilter("all");
            }}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap active:scale-95 transition cursor-pointer ${typeFilter === "advance"
                ? "bg-purple-600 text-white shadow-xs font-bold"
                : "text-muted hover:text-foreground"
              }`}
          >
            Advances ({counts.advances})
          </button>

          <button
            type="button"
            onClick={() => setTypeFilter("payment")}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap active:scale-95 transition cursor-pointer ${typeFilter === "payment"
                ? "bg-indigo-600 text-white shadow-xs font-bold"
                : "text-muted hover:text-foreground"
              }`}
          >
            Payments ({counts.payments})
          </button>

          <button
            type="button"
            onClick={() => {
              setTypeFilter("expense");
              setClaimSubFilter("all");
            }}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap active:scale-95 transition cursor-pointer ${typeFilter === "expense"
                ? "bg-sky-600 text-white shadow-xs font-bold"
                : "text-muted hover:text-foreground"
              }`}
          >
            Claims ({counts.expenses})
          </button>

          <button
            type="button"
            onClick={() => setTypeFilter("settlement")}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap active:scale-95 transition cursor-pointer ${typeFilter === "settlement"
                ? "bg-emerald-600 text-white shadow-xs font-bold"
                : "text-muted hover:text-foreground"
              }`}
          >
            Settlements ({counts.settlements})
          </button>
        </div>

        {/* Date Filters */}
        <div className="flex items-center gap-1.5 text-xs flex-wrap">
          <Calendar className="h-4 w-4 text-muted shrink-0" />
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="rounded-lg border border-border bg-surface-muted px-2 py-1 text-xs text-foreground outline-none focus:border-primary"
            title="From Date (dd/mm/yyyy)"
            placeholder="dd/mm/yyyy"
          />
          <span className="text-muted text-[11px]">to</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="rounded-lg border border-border bg-surface-muted px-2 py-1 text-xs text-foreground outline-none focus:border-primary"
            title="To Date (dd/mm/yyyy)"
            placeholder="dd/mm/yyyy"
          />
          <button
            type="button"
            onClick={handleApplyThisMonth}
            className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer whitespace-nowrap ${isCurrentMonthActive
                ? "border-primary/40 bg-primary/10 text-primary font-bold"
                : "border-border bg-surface-muted text-muted hover:text-foreground hover:bg-card"
              }`}
            title="Filter to current month"
          >
            This Month
          </button>
          <button
            type="button"
            onClick={handleApplyDateFilter}
            className="rounded-lg bg-primary px-3 py-1 text-[11px] font-bold text-primary-foreground hover:bg-primary-hover active:scale-95 transition cursor-pointer whitespace-nowrap shadow-2xs"
            title="Apply Date Filter and Query Ledger"
          >
            Filter
          </button>
          {(hasFiltered || fromDate || toDate || searchQuery || typeFilter !== "all" || claimSubFilter !== "all" || advanceSubFilter !== "all") && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="rounded-lg px-2 py-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Advance Sub-Filter Bar when Advances tab is selected */}
      {typeFilter === "advance" && (
        <div className="flex items-center gap-1.5 bg-card/60 px-3 py-2 rounded-xl border border-border/70 text-xs overflow-x-auto scrollbar-none">
          <span className="text-[11px] font-bold text-muted uppercase tracking-wider shrink-0 mr-1">
            Advance Filter:
          </span>
          <button
            type="button"
            onClick={() => setAdvanceSubFilter("all")}
            className={`rounded-lg px-2.5 py-1 text-xs font-semibold whitespace-nowrap active:scale-95 transition cursor-pointer ${advanceSubFilter === "all"
                ? "bg-purple-600 text-white font-bold shadow-xs"
                : "bg-surface-muted text-muted hover:text-foreground hover:bg-card border border-border"
              }`}
          >
            All Advances ({counts.advances})
          </button>

          <button
            type="button"
            onClick={() => setAdvanceSubFilter("disbursed")}
            className={`rounded-lg px-2.5 py-1 text-xs font-semibold whitespace-nowrap active:scale-95 transition cursor-pointer ${advanceSubFilter === "disbursed"
                ? "bg-purple-600 text-white font-bold shadow-xs"
                : "bg-surface-muted text-muted hover:text-foreground hover:bg-card border border-border"
              }`}
          >
            Disbursed ({counts.advancesDisbursed})
          </button>

          {counts.advancesPending > 0 && (
            <button
              type="button"
              onClick={() => setAdvanceSubFilter("pending")}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold whitespace-nowrap active:scale-95 transition cursor-pointer ${advanceSubFilter === "pending"
                  ? "bg-amber-600 text-white font-bold shadow-xs"
                  : "bg-surface-muted text-muted hover:text-foreground hover:bg-card border border-border"
                }`}
            >
              Pending ({counts.advancesPending})
            </button>
          )}

          {counts.advancesRefund > 0 && (
            <button
              type="button"
              onClick={() => setAdvanceSubFilter("refund")}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold whitespace-nowrap active:scale-95 transition cursor-pointer ${advanceSubFilter === "refund"
                  ? "bg-amber-600 text-white font-bold shadow-xs"
                  : "bg-surface-muted text-muted hover:text-foreground hover:bg-card border border-border"
                }`}
            >
              Refunds ({counts.advancesRefund})
            </button>
          )}

          <button
            type="button"
            onClick={() => setAdvanceSubFilter("rejected")}
            className={`rounded-lg px-2.5 py-1 text-xs font-semibold whitespace-nowrap active:scale-95 transition cursor-pointer ${advanceSubFilter === "rejected"
                ? "bg-rose-600 text-white font-bold shadow-xs"
                : "bg-surface-muted text-muted hover:text-foreground hover:bg-card border border-border"
              }`}
          >
            Rejected ({counts.advancesRejected})
          </button>
        </div>
      )}

      {/* Claims Sub-Filter Bar when Claims tab is selected */}
      {typeFilter === "expense" && (
        <div className="flex items-center gap-1.5 bg-card/60 px-3 py-2 rounded-xl border border-border/70 text-xs overflow-x-auto scrollbar-none">
          <span className="text-[11px] font-bold text-muted uppercase tracking-wider shrink-0 mr-1">
            Claim Status:
          </span>
          <button
            type="button"
            onClick={() => setClaimSubFilter("all")}
            className={`rounded-lg px-2.5 py-1 text-xs font-semibold whitespace-nowrap active:scale-95 transition cursor-pointer ${claimSubFilter === "all"
                ? "bg-sky-600 text-white font-bold shadow-xs"
                : "bg-surface-muted text-muted hover:text-foreground hover:bg-card border border-border"
              }`}
          >
            All Claims ({counts.expenses})
          </button>

          {counts.draftClaims > 0 && (
            <button
              type="button"
              onClick={() => setClaimSubFilter("draft")}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold whitespace-nowrap active:scale-95 transition cursor-pointer ${claimSubFilter === "draft"
                  ? "bg-slate-700 text-white font-bold shadow-xs"
                  : "bg-surface-muted text-muted hover:text-foreground hover:bg-card border border-border"
                }`}
            >
              Drafts ({counts.draftClaims})
            </button>
          )}

          <button
            type="button"
            onClick={() => setClaimSubFilter("submitted")}
            className={`rounded-lg px-2.5 py-1 text-xs font-semibold whitespace-nowrap active:scale-95 transition cursor-pointer ${claimSubFilter === "submitted"
                ? "bg-amber-600 text-white font-bold shadow-xs"
                : "bg-surface-muted text-muted hover:text-foreground hover:bg-card border border-border"
              }`}
          >
            Submitted ({counts.submittedClaims})
          </button>

          <button
            type="button"
            onClick={() => setClaimSubFilter("approved")}
            className={`rounded-lg px-2.5 py-1 text-xs font-semibold whitespace-nowrap active:scale-95 transition cursor-pointer ${claimSubFilter === "approved"
                ? "bg-sky-600 text-white font-bold shadow-xs"
                : "bg-surface-muted text-muted hover:text-foreground hover:bg-card border border-border"
              }`}
          >
            Approved ({counts.approvedClaims})
          </button>

          {counts.rejectedClaims > 0 && (
            <button
              type="button"
              onClick={() => setClaimSubFilter("rejected")}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold whitespace-nowrap active:scale-95 transition cursor-pointer ${claimSubFilter === "rejected"
                  ? "bg-rose-600 text-white font-bold shadow-xs"
                  : "bg-surface-muted text-muted hover:text-foreground hover:bg-card border border-border"
                }`}
            >
              Rejected ({counts.rejectedClaims})
            </button>
          )}
        </div>
      )}

      {/* Chronological Ledger Timeline */}
      <div className="space-y-3">
        {isLoading ? (
          <div className="rounded-2xl border border-border bg-card p-12 text-center text-xs text-muted">
            <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-primary" />
            <span>Loading passbook transactions & running balances…</span>
          </div>
        ) : rawEntries.length === 0 ? (
          <div className="p-12 text-center space-y-3 bg-card rounded-2xl border border-dashed border-border">
            <div className="mx-auto w-14 h-14 rounded-2xl bg-purple-500/10 flex items-center justify-center text-purple-600 dark:text-purple-400">
              <BookOpen className="h-7 w-7" />
            </div>
            <div>
              <h3 className="text-base font-bold text-foreground">No Passbook Transactions Found</h3>
              <p className="text-xs text-muted mt-1 max-w-md mx-auto">
                No tour advance disbursements, expense claims, direct payments, or settlement vouchers recorded for the selected period.
              </p>
            </div>
          </div>
        ) : filteredEntries.length === 0 ? (
          <div className="p-12 text-center text-xs text-muted bg-card rounded-2xl border border-border">
            No passbook transactions match the selected filters or date range.
          </div>
        ) : (
          <div className="space-y-3">
            {/* Opening Balance Banner when date filter is active */}
            {(appliedFromDate || appliedToDate) && passbookData && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-2xl border border-primary/20 bg-primary/5 p-3.5 text-xs text-foreground">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="rounded-md bg-primary/20 px-2 py-0.5 text-[10px] font-bold text-primary uppercase">
                    Opening Balance
                  </span>
                  <span className="text-muted text-[11px]">
                    {appliedFromDate ? `Prior to ${formatPlanDate(appliedFromDate)}` : "Prior to filter period"}
                  </span>
                </div>
                <div className="flex items-center gap-4 flex-wrap text-[11px]">
                  <span>
                    Opening Adv: <strong className="text-purple-600 dark:text-purple-400 font-mono">{formatCurrency(passbookData.opening_advance_balance || 0)}</strong>
                  </span>
                  <span>
                    Opening Claims: <strong className="text-sky-600 dark:text-sky-400 font-mono">{formatCurrency(passbookData.opening_claim_receivable || 0)}</strong>
                  </span>
                  <span>
                    Opening Net:{" "}
                    <strong
                      className={`font-mono font-bold ${(passbookData.opening_net_position || 0) > 0
                          ? "text-emerald-600 dark:text-emerald-400"
                          : (passbookData.opening_net_position || 0) < 0
                            ? "text-rose-600 dark:text-rose-400"
                            : "text-foreground"
                        }`}
                    >
                      {formatCurrency(Math.abs(passbookData.opening_net_position || 0))}
                      {(passbookData.opening_net_position || 0) < 0
                        ? " (Due Co.)"
                        : (passbookData.opening_net_position || 0) > 0
                          ? " (Due Empl)"
                          : " (Balanced)"}
                    </strong>
                  </span>
                </div>
              </div>
            )}

            {/* Bank Statement Table Card */}
            <div className="rounded-2xl border border-border bg-card shadow-2xs overflow-hidden">
              {/* Statement Header Toolbar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 border-b border-border bg-surface-muted/30">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 shrink-0">
                    <BookOpen className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-bold text-foreground">
                      Financial Statement of Account & Ledger
                    </h2>
                    <p className="text-[11px] text-muted">
                      {appliedFromDate || appliedToDate
                        ? `Filtered from ${appliedFromDate ? formatPlanDate(appliedFromDate) : "start"} to ${appliedToDate ? formatPlanDate(appliedToDate) : "present"}`
                        : "Complete chronological passbook ledger statement with running balances"}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {/* Table-Level Download Action Buttons */}
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleDownloadPdf}
                      disabled={downloadingPdf || isLoading}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-primary/30 bg-primary/10 px-2.5 py-1 text-xs font-bold text-primary hover:bg-primary/20 active:scale-95 transition cursor-pointer disabled:opacity-50"
                      title="Download Filtered Table Statement in PDF with Letterhead"
                    >
                      <Download className={`h-3.5 w-3.5 ${downloadingPdf ? "animate-bounce" : ""}`} />
                      <span>{downloadingPdf ? "PDF…" : "PDF"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleDownloadExcel}
                      disabled={downloadingExcel || isLoading}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/20 active:scale-95 transition cursor-pointer disabled:opacity-50"
                      title="Export Filtered Table to Excel (.xlsx)"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>{downloadingExcel ? "Excel…" : "Excel"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleDownloadCsv}
                      disabled={downloadingCsv || isLoading}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1 text-xs font-bold text-foreground hover:bg-surface-muted active:scale-95 transition cursor-pointer disabled:opacity-50"
                      title="Export Filtered Table to CSV"
                    >
                      <FileText className="h-3.5 w-3.5 text-muted" />
                      <span>{downloadingCsv ? "CSV…" : "CSV"}</span>
                    </button>
                  </div>

                  {/* View Mode Toggle: Grouped by Date vs Continuous */}
                  <div className="inline-flex rounded-lg border border-border bg-surface-muted p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setTableViewMode("grouped")}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition cursor-pointer ${tableViewMode === "grouped"
                          ? "bg-card text-foreground shadow-2xs font-bold"
                          : "text-muted hover:text-foreground"
                        }`}
                    >
                      Grouped by Date
                    </button>
                    <button
                      type="button"
                      onClick={() => setTableViewMode("flat")}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition cursor-pointer ${tableViewMode === "flat"
                          ? "bg-card text-foreground shadow-2xs font-bold"
                          : "text-muted hover:text-foreground"
                        }`}
                    >
                      Continuous Statement
                    </button>
                  </div>

                  <span className="rounded-md bg-surface-muted border border-border px-2 py-1 text-[11px] font-mono font-bold text-foreground">
                    {filteredEntries.length} {filteredEntries.length === 1 ? "entry" : "entries"}
                  </span>
                </div>
              </div>

              {/* Mobile Card View (< md) */}
              <div className="md:hidden divide-y divide-border/70">
                {paginatedEntries.map((entry: any) => {
                  const rowKey = entry.id || `${entry.entry_type}-${entry.date}`;
                  const isExpanded = expandedEntryId === rowKey;
                  const isCredit = (entry.impact_claim_receivable || 0) > 0 || (entry.impact_advance_balance || 0) < 0;
                  const amt = Number(entry.amount || 0);
                  const runNet = Number(entry.running_net_position || 0);
                  return (
                    <div key={rowKey} className="p-3.5 space-y-2 bg-card">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[11px] font-semibold text-muted">
                              {formatPlanDate(entry.date)}
                            </span>
                            {entry.claim_source === "direct" && (
                              <span className="inline-flex items-center rounded border border-indigo-500/30 bg-indigo-500/10 px-1.5 py-0.5 text-[10px] font-bold text-indigo-600 dark:text-indigo-400">
                                Direct Claim
                              </span>
                            )}
                            {renderPassbookStatusBadge(entry.claim_status || entry.advance_status, entry.entry_type)}
                          </div>
                          <p className="text-xs font-bold text-foreground break-words">
                            {entry.title || entry.category || "Transaction"}
                          </p>
                          {entry.reference && (
                            <p className="text-[11px] font-mono text-muted">{entry.reference}</p>
                          )}
                        </div>
                        <div className="text-right shrink-0">
                          <p className={`text-sm font-black tabular-nums ${isCredit ? "text-emerald-600 dark:text-emerald-400" : "text-foreground"}`}>
                            {isCredit ? "+" : ""}{formatCurrency(amt)}
                          </p>
                          <p className="text-[10px] font-semibold text-muted tabular-nums">
                            Net: {formatCurrency(Math.abs(runNet))} {runNet > 0 ? "Due Empl" : runNet < 0 ? "Due Co." : ""}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setExpandedEntryId(isExpanded ? null : rowKey)}
                          className="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                        >
                          {isExpanded ? "Hide Details" : "View Details"}
                        </button>
                        {entry.claim_source === "direct" && entry.entry_type === "expense_draft" && entry.expense_id && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={async () => {
                                await submitDirectExpense({ expenseId: entry.expense_id! }).unwrap();
                                refetch();
                              }}
                              className="rounded-lg bg-primary/10 px-2 py-1 text-[11px] font-semibold text-primary"
                            >
                              Submit
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteDirectExpense({ expenseId: entry.expense_id! }).unwrap();
                                refetch();
                              }}
                              className="rounded-lg bg-rose-500/10 px-2 py-1 text-[11px] font-semibold text-rose-600"
                            >
                              Delete
                            </button>
                          </div>
                        )}
                      </div>

                      {isExpanded && (
                        <div className="rounded-xl border border-border/70 bg-surface-muted/40 p-2.5 text-[11px] space-y-1.5">
                          {entry.details && <p className="text-foreground">{entry.details}</p>}
                          <div className="grid grid-cols-2 gap-1 text-muted">
                            <span>Claimed: <strong className="text-foreground">{formatCurrency(entry.claimed_amount ?? entry.requested_amount ?? amt)}</strong></span>
                            <span>Sanctioned: <strong className="text-foreground">{formatCurrency(entry.approved_amount ?? amt)}</strong></span>
                            <span>Adv Bal: <strong className="text-purple-600 dark:text-purple-400">{formatCurrency(entry.running_advance_balance || 0)}</strong></span>
                            <span>Claims Rec: <strong className="text-sky-600 dark:text-sky-400">{formatCurrency(entry.running_claim_receivable || 0)}</strong></span>
                          </div>
                          {((entry.attachment_details && entry.attachment_details.length > 0) || (entry.attachments && entry.attachments.length > 0)) && (
                            <ExpenseAttachmentList
                              attachments={entry.attachment_details || entry.attachments || []}
                              onPreview={(att) => openPreview(att)}
                              onDownload={downloadFile}
                            />
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Table Element (Desktop >= md) */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs font-sans">
                  <thead className="border-b border-border bg-surface-muted/90 text-[11px] font-bold text-muted uppercase tracking-wider select-none sticky top-0 z-10 shadow-xs">
                    <tr>
                      <th className="w-12 border-r border-border px-3 py-2.5 text-center bg-surface-muted">
                        #
                      </th>
                      <th className="w-28 border-r border-border px-3 py-2.5">Date</th>
                      <th className="w-36 border-r border-border px-3 py-2.5">Event Type</th>
                      <th className="w-36 border-r border-border px-3 py-2.5 font-mono">Reference #</th>
                      <th className="min-w-[260px] border-r border-border px-3 py-2.5">
                        Particulars / Description
                      </th>
                      <th className="w-32 border-r border-border px-3 py-2.5">Authorized By</th>
                      <th className="w-32 border-r border-border px-3 py-2.5">Approved By</th>
                      <th className="w-36 border-r border-border px-3 py-2.5">Payment Mode & Ref</th>
                      <th className="w-28 border-r border-border px-3 py-2.5 text-center">Status</th>
                      <th className="w-28 border-r border-border px-3 py-2.5 text-right">
                        Claimed / Req (₹)
                      </th>
                      <th className="w-28 border-r border-border px-3 py-2.5 text-right">
                        Authorized (₹)
                      </th>
                      <th className="w-32 border-r border-border px-3 py-2.5 text-right">
                        Sanctioned / Appr (₹)
                      </th>
                      <th className="w-28 border-r border-border px-3 py-2.5 text-right">
                        Advance Bal (₹)
                      </th>
                      <th className="w-28 border-r border-border px-3 py-2.5 text-right">
                        Claims Rec (₹)
                      </th>
                      <th className="w-36 border-r border-border px-3 py-2.5 text-right">
                        Running Net (₹)
                      </th>
                      <th className="w-20 px-3 py-2.5 text-center">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {(() => {
                      let globalIdx = (safeCurrentPage - 1) * LEDGER_PAGE_SIZE;

                      const renderRow = (entry: PassbookLedgerEntry) => {
                        globalIdx++;
                        const rowIdx = globalIdx;
                        const isAdvanceRequested = entry.entry_type === "advance_requested";
                        const isAdvanceApproved = entry.entry_type === "advance_approved";
                        const isAdvanceDisburse = entry.entry_type === "advance_disbursement";
                        const isAdvanceRefund = entry.entry_type === "advance_refund";
                        const isAdvanceRejected = entry.entry_type === "advance_rejected";
                        const isExpenseApproved = entry.entry_type === "expense_approved";
                        const isExpenseSubmitted = entry.entry_type === "expense_submitted";
                        const isExpenseRejected = entry.entry_type === "expense_rejected";
                        const isExpenseDraft = entry.entry_type === "expense_draft";
                        const isPaymentEntry = entry.entry_type === "payment_entry";
                        const isSettlement = entry.entry_type === "settlement_voucher";
                        const voucherId =
                          entry.settlement_id || entry.id.replace(/^(SETTLE|PAY-ENTRY)-/, "");
                        const isExpanded = expandedEntryId === entry.id;

                        const isAdv = entry.entry_type?.startsWith("advance");
                        const isExp = entry.entry_type?.startsWith("expense");
                        let claimedAmount: number | null = null;
                        let authorizedAmount: number | null = null;
                        let approvedAmount: number | null = null;

                        if (isAdv) {
                          claimedAmount =
                            entry.requested_amount != null
                              ? Number(entry.requested_amount)
                              : isAdvanceRequested || isAdvanceRejected
                                ? Number(entry.amount)
                                : null;
                          approvedAmount =
                            isAdvanceDisburse || isAdvanceApproved
                              ? entry.approved_amount != null
                                ? Number(entry.approved_amount)
                                : Number(entry.amount)
                              : null;
                        } else if (isExp) {
                          claimedAmount =
                            entry.claimed_amount != null
                              ? Number(entry.claimed_amount)
                              : Number(entry.amount);
                          authorizedAmount =
                            (entry as any).authorized_amount != null
                              ? Number((entry as any).authorized_amount)
                              : entry.claim_status === "authorized" || entry.claim_status === "approved" || entry.entry_type === "expense_authorized" || entry.entry_type === "expense_approved"
                                ? Number(entry.amount)
                                : null;
                          approvedAmount = isExpenseApproved
                            ? entry.approved_amount != null
                              ? Number(entry.approved_amount)
                              : Number(entry.amount)
                            : null;
                        } else {
                          approvedAmount = Number(entry.amount) || 0;
                        }

                        let authorizerName = "";
                        const authorizer = (entry as any).authorized_by;
                        if (authorizer) {
                          if (typeof authorizer === "object" && (authorizer as any).name) {
                            authorizerName = (authorizer as any).name;
                          } else if (typeof authorizer === "string") {
                            authorizerName = /^[0-9a-fA-F]{24}$/.test(authorizer) ? "" : authorizer;
                          }
                        }
                        if (!authorizerName && (entry.entry_type === "expense_authorized" || entry.claim_status === "authorized")) {
                          authorizerName = "Manager";
                        }

                        const rawAtts = Array.isArray(entry.attachments) ? entry.attachments : [];
                        const attachmentList = entry.attachment_details || [];
                        const totalAttCount = attachmentList.length || rawAtts.length;

                        // Extract Approver Name
                        const isRowExp =
                          entry.entry_type?.startsWith("expense") ||
                          entry.claim_status != null;
                        const isRowAdv =
                          entry.entry_type?.startsWith("advance") ||
                          entry.advance_status != null;

                        const isRowApproved =
                          entry.entry_type === "expense_approved" ||
                          entry.claim_status === "approved" ||
                          entry.entry_type === "advance_approved" ||
                          entry.entry_type === "advance_disbursement" ||
                          entry.advance_status === "approved" ||
                          entry.advance_status === "disbursed" ||
                          (!isRowExp && !isRowAdv && (entry.entry_type === "payment_entry" || entry.entry_type === "settlement_voucher"));

                        let approverName = "";
                        if (isRowApproved) {
                          const approver =
                            entry.approved_by ||
                            entry.settled_by ||
                            entry.disbursed_by ||
                            entry.refunded_by ||
                            (entry.actor_name && !["Self", "Executive", "—", "-"].includes(entry.actor_name) ? entry.actor_name : null);

                          if (approver) {
                            if (typeof approver === "object" && (approver as any).name) {
                              approverName = (approver as any).name;
                            } else if (typeof approver === "string") {
                              if (/^[0-9a-fA-F]{24}$/.test(approver)) {
                                approverName = entry.actor_name && !["Self", "Executive", "—", "-"].includes(entry.actor_name) ? entry.actor_name : "";
                              } else {
                                approverName = approver;
                              }
                            }
                          }
                          if (!approverName && (entry.entry_type === "expense_approved" || entry.entry_type === "advance_approved")) {
                            approverName = entry.actor_name || "Manager";
                          }
                        }

                        return (
                          <React.Fragment key={entry.id}>
                            <tr
                              onClick={() => setExpandedEntryId(isExpanded ? null : entry.id)}
                              className={`hover:bg-surface-muted/60 transition group cursor-pointer ${isExpanded ? "bg-surface-muted/30" : ""
                                }`}
                            >
                              {/* 1. # */}
                              <td className="border-r border-border/60 px-3 py-2 text-center text-muted font-mono font-medium bg-surface-muted/20 group-hover:bg-surface-muted/50">
                                {rowIdx}
                              </td>

                              {/* 2. Date */}
                              <td className="border-r border-border/60 px-3 py-2 font-medium text-foreground whitespace-nowrap">
                                <div>{formatPlanDate(entry.date)}</div>
                                {hasTimeComponent(entry.date) && (
                                  <div className="text-[10px] text-muted font-mono font-normal">
                                    {formatTimeWithSeconds(entry.date)}
                                  </div>
                                )}
                              </td>

                              {/* 3. Event Type */}
                              <td className="border-r border-border/60 px-3 py-2 whitespace-nowrap">
                                <div className="flex items-center gap-1 flex-wrap">
                                  {renderEventTypeBadge(entry)}
                                  {(entry as any).is_amended && (
                                    <span className="inline-block px-1.5 py-0.2 rounded text-[9px] font-bold bg-amber-500/10 text-amber-600 border border-amber-500/20">
                                      Amended
                                    </span>
                                  )}
                                </div>
                              </td>

                              {/* 4. Reference # */}
                              <td className="border-r border-border/60 px-3 py-2 font-mono text-[11px] font-bold text-foreground whitespace-nowrap">
                                <span>{entry.reference || "—"}</span>
                                {entry.actor_name && (
                                  <span className="text-[10px] text-muted font-normal block truncate max-w-[120px]">
                                    by {entry.actor_name}
                                  </span>
                                )}
                              </td>

                              {/* 5. Particulars & Description */}
                              <td className="border-r border-border/60 px-3 py-2 min-w-[260px] max-w-[380px]">
                                <div className="font-medium text-foreground text-xs leading-snug">
                                  {entry.title}
                                </div>
                                <div className="flex items-center gap-1.5 flex-wrap mt-0.5 text-[11px] text-muted">
                                  {entry.category && (
                                    <span className="rounded bg-teal-500/10 text-teal-600 dark:text-teal-400 px-1.5 py-0.2 text-[10px] font-bold">
                                      {entry.category}
                                      {entry.sub_category ? ` • ${entry.sub_category}` : ""}
                                    </span>
                                  )}
                                  {entry.vendor_name && (
                                    <span className="text-muted">
                                      Vendor:{" "}
                                      <strong className="text-foreground font-semibold">
                                        {entry.vendor_name}
                                      </strong>
                                    </span>
                                  )}
                                </div>

                                {/* Settlement Offsets */}
                                {isSettlement &&
                                  (entry.advance_deduction_amount || entry.direct_payment_amount) ? (
                                  <div className="text-[11px] text-muted mt-0.5 flex items-center gap-2 flex-wrap">
                                    {entry.advance_deduction_amount ? (
                                      <span>
                                        Adv Offset:{" "}
                                        <strong className="text-purple-600 dark:text-purple-400 font-mono">
                                          {formatCurrency(entry.advance_deduction_amount)}
                                        </strong>
                                      </span>
                                    ) : null}
                                    {entry.direct_payment_amount ? (
                                      <span>
                                        • Direct Paid:{" "}
                                        <strong className="text-emerald-600 dark:text-emerald-400 font-mono">
                                          {formatCurrency(entry.direct_payment_amount)}
                                        </strong>
                                      </span>
                                    ) : null}
                                  </div>
                                ) : null}

                                {/* Rejection Remarks Callout */}
                                {(isAdvanceRejected || isExpenseRejected) &&
                                  (entry.rejection_reason || entry.remarks) && (
                                    <div className="mt-1 text-[11px] text-rose-600 dark:text-rose-400 bg-rose-500/10 px-2 py-0.5 rounded border border-rose-500/20 font-medium">
                                      Reason: {entry.rejection_reason || entry.remarks}
                                    </div>
                                  )}

                                {/* Attachments preview chip */}
                                {totalAttCount > 0 && (
                                  <div className="mt-1">
                                    <button
                                      type="button"
                                      onClick={(ev) => {
                                        ev.stopPropagation();
                                        if (attachmentList.length > 0) {
                                          const a0 = attachmentList[0];
                                          const attId =
                                            (a0 as any)._id ||
                                            a0.attachment_id ||
                                            a0.file_id ||
                                            (a0 as any).id;
                                          openPreview({
                                            name:
                                              a0.original_name || a0.filename || "Attachment",
                                            url:
                                              a0.url ||
                                              `/api/work-planner/attachments/${attId}/preview`,
                                            mime: a0.mime_type || (a0 as any).mime || "",
                                          });
                                        } else if (rawAtts.length > 0) {
                                          const a0 = rawAtts[0];
                                          const id = typeof a0 === "string" ? a0 : a0._id || a0.id;
                                          openPreview({
                                            name: "Attachment #1",
                                            url: `/api/work-planner/attachments/${id}/preview`,
                                            mime: "",
                                          });
                                        }
                                      }}
                                      className="inline-flex items-center gap-1 rounded bg-teal-500/10 hover:bg-teal-500/20 px-1.5 py-0.5 text-[10px] font-bold text-teal-600 dark:text-teal-400 transition cursor-pointer"
                                      title="Preview attachment"
                                    >
                                      <Eye className="h-3 w-3" />
                                      <span>
                                        {totalAttCount} doc{totalAttCount > 1 ? "s" : ""}
                                      </span>
                                    </button>
                                  </div>
                                )}
                              </td>

                              {/* Authorized By */}
                              <td className="border-r border-border/60 px-3 py-2 text-[11px] whitespace-nowrap">
                                {authorizerName ? (
                                  <div className="flex items-center gap-1.5 text-foreground font-medium">
                                    <ShieldCheck className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                                    <span className="truncate max-w-[120px] font-semibold text-indigo-700 dark:text-indigo-400" title={authorizerName}>
                                      {authorizerName}
                                    </span>
                                  </div>
                                ) : (
                                  <span className="text-muted">—</span>
                                )}
                              </td>

                              {/* Approved By */}
                              <td className="border-r border-border/60 px-3 py-2 text-[11px] whitespace-nowrap">
                                {approverName ? (
                                  <div className="flex items-center gap-1.5 text-foreground font-medium">
                                    <UserCheck className="h-3.5 w-3.5 text-primary shrink-0" />
                                    <span className="truncate max-w-[120px] font-semibold" title={approverName}>
                                      {approverName}
                                    </span>
                                  </div>
                                ) : null}
                              </td>

                              {/* 6. Payment Mode & Ref */}
                              <td className="border-r border-border/60 px-3 py-2 text-[11px] whitespace-nowrap">
                                {entry.payment_method ? (
                                  <span className="font-semibold text-foreground uppercase">
                                    {entry.payment_method}
                                  </span>
                                ) : (
                                  <span className="text-muted">—</span>
                                )}
                                {entry.transaction_reference && (
                                  <span className="block font-mono text-[10px] text-muted truncate max-w-[120px]">
                                    {entry.transaction_reference}
                                  </span>
                                )}
                              </td>

                              {/* 7. Status */}
                              <td className="border-r border-border/60 px-3 py-2 text-center whitespace-nowrap">
                                {renderPassbookStatusBadge(
                                  entry.claim_status ||
                                  entry.advance_status ||
                                  entry.settlement_status,
                                  entry.entry_type
                                )}
                              </td>

                              {/* 8. Claimed / Req (₹) */}
                              <td className="border-r border-border/60 px-3 py-2 text-right font-medium text-foreground tabular-nums whitespace-nowrap">
                                {claimedAmount != null ? formatCurrency(claimedAmount) : "—"}
                              </td>

                              {/* 8b. Authorized (₹) */}
                              <td className="border-r border-border/60 px-3 py-2 text-right font-bold text-foreground tabular-nums whitespace-nowrap">
                                {authorizedAmount != null ? (
                                  <div>
                                    <span className="text-indigo-600 dark:text-indigo-400">{formatCurrency(authorizedAmount)}</span>
                                    {claimedAmount != null && claimedAmount > authorizedAmount && (
                                      <div className="text-[10px] text-muted font-normal">
                                        <s>{formatCurrency(claimedAmount)}</s>{" "}
                                        <span className="text-rose-500 font-semibold">
                                          (-{formatCurrency(claimedAmount - authorizedAmount)})
                                        </span>
                                      </div>
                                    )}
                                  </div>
                                ) : (
                                  <span className="text-muted">—</span>
                                )}
                              </td>

                              {/* 9. Sanctioned / Appr (₹) */}
                              <td className="border-r border-border/60 px-3 py-2 text-right font-bold text-foreground tabular-nums whitespace-nowrap">
                                {approvedAmount != null ? (
                                  <div>
                                    <span>{formatCurrency(approvedAmount)}</span>
                                    {claimedAmount != null && claimedAmount > approvedAmount && (
                                      <div className="text-[10px] text-muted font-normal">
                                        <s>{formatCurrency(claimedAmount)}</s>{" "}
                                        <span className="text-rose-500 font-semibold">
                                          (-{formatCurrency(claimedAmount - approvedAmount)})
                                        </span>
                                      </div>
                                    )}
                                  </div>
                                ) : (
                                  <span className="text-muted">—</span>
                                )}
                              </td>

                              {/* 10. Advance Bal (₹) */}
                              <td className="border-r border-border/60 px-3 py-2 text-right font-bold text-purple-600 dark:text-purple-400 tabular-nums whitespace-nowrap">
                                <div>{formatCurrency(entry.running_advance_balance)}</div>
                                {isAdvanceRejected && (
                                  <span className="text-[9px] text-rose-500 font-normal block">
                                    Rejected
                                  </span>
                                )}
                                {isAdvanceRequested && (
                                  <span className="text-[9px] text-amber-500 font-normal block">
                                    Pending
                                  </span>
                                )}
                                {isAdvanceApproved && (
                                  <span className="text-[9px] text-sky-500 font-normal block">
                                    Awaiting Payout
                                  </span>
                                )}
                              </td>

                              {/* 11. Claims Rec (₹) */}
                              <td className="border-r border-border/60 px-3 py-2 text-right font-bold text-sky-600 dark:text-sky-400 tabular-nums whitespace-nowrap">
                                <div>{formatCurrency(entry.running_claim_receivable)}</div>
                                {isExpenseSubmitted && (
                                  <span className="text-[9px] text-amber-500 font-normal block">
                                    Pending
                                  </span>
                                )}
                                {isExpenseDraft && (
                                  <span className="text-[9px] text-slate-500 font-normal block">
                                    Draft
                                  </span>
                                )}
                                {isExpenseRejected && (
                                  <span className="text-[9px] text-rose-500 font-normal block">
                                    Rejected
                                  </span>
                                )}
                              </td>

                              {/* 12. Running Net Position (₹) */}
                              <td className="border-r border-border/60 px-3 py-2 text-right tabular-nums whitespace-nowrap">
                                <div
                                  className={`font-black ${entry.running_net_position > 0
                                      ? "text-emerald-600 dark:text-emerald-400"
                                      : entry.running_net_position < 0
                                        ? "text-rose-600 dark:text-rose-400"
                                        : "text-foreground"
                                    }`}
                                >
                                  {formatCurrency(Math.abs(entry.running_net_position))}
                                </div>
                                <span
                                  className={`text-[9px] font-bold block ${entry.running_net_position > 0
                                      ? "text-emerald-600 dark:text-emerald-400"
                                      : entry.running_net_position < 0
                                        ? "text-rose-600 dark:text-rose-400"
                                        : "text-muted"
                                    }`}
                                >
                                  {entry.running_net_position > 0
                                    ? "Due Empl"
                                    : entry.running_net_position < 0
                                      ? "Due Co."
                                      : "Balanced"}
                                </span>
                              </td>

                              {/* 13. Action */}
                              <td
                                className="px-3 py-2 text-center whitespace-nowrap"
                                onClick={(ev) => ev.stopPropagation()}
                              >
                                <div className="flex items-center justify-center gap-1">
                                  {isSettlement && (
                                    <button
                                      type="button"
                                      onClick={() => setSelectedVoucherId(voucherId)}
                                      className="inline-flex items-center gap-1 rounded bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 px-2 py-0.5 text-[10px] font-bold transition cursor-pointer"
                                      title="View Settlement Voucher Details"
                                    >
                                      <Eye className="h-3 w-3" />
                                      <span>Voucher</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedEntryId(isExpanded ? null : entry.id)
                                    }
                                    className="p-1 rounded text-muted hover:text-foreground hover:bg-surface-muted transition cursor-pointer"
                                    title={isExpanded ? "Collapse details" : "Expand full details"}
                                  >
                                    {isExpanded ? (
                                      <ChevronDown className="h-4 w-4" />
                                    ) : (
                                      <ChevronRight className="h-4 w-4" />
                                    )}
                                  </button>
                                </div>
                              </td>
                            </tr>

                            {/* Expanded Details Sub-Row */}
                            {isExpanded && (
                              <tr className="bg-surface-muted/30 border-b-2 border-border/70">
                                <td colSpan={16} className="px-5 py-3 text-xs">
                                  <div className="space-y-2.5">
                                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/40 pb-2">
                                      <div className="flex items-center gap-2 flex-wrap">
                                        <span className="font-bold text-foreground">
                                          Transaction Dossier:
                                        </span>
                                        <span className="font-mono text-muted">
                                          {entry.reference}
                                        </span>
                                        {entry.claim_source === "direct" && (
                                          <span className="inline-flex items-center rounded-md border border-indigo-500/30 bg-indigo-500/10 px-1.5 py-0.5 text-[10px] font-bold text-indigo-600 dark:text-indigo-400">
                                            Direct Claim
                                          </span>
                                        )}
                                        {entry.actor_name && (
                                          <span className="text-muted text-[11px]">
                                            • Recorded by:{" "}
                                            <strong className="text-foreground">
                                              {entry.actor_name}
                                            </strong>
                                          </span>
                                        )}
                                        {entry.payment_method && (
                                          <span className="text-muted text-[11px]">
                                            • Mode:{" "}
                                            <strong className="text-foreground uppercase">
                                              {entry.payment_method}
                                            </strong>
                                          </span>
                                        )}
                                        {entry.transaction_reference && (
                                          <span className="text-muted text-[11px]">
                                            • UTR:{" "}
                                            <strong className="font-mono text-foreground">
                                              {entry.transaction_reference}
                                            </strong>
                                          </span>
                                        )}
                                      </div>
                                      {isSettlement && (
                                        <button
                                          type="button"
                                          onClick={() => setSelectedVoucherId(voucherId)}
                                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                                        >
                                          <Eye className="h-3 w-3" />
                                          <span>Open Complete Settlement Voucher</span>
                                        </button>
                                      )}
                                      {entry.claim_source === "direct" &&
                                        entry.entry_type === "expense_draft" &&
                                        entry.expense_id && (
                                          <div className="flex items-center gap-2">
                                            <button
                                              type="button"
                                              onClick={async () => {
                                                await submitDirectExpense({ expenseId: entry.expense_id! }).unwrap();
                                                refetch();
                                              }}
                                              className="inline-flex items-center gap-1 rounded-lg bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary hover:bg-primary/20 cursor-pointer"
                                            >
                                              Submit Claim
                                            </button>
                                            <button
                                              type="button"
                                              onClick={async () => {
                                                await deleteDirectExpense({ expenseId: entry.expense_id! }).unwrap();
                                                refetch();
                                              }}
                                              className="inline-flex items-center gap-1 rounded-lg bg-rose-500/10 px-2.5 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-500/20 cursor-pointer"
                                            >
                                              Delete Draft
                                            </button>
                                          </div>
                                        )}
                                    </div>

                                    {entry.details && (
                                      <p className="text-foreground leading-relaxed text-xs">
                                        {entry.details}
                                      </p>
                                    )}

                                    {(isAdvanceRejected || isExpenseRejected) &&
                                      (entry.rejection_reason || entry.remarks) && (
                                        <div className="rounded-xl border border-rose-500/20 bg-rose-500/5 p-3 text-xs space-y-1">
                                          <div className="flex items-center gap-1.5 font-bold text-rose-700 dark:text-rose-400">
                                            <XCircle className="h-3.5 w-3.5" />
                                            <span>
                                              {isAdvanceRejected
                                                ? "Advance Rejection Remarks:"
                                                : "Claim Rejection Remarks:"}
                                            </span>
                                          </div>
                                          <p className="text-foreground leading-relaxed pl-5 font-medium">
                                            {entry.rejection_reason || entry.remarks}
                                          </p>
                                        </div>
                                      )}

                                    {totalAttCount > 0 && (
                                      <div className="pt-2 border-t border-border/40">
                                        <span className="text-[11px] font-bold text-muted block mb-1">
                                          Attached Receipts & Documents ({totalAttCount}):
                                        </span>
                                        <ExpenseAttachmentList
                                          attachments={entry.attachment_details || []}
                                          attachmentIds={entry.attachments || []}
                                          onPreview={openPreview}
                                          onDownload={downloadFile}
                                        />
                                      </div>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      };

                      if (tableViewMode === "grouped") {
                        return groupedByDate.map((group) => (
                          <React.Fragment key={group.dateKey}>
                            {/* Date Group Banner Row */}
                            <tr className="border-y-2 border-border/80 bg-surface-muted/90 text-foreground sticky top-8 z-[5]">
                              <td colSpan={16} className="px-4 py-2">
                                <div className="flex items-center justify-between gap-3 flex-wrap">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <Calendar className="h-4 w-4 text-purple-600 dark:text-purple-400 shrink-0" />
                                    <span className="text-xs sm:text-sm font-bold text-foreground">
                                      {group.dateLabel}
                                    </span>
                                    <span className="text-[11px] text-muted font-normal">
                                      ({group.entries.length}{" "}
                                      {group.entries.length === 1 ? "entry" : "entries"})
                                    </span>
                                  </div>
                                  <div className="text-right text-xs sm:text-sm font-extrabold text-foreground whitespace-nowrap">
                                    <span className="text-[11px] text-muted font-normal mr-1.5">
                                      Day Total:
                                    </span>
                                    {formatCurrency(
                                      group.entries.reduce((sum, e) => sum + e.amount, 0)
                                    )}
                                  </div>
                                </div>
                              </td>
                            </tr>
                            {group.entries.map((e) => renderRow(e))}
                          </React.Fragment>
                        ));
                      }

                      return paginatedEntries.map((e) => renderRow(e));
                    })()}
                  </tbody>

                  {/* Closing Totals Statement Footer */}
                  <tfoot className="border-t-2 border-border bg-surface-muted/90 text-xs font-bold sticky bottom-0 z-10 shadow-sm">
                    <tr>
                      <td
                        colSpan={9}
                        className="px-4 py-3 text-right text-foreground font-bold uppercase tracking-wider"
                      >
                        Statement Totals & Current Balances ({filteredEntries.length} entries):
                      </td>
                      <td className="px-3 py-3 text-right font-extrabold text-foreground tabular-nums whitespace-nowrap">
                        {formatCurrency(statementTotals.totalClaimed)}
                      </td>
                      <td className="px-3 py-3 text-right font-extrabold text-indigo-600 dark:text-indigo-400 tabular-nums whitespace-nowrap">
                        {statementTotals.totalAuthorized > 0 ? formatCurrency(statementTotals.totalAuthorized) : "—"}
                      </td>
                      <td className="px-3 py-3 text-right font-extrabold text-foreground tabular-nums whitespace-nowrap">
                        {formatCurrency(statementTotals.totalSanctioned)}
                      </td>
                      <td className="px-3 py-3 text-right font-black text-purple-600 dark:text-purple-400 tabular-nums whitespace-nowrap">
                        {formatCurrency(
                          passbookData?.current_advance_balance ?? statementTotals.latestAdvBal
                        )}
                      </td>
                      <td className="px-3 py-3 text-right font-black text-sky-600 dark:text-sky-400 tabular-nums whitespace-nowrap">
                        {formatCurrency(
                          passbookData?.current_claim_receivable ?? statementTotals.latestClaimsRec
                        )}
                      </td>
                      <td className="px-3 py-3 text-right font-black tabular-nums whitespace-nowrap">
                        <span
                          className={
                            netPosition > 0
                              ? "text-emerald-600 dark:text-emerald-400"
                              : netPosition < 0
                                ? "text-rose-600 dark:text-rose-400"
                                : "text-foreground"
                          }
                        >
                          {formatCurrency(Math.abs(netPosition))}
                        </span>
                        <span
                          className={`text-[9px] font-bold block ${netPosition > 0
                              ? "text-emerald-600 dark:text-emerald-400"
                              : netPosition < 0
                                ? "text-rose-600 dark:text-rose-400"
                                : "text-muted"
                            }`}
                        >
                          {netPosition > 0
                            ? "Due Empl"
                            : netPosition < 0
                              ? "Due Co."
                              : "Balanced"}
                        </span>
                      </td>
                      <td />
                    </tr>
                  </tfoot>
                </table>
              </div>

              {filteredEntries.length > LEDGER_PAGE_SIZE && (
                <div className="flex flex-col sm:flex-row items-center justify-between gap-2 border-t border-border bg-surface-muted/30 px-4 py-3 text-xs">
                  <div className="text-muted">
                    Showing{" "}
                    <span className="font-semibold text-foreground">
                      {(safeCurrentPage - 1) * LEDGER_PAGE_SIZE + 1}
                    </span>
                    –
                    <span className="font-semibold text-foreground">
                      {Math.min(safeCurrentPage * LEDGER_PAGE_SIZE, filteredEntries.length)}
                    </span>{" "}
                    of <span className="font-semibold text-foreground">{filteredEntries.length}</span> entries
                    {" · "}Page <span className="font-semibold text-foreground">{safeCurrentPage}</span> of{" "}
                    <span className="font-semibold text-foreground">{totalPages}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={safeCurrentPage <= 1}
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      className="rounded-lg border border-border bg-card px-3 py-1.5 font-semibold text-foreground hover:bg-surface-muted disabled:opacity-50 cursor-pointer transition"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={safeCurrentPage >= totalPages}
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      className="rounded-lg border border-border bg-card px-3 py-1.5 font-semibold text-foreground hover:bg-surface-muted disabled:opacity-50 cursor-pointer transition"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Modals */}
      <DownloadExpensesModal
        open={exportClaimsModalOpen}
        onClose={() => setExportClaimsModalOpen(false)}
        lockToUserId={userId}
        defaultTab="claims"
        title="Export My Expense Claims"
      />

      <SettlementVoucherModal
        settlementId={selectedVoucherId}
        open={Boolean(selectedVoucherId)}
        onClose={() => setSelectedVoucherId(null)}
        sessionToken={sessionToken}
      />

      <FilePreviewModal
        doc={previewDoc}
        blobUrl={previewBlobUrl}
        loading={previewLoading}
        onClose={closePreview}
        onDownload={downloadFile}
      />

      <RequestAdvanceModal
        open={requestAdvanceOpen}
        onClose={() => setRequestAdvanceOpen(false)}
        onSuccess={() => refetch()}
        sessionToken={sessionToken}
        currentUserId={userId}
        currentUserName={currentUserName}
        currentDepartment={currentDepartment}
      />

      <ExpenseFormModal
        open={addClaimOpen}
        isSaving={creatingDirectClaim}
        directMode={true}
        salesUserId={userId}
        onClose={() => setAddClaimOpen(false)}
        onConfirm={async (payload: ExpenseFormPayload) => {
          await createDirectExpense({
            ...payload,
            sales_user: userId,
          }).unwrap();
          setAddClaimOpen(false);
          refetch();
        }}
      />
    </div>
  );
}

export default ExpensesPage;
