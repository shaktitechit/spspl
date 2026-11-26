"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
  X,
  BookOpen,
  ArrowUpRight,
  ArrowDownRight,
  Printer,
  Calendar,
  Wallet,
  Receipt,
  FileCheck,
  RotateCcw,
  Scale,
  Users,
  Info,
  Filter,
  Paperclip,
  Download,
  Clock,
  AlertTriangle,
  RefreshCw,
  FileSpreadsheet,
  FileText,
} from "lucide-react";
import { useGetExecutivePassbookQuery } from "@/store/api/workPlannerApiSlice";
import {
  formatCurrency,
  formatPlanDate,
  hasTimeComponent,
  formatTimeWithSeconds,
} from "@/components/expensePortal/shared/workPlanUtils";
import { ExpenseAttachmentList } from "@/components/expensePortal/shared/ExpenseAttachmentList";
import { FilePreviewModal, useFilePreview } from "@/components/expensePortal/shared/FilePreviewModal";
import { AdvanceRefundModal } from "@/components/expensePortal/finance/disbursements/AdvanceRefundModal";
import { usePdfCompanyLetterhead } from "@/components/expensePortal/shared/pdfCompanyLetterhead";
import {
  downloadPdfReport,
  formatAmountForPdf,
  formatCurrencyForPdf,
  type PdfReportColumn,
  type PdfReportRow,
} from "@/components/expensePortal/finance/reports/exportPdfReport";
import { downloadExcelReport } from "@/components/expensePortal/finance/reports/exportExcelReport";
import { toast } from "sonner";
import type { PassbookLedgerEntry } from "@/types/workPlanner";

interface ExecutiveLedgerDrawerProps {
  userId: string | null;
  userName?: string;
  open: boolean;
  onClose: () => void;
  executiveOptions?: Array<{ id: string; name: string }>;
  onSelectUser?: (userId: string, userName: string) => void;
  sessionToken?: string | null;
  isFinanceMode?: boolean;
}

function getCurrentMonthYmd(): { from: string; to: string } {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const firstDay = new Date(y, m, 1);
  const lastDay = new Date(y, m + 1, 0);
  const fmt = (d: Date) => {
    const yr = d.getFullYear();
    const mo = String(d.getMonth() + 1).padStart(2, "0");
    const dy = String(d.getDate()).padStart(2, "0");
    return `${yr}-${mo}-${dy}`;
  };
  return { from: fmt(firstDay), to: fmt(lastDay) };
}

export function ExecutiveLedgerDrawer({
  userId,
  userName,
  open,
  onClose,
  executiveOptions = [],
  onSelectUser,
  sessionToken,
  isFinanceMode = false,
}: ExecutiveLedgerDrawerProps) {
  const [activeUserId, setActiveUserId] = useState<string>(userId || "");
  const [fromDate, setFromDate] = useState<string>("");
  const [toDate, setToDate] = useState<string>("");
  const [hasFiltered, setHasFiltered] = useState<boolean>(false);
  const [appliedFromDate, setAppliedFromDate] = useState<string>("");
  const [appliedToDate, setAppliedToDate] = useState<string>("");
  const [typeFilter, setTypeFilter] = useState<"all" | "advance" | "expense" | "settlement">("all");
  const [refundModalOpen, setRefundModalOpen] = useState<boolean>(false);

  const defaultMonthRange = useMemo(() => getCurrentMonthYmd(), []);
  const isCurrentMonthActive = Boolean(
    hasFiltered &&
    appliedFromDate &&
    appliedToDate &&
    appliedFromDate === defaultMonthRange.from &&
    appliedToDate === defaultMonthRange.to
  );

  const {
    previewDoc,
    previewBlobUrl,
    previewLoading,
    openPreview,
    closePreview,
    downloadFile,
  } = useFilePreview(sessionToken);

  useEffect(() => {
    if (userId) {
      setActiveUserId(userId);
      setHasFiltered(false);
      setFromDate("");
      setToDate("");
      setAppliedFromDate("");
      setAppliedToDate("");
    }
  }, [userId, open]);

  // 1. All-time Passbook query for the top balance cards (ALWAYS populated)
  const {
    data: allTimePassbookData,
    isLoading: isAllTimeLoading,
    refetch: refetchAllTime,
  } = useGetExecutivePassbookQuery(
    { userId: activeUserId || "" },
    { skip: !open || !activeUserId }
  );

  // 2. Filtered Passbook query for transaction statement list
  const {
    data: filteredPassbookData,
    isLoading: isFilteredLoading,
    refetch: refetchFiltered,
  } = useGetExecutivePassbookQuery(
    {
      userId: activeUserId || "",
      from_date: appliedFromDate || undefined,
      to_date: appliedToDate || undefined,
    },
    { skip: !open || !activeUserId || !hasFiltered }
  );

  const passbookData = hasFiltered ? filteredPassbookData : allTimePassbookData;
  const isLoading = hasFiltered ? isFilteredLoading : false;
  const refetch = () => {
    refetchAllTime();
    if (hasFiltered) refetchFiltered();
  };

  const handleApplyThisMonth = () => {
    const range = getCurrentMonthYmd();
    setFromDate(range.from);
    setToDate(range.to);
    setAppliedFromDate(range.from);
    setAppliedToDate(range.to);
    setHasFiltered(true);
  };

  const handleApplyDateFilter = () => {
    if (!fromDate && !toDate) {
      toast.error("Please select a From or To date to filter.");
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
    setTypeFilter("all");
    setHasFiltered(false);
  };

  const rawEntries: PassbookLedgerEntry[] = passbookData?.entries || [];

  const entries = useMemo(() => {
    let list = rawEntries;
    if (typeFilter === "advance") {
      list = rawEntries.filter(
        (e: any) =>
          e.entry_type === "advance_disbursement" ||
          e.entry_type === "advance_refund" ||
          e.type === "ADVANCE_DISBURSED" ||
          e.type === "ADVANCE_REFUND"
      );
    } else if (typeFilter === "expense") {
      list = rawEntries.filter(
        (e: any) =>
          e.entry_type?.startsWith("expense_") ||
          e.type?.startsWith("EXPENSE_") ||
          e.entry_type === "expense_approved" ||
          e.entry_type === "expense_submitted" ||
          e.entry_type === "expense_draft" ||
          e.entry_type === "expense_rejected"
      );
    } else if (typeFilter === "settlement") {
      list = rawEntries.filter(
        (e: any) =>
          e.entry_type === "settlement_voucher" ||
          e.entry_type === "payment_entry" ||
          e.type === "PAYMENT_ENTRY" ||
          (typeof e.type === "string" && e.type.startsWith("SETTLEMENT"))
      );
    }
    return [...list].sort((a: any, b: any) => {
      const tA = new Date(a.date).getTime() || 0;
      const tB = new Date(b.date).getTime() || 0;
      return tB - tA;
    });
  }, [rawEntries, typeFilter]);

  const allTimePassbook = allTimePassbookData || passbookData;
  const advanceBal =
    allTimePassbook?.current_advance_balance ??
    (allTimePassbook as any)?.summary?.active_advance_balance ??
    0;
  const unapprovedClaimsAmt =
    (allTimePassbook as any)?.summary?.unapproved_claims_amount ??
    (allTimePassbook as any)?.summary?.total_claims_unapproved_amount ??
    (allTimePassbook?.claims?.filter((c: any) => c.status === "submitted").reduce((acc: number, c: any) => acc + (c.amount || 0), 0)) ??
    0;
  const unapprovedClaimsCount =
    (allTimePassbook as any)?.summary?.unapproved_claims_count ??
    (allTimePassbook as any)?.summary?.total_claims_unapproved_count ??
    (allTimePassbook?.claims?.filter((c: any) => c.status === "submitted").length) ??
    0;
  const netPosition =
    allTimePassbook?.current_net_position ??
    (allTimePassbook as any)?.summary?.net_balance ??
    (allTimePassbook as any)?.summary?.current_running_balance ??
    0;

  if (!open || !activeUserId) return null;

  const currentUserName =
    passbookData?.sales_user?.name ||
    (passbookData as any)?.user?.name ||
    executiveOptions.find((o) => o.id === activeUserId)?.name ||
    userName ||
    "Executive";

  function handleSwitchUser(newId: string) {
    setActiveUserId(newId);
    const found = executiveOptions.find((o) => o.id === newId);
    if (onSelectUser && found) {
      onSelectUser(found.id, found.name);
    }
  }

  function handlePrint() {
    if (typeof window !== "undefined") {
      window.print();
    }
  }

  const letterhead = usePdfCompanyLetterhead();
  const [downloadingPdf, setDownloadingPdf] = useState<boolean>(false);
  const [downloadingExcel, setDownloadingExcel] = useState<boolean>(false);
  const [downloadingCsv, setDownloadingCsv] = useState<boolean>(false);

  function buildLedgerExportData() {
    let globalIdx = 0;
    const typePriority: Record<string, number> = {
      expense_draft: 1,
      EXPENSE_DRAFT: 1,
      expense_submitted: 2,
      EXPENSE_SUBMITTED: 2,
      expense_approved: 3,
      EXPENSE_APPROVED: 3,
      payment_entry: 4,
      PAYMENT_ENTRY: 4,
      settlement_voucher: 5,
      SETTLEMENT_ADVANCE_OFFSET: 5,
      SETTLEMENT_PAYMENT_OFFSET: 5,
      SETTLEMENT_DIRECT_PAYOUT: 5,
      advance_requested: 6,
      ADVANCE_REQUESTED: 6,
      advance_approved: 7,
      ADVANCE_APPROVED: 7,
      advance_disbursement: 8,
      ADVANCE_DISBURSED: 8,
      advance_refund: 9,
      ADVANCE_REFUND: 9,
      advance_rejected: 10,
      ADVANCE_REJECTED: 10,
      expense_rejected: 11,
      EXPENSE_REJECTED: 11,
    };

    // Standard chronological ascending order for financial statements
    const sortedEntries = [...entries].sort((a: any, b: any) => {
      const tA = new Date(a.date).getTime() || 0;
      const tB = new Date(b.date).getTime() || 0;
      const diff = tA - tB;
      if (diff !== 0) return diff;
      const prioA = typePriority[a.entry_type] || typePriority[(a as any).type] || 50;
      const prioB = typePriority[b.entry_type] || typePriority[(b as any).type] || 50;
      return prioA - prioB;
    });

    const rows = sortedEntries.map((e) => {
      globalIdx++;
      const eAny = e as any;
      let typeLabel = "Transaction";
      let statusLabel = "POSTED";

      if (e.entry_type === "advance_disbursement" || eAny.type === "ADVANCE_DISBURSED") {
        typeLabel = "Advance Disbursed";
        statusLabel = "DISBURSED";
      } else if (e.entry_type === "advance_refund" || eAny.type === "ADVANCE_REFUND") {
        typeLabel = "Advance Refund";
        statusLabel = "REFUNDED";
      } else if (e.entry_type === "expense_draft" || eAny.type === "EXPENSE_DRAFT") {
        typeLabel = `Draft Claim (${e.category || eAny.category || "General"})`;
        statusLabel = "DRAFT";
      } else if (e.entry_type === "expense_submitted" || eAny.type === "EXPENSE_SUBMITTED") {
        typeLabel = `Submitted Claim (${e.category || eAny.category || "General"})`;
        statusLabel = "PENDING";
      } else if (e.entry_type === "expense_approved" || eAny.type === "EXPENSE_APPROVED") {
        typeLabel = `Approved Claim (${e.category || eAny.category || "General"})`;
        statusLabel = "APPROVED";
      } else if (e.entry_type === "expense_rejected" || eAny.type === "EXPENSE_REJECTED") {
        typeLabel = `Rejected Claim (${e.category || eAny.category || "General"})`;
        statusLabel = "REJECTED";
      } else if (e.entry_type === "payment_entry" || eAny.type === "PAYMENT_ENTRY") {
        typeLabel = "Treasury Payment";
        statusLabel = "PAID";
      } else if (e.entry_type === "settlement_voucher" || (typeof eAny.type === "string" && eAny.type.startsWith("SETTLEMENT"))) {
        typeLabel = "Settlement Voucher";
        statusLabel = "SETTLED";
      }

      const particulars = [
        e.title || eAny.description,
        e.details && e.details !== e.title ? e.details : "",
        e.vendor_name || eAny.vendor ? `Vendor: ${e.vendor_name || eAny.vendor}` : "",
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
      const isRowExp =
        e.entry_type?.startsWith("expense_") ||
        eAny.type?.startsWith("EXPENSE_") ||
        e.claim_status != null;
      const isRowAdv =
        e.entry_type?.startsWith("advance_") ||
        eAny.type?.startsWith("ADVANCE_") ||
        e.advance_status != null;

      const isRowApproved =
        e.entry_type === "expense_approved" ||
        eAny.type === "EXPENSE_APPROVED" ||
        e.claim_status === "approved" ||
        e.entry_type === "advance_approved" ||
        eAny.type === "ADVANCE_APPROVED" ||
        e.entry_type === "advance_disbursement" ||
        eAny.type === "ADVANCE_DISBURSED" ||
        e.advance_status === "approved" ||
        e.advance_status === "disbursed" ||
        (!isRowExp && !isRowAdv && (e.entry_type === "payment_entry" || eAny.type === "PAYMENT_ENTRY" || e.entry_type === "settlement_voucher" || (typeof eAny.type === "string" && eAny.type.startsWith("SETTLEMENT"))));

      let approvedByName = "";
      if (isRowApproved) {
        const approver =
          e.approved_by ||
          eAny.approved_by ||
          eAny.settled_by ||
          eAny.disbursed_by ||
          eAny.refunded_by ||
          (e.actor_name && !["Self", "Executive", "—", "-"].includes(e.actor_name) ? e.actor_name : null);

        if (approver) {
          if (typeof approver === "object") {
            approvedByName = approver.name || approver.email || "";
          } else if (typeof approver === "string") {
            if (/^[0-9a-fA-F]{24}$/.test(approver)) {
              approvedByName = e.actor_name && !["Self", "Executive", "—", "-"].includes(e.actor_name) ? e.actor_name : "";
            } else {
              approvedByName = approver;
            }
          }
        }
        if (
          !approvedByName &&
          (e.entry_type === "expense_approved" || eAny.type === "EXPENSE_APPROVED" || e.entry_type === "advance_approved" || eAny.type === "ADVANCE_APPROVED")
        ) {
          approvedByName = e.actor_name || "Manager";
        }
      }

      const netPos = Number(e.running_net_position || 0);
      let netPosStr = "0.00";
      if (netPos < 0) {
        netPosStr = `${Math.abs(netPos).toFixed(2)} (Due Co)`;
      } else if (netPos > 0) {
        netPosStr = `${netPos.toFixed(2)} (Due Empl)`;
      }

      const rawAmt = Number(e.amount ?? (eAny.debit > 0 ? eAny.debit : eAny.credit) ?? 0);
      const isAdvance = e.entry_type?.startsWith("advance") || (typeof eAny.type === "string" && eAny.type.startsWith("ADVANCE"));
      const isCreditEntry = (eAny.credit || 0) > 0 || e.entry_type === "expense_approved" || eAny.type === "EXPENSE_APPROVED";

      let claimedVal: number | null = null;
      let sanctionedVal: number = rawAmt;

      if (isAdvance) {
        claimedVal = eAny.requested_amount != null ? Number(eAny.requested_amount) : Number(rawAmt);
        sanctionedVal = eAny.approved_amount != null ? Number(eAny.approved_amount) : Number(rawAmt);
      } else if (isCreditEntry || e.entry_type?.startsWith("expense") || (typeof eAny.type === "string" && eAny.type.startsWith("EXPENSE"))) {
        claimedVal = eAny.claimed_amount != null ? Number(eAny.claimed_amount) : Number(rawAmt);
        sanctionedVal = eAny.approved_amount != null ? Number(eAny.approved_amount) : Number(rawAmt);
      }

      return {
        rowNum: globalIdx,
        rawDate: e.date,
        date: hasTimeComponent(e.date)
          ? `${formatPlanDate(e.date)}\n${formatTimeWithSeconds(e.date)}`
          : formatPlanDate(e.date),
        ref: e.reference || eAny.reference_number || "—",
        type: typeLabel,
        particulars: particulars || "—",
        approvedBy: approvedByName,
        paymentInfo: paymentInfo || "—",
        status: statusLabel,
        claimedAmt: claimedVal,
        sanctionedAmt: sanctionedVal,
        advBal: Number(e.running_advance_balance || 0),
        claimsRec: Number(e.running_claim_receivable || 0),
        runningNet: netPos,
        runningNetStr: netPosStr,
      };
    });

    const totalSanctioned = rows.reduce((s, r) => s + (r.sanctionedAmt || 0), 0);
    const totalClaimed = rows.reduce((s, r) => s + (r.claimedAmt || 0), 0);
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
        latestAdvBal,
        latestClaimsRec,
        latestNetPos,
        finalNetStr,
      },
    };
  }

  async function handleDownloadPdf() {
    if (downloadingPdf) return;
    if (!hasFiltered) {
      toast.info("Please apply a date filter to query transactions before exporting.");
      return;
    }
    try {
      setDownloadingPdf(true);

      const activeFilterPanel: Array<{ label: string; value: string }> = [
        {
          label: "Executive",
          value: currentUserName,
        },
        {
          label: "Transaction Filter",
          value:
            typeFilter === "all"
              ? "All Transactions"
              : typeFilter === "advance"
                ? "Tour Advances & Refunds"
                : typeFilter === "expense"
                  ? "Expense Claims"
                  : "Settlement Vouchers & Payments",
        },
        {
          label: "Date Range",
          value:
            appliedFromDate && appliedToDate
              ? `${formatPlanDate(appliedFromDate)} to ${formatPlanDate(appliedToDate)}`
              : appliedFromDate
                ? `From ${formatPlanDate(appliedFromDate)}`
                : appliedToDate
                  ? `Up to ${formatPlanDate(appliedToDate)}`
                  : "All Filtered Records",
        },
      ];

      const allSummary = (allTimePassbook as any)?.summary || {};
      const advGiven =
        allSummary?.total_advances_received ??
        allSummary?.total_advances_approved ??
        (allTimePassbook as any)?.total_advances_received ??
        0;
      const advRefunded = Number(
        allSummary?.total_advances_refunded ??
        (allTimePassbook as any)?.total_advances_refunded ??
        0
      );
      const advanceSubtext = [
        `Given: ${formatCurrencyForPdf(advGiven)}`,
        advRefunded > 0 ? `• Refunded: ${formatCurrencyForPdf(advRefunded)}` : "",
      ]
        .filter(Boolean)
        .join(" ");

      const totalPaidCompany = Number(
        allSummary?.total_treasury_payouts ??
        (allTimePassbook as any)?.total_treasury_payouts ??
        ((allSummary?.total_payment_entries_amount || 0) + (allSummary?.total_direct_payouts_amount || 0))
      );
      const directPaymentsAmt = Number(
        allSummary?.total_payment_entries_amount ??
        (allTimePassbook as any)?.total_payment_entries_amount ??
        0
      );
      const directPayoutsAmt = Number(
        allSummary?.total_direct_payouts_amount ??
        (allTimePassbook as any)?.total_direct_payouts_amount ??
        0
      );
      const paymentsSubtext =
        directPaymentsAmt > 0
          ? `Direct: ${formatCurrencyForPdf(directPaymentsAmt)}`
          : directPayoutsAmt > 0
            ? `Reimb: ${formatCurrencyForPdf(directPayoutsAmt)}`
            : "Direct payments & payouts";

      const totalClaimedAmt = Number(
        allSummary?.total_claims_submitted_amount ??
        (allTimePassbook as any)?.submitted_claim_amount ??
        0
      );
      const totalClaimedCount =
        allSummary?.total_claims_submitted_count ??
        (allTimePassbook?.claims?.length || 0);

      const totalApprovedAmt = Number(
        allSummary?.total_claims_approved_amount ??
        (allTimePassbook as any)?.approved_claim_amount ??
        0
      );
      const totalApprovedCount =
        allSummary?.total_claims_approved_count ??
        (allTimePassbook?.approved_claims?.length || 0);
      const totalDisallowedAmt = Number(
        allSummary?.total_claims_disallowed_amount ??
        (allTimePassbook as any)?.disallowed_claim_amount ??
        0
      );
      const approvedSubtext = [
        `${totalApprovedCount} Claims`,
        totalDisallowedAmt > 0 ? `• Cut: -${formatCurrencyForPdf(totalDisallowedAmt)}` : "",
      ]
        .filter(Boolean)
        .join(" ");

      const decidedBase = allSummary?.total_claims_approved_claimed_amount;
      const sanctionRateStr = decidedBase
        ? `${Math.round((totalApprovedAmt / decidedBase) * 100)}% Sanction Rate on Decided Claims`
        : "100% Sanction Rate on Decided Claims";

      const netPosLabel =
        netPosition > 0
          ? "Company Payable"
          : netPosition < 0
            ? "Executive Payable"
            : "Balanced";

      const activeMetadata: Array<{ label: string; value: string; subtext?: string }> = [
        {
          label: "Net Running Position",
          value: formatCurrencyForPdf(Math.abs(netPosition)),
          subtext: allSummary?.position || netPosLabel,
        },
        {
          label: "Advances in Hand",
          value: formatCurrencyForPdf(advanceBal),
          subtext: advanceSubtext,
        },
        {
          label: "Paid by Company",
          value: formatCurrencyForPdf(totalPaidCompany),
          subtext: paymentsSubtext,
        },
        {
          label: "Claimed Amount",
          value: formatCurrencyForPdf(totalClaimedAmt),
          subtext: `${totalClaimedCount} Total Claims Submitted`,
        },
        {
          label: "Approved / Sanctioned",
          value: formatCurrencyForPdf(totalApprovedAmt),
          subtext: approvedSubtext,
        },
        {
          label: "Claims Variance / Cut",
          value: totalDisallowedAmt > 0 ? `-${formatCurrencyForPdf(totalDisallowedAmt)}` : "Rs. 0.00",
          subtext: sanctionRateStr,
        },
        {
          label: "Unapproved Claims",
          value: formatCurrencyForPdf(unapprovedClaimsAmt),
          subtext: `Pending Sanction: ${unapprovedClaimsCount} claim(s)`,
        },
      ];

      const columns: PdfReportColumn[] = [
        { key: "rowNum", label: "#", width: 0.35, align: "center" },
        { key: "date", label: "Date & Time", width: 1.15, align: "center" },
        { key: "ref", label: "Reference", width: 1.1, align: "left" },
        { key: "type", label: "Type / Category", width: 1.3, align: "left" },
        { key: "particulars", label: "Particulars & Description", width: 2.1, align: "left" },
        { key: "approvedBy", label: "Approved By", width: 1.0, align: "left" },
        { key: "paymentInfo", label: "Payment / UTR", width: 1.0, align: "left" },
        { key: "status", label: "Status", width: 0.75, align: "center" },
        { key: "claimedAmt", label: "Claimed (INR)", width: 1.0, align: "right" },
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
        approvedBy: r.approvedBy,
        paymentInfo: r.paymentInfo,
        status: r.status,
        claimedAmt: r.claimedAmt != null ? formatAmountForPdf(r.claimedAmt) : "—",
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
        particulars: `Total entries: ${entries.length}`,
        approvedBy: "",
        paymentInfo: "",
        status: "",
        claimedAmt: formatAmountForPdf(totals.totalClaimed),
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
        subtitle: `Statement of Account & Claims Ledger for ${currentUserName}`,
        downloadedBy: currentUserName,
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

      toast.success("Passbook statement downloaded on company letterhead");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to generate PDF";
      toast.error(msg);
    } finally {
      setDownloadingPdf(false);
    }
  }

  function handleDownloadExcel() {
    if (!hasFiltered) {
      toast.info("Please apply a date filter to query transactions before exporting.");
      return;
    }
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
        { key: "approvedBy", label: "Approved By" },
        { key: "paymentInfo", label: "Payment Mode / UTR" },
        { key: "status", label: "Status" },
        { key: "claimedAmt", label: "Claimed / Requested (₹)" },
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
        approvedBy: r.approvedBy,
        paymentInfo: r.paymentInfo,
        status: r.status,
        claimedAmt: r.claimedAmt != null ? r.claimedAmt : "—",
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
        particulars: `Total entries: ${entries.length}`,
        approvedBy: "",
        paymentInfo: "",
        status: "",
        claimedAmt: totals.totalClaimed,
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
    if (!hasFiltered) {
      toast.info("Please apply a date filter to query transactions before exporting.");
      return;
    }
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
        "Approved By",
        "Payment Mode / UTR",
        "Status",
        "Claimed / Requested (₹)",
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
          r.approvedBy ? `"${r.approvedBy.replace(/"/g, '""')}"` : "",
          `"${r.paymentInfo.replace(/"/g, '""')}"`,
          r.status,
          r.claimedAmt != null ? r.claimedAmt : "—",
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
        `"CLOSING TOTALS (${entries.length} entries)"`,
        "",
        "",
        "",
        "",
        totals.totalClaimed,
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
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-end bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
        <div className="w-full max-w-2xl h-full bg-card border-l border-border shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-right duration-300">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-border px-6 py-4 bg-surface-muted/50">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="rounded-xl bg-purple-600/10 p-2 text-purple-600 dark:text-purple-400 shrink-0">
                <BookOpen className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-bold text-foreground truncate">Passbook & Ledger</h2>
                  {executiveOptions.length > 0 && (
                    <select
                      value={activeUserId}
                      onChange={(e) => handleSwitchUser(e.target.value)}
                      className="rounded-lg border border-border bg-card px-2 py-0.5 text-xs font-semibold text-foreground outline-none focus:border-primary max-w-[200px]"
                    >
                      {executiveOptions.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                <p className="text-xs text-muted truncate">
                  {currentUserName} • Financial timeline & running balances
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={downloadingPdf || isLoading}
                className="rounded-lg p-2 text-muted hover:bg-surface-muted hover:text-foreground transition cursor-pointer disabled:opacity-50"
                title="Download Passbook PDF Statement (Company Letterhead)"
              >
                {downloadingPdf ? (
                  <RefreshCw className="h-4 w-4 animate-spin text-primary" />
                ) : (
                  <Download className="h-4 w-4 text-primary" />
                )}
              </button>
              <button
                type="button"
                onClick={handleDownloadExcel}
                disabled={downloadingExcel || isLoading}
                className="rounded-lg p-2 text-muted hover:bg-surface-muted hover:text-foreground transition cursor-pointer disabled:opacity-50"
                title="Export Ledger to Excel (.xlsx)"
              >
                {downloadingExcel ? (
                  <RefreshCw className="h-4 w-4 animate-spin text-emerald-600" />
                ) : (
                  <FileSpreadsheet className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                )}
              </button>
              <button
                type="button"
                onClick={handleDownloadCsv}
                disabled={downloadingCsv || isLoading}
                className="rounded-lg p-2 text-muted hover:bg-surface-muted hover:text-foreground transition cursor-pointer disabled:opacity-50"
                title="Export Ledger to CSV"
              >
                {downloadingCsv ? (
                  <RefreshCw className="h-4 w-4 animate-spin text-muted" />
                ) : (
                  <FileText className="h-4 w-4" />
                )}
              </button>
              <button
                type="button"
                onClick={handlePrint}
                className="rounded-lg p-2 text-muted hover:bg-surface-muted hover:text-foreground transition cursor-pointer"
                title="Print Ledger"
              >
                <Printer className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-2 text-muted hover:bg-surface-muted hover:text-foreground transition cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Balance Status Cards (Always Showing All-Time Data) */}
          <div className="grid grid-cols-3 gap-3 p-4 bg-surface-muted/30 border-b border-border text-center">
            <div className="p-2.5 rounded-xl bg-card border border-border">
              <span className="text-[10px] uppercase font-bold text-purple-600 dark:text-purple-400">
                Advance in Hand
              </span>
              <div className="text-sm font-extrabold text-foreground mt-0.5">
                {isAllTimeLoading ? "…" : formatCurrency(advanceBal)}
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-card border border-border">
              <span className="text-[10px] uppercase font-bold text-amber-600 dark:text-amber-400">
                Unapproved Claims
              </span>
              <div className="text-sm font-extrabold text-foreground mt-0.5">
                {isAllTimeLoading ? "…" : formatCurrency(unapprovedClaimsAmt)}
              </div>
              <span className="text-[9px] text-muted block">
                {`(${unapprovedClaimsCount} pending)`}
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-card border border-border">
              <span className="text-[10px] uppercase font-bold text-muted">
                Net Balance Position
              </span>
              <div
                className={`text-sm font-extrabold mt-0.5 ${netPosition < 0
                  ? "text-rose-600 dark:text-rose-400"
                  : netPosition > 0
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-foreground"
                  }`}
              >
                {isAllTimeLoading
                  ? "…"
                  : `${formatCurrency(Math.abs(netPosition))} ${netPosition < 0
                    ? "(Due Co.)"
                    : netPosition > 0
                      ? "(Due Empl)"
                      : ""
                  }`}
              </div>
            </div>
          </div>

          {/* Quick Action: Record Refund when employee has advance balance */}
          {isFinanceMode && advanceBal > 0 && hasFiltered && (
            <div className="px-4 py-2 bg-purple-500/5 border-b border-border flex items-center justify-between text-xs">
              <span className="text-muted">
                Executive has advance balance of <span className="font-bold text-foreground">{formatCurrency(advanceBal)}</span>
              </span>
              <button
                type="button"
                onClick={() => setRefundModalOpen(true)}
                className="inline-flex items-center gap-1 rounded-lg bg-purple-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-purple-700 active:scale-95 transition cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Record Refund</span>
              </button>
            </div>
          )}

          {/* Filter Controls: Date & Type */}
          <div className="flex flex-col gap-2 px-6 py-2.5 bg-surface-muted/10 border-b border-border text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              {/* Type Filter Tabs */}
              <div className="flex items-center gap-1 rounded-lg border border-border bg-card p-0.5 overflow-x-auto scrollbar-none">
                <button
                  type="button"
                  onClick={() => setTypeFilter("all")}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer whitespace-nowrap ${typeFilter === "all"
                    ? "bg-primary text-primary-foreground font-bold"
                    : "text-muted hover:text-foreground"
                    }`}
                >
                  All ({hasFiltered ? rawEntries.length : 0})
                </button>
                <button
                  type="button"
                  onClick={() => setTypeFilter("advance")}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer whitespace-nowrap ${typeFilter === "advance"
                    ? "bg-purple-600 text-white font-bold"
                    : "text-muted hover:text-foreground"
                    }`}
                >
                  Advances
                </button>
                <button
                  type="button"
                  onClick={() => setTypeFilter("expense")}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer whitespace-nowrap ${typeFilter === "expense"
                    ? "bg-sky-600 text-white font-bold"
                    : "text-muted hover:text-foreground"
                    }`}
                >
                  Claims
                </button>
                <button
                  type="button"
                  onClick={() => setTypeFilter("settlement")}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer whitespace-nowrap ${typeFilter === "settlement"
                    ? "bg-emerald-600 text-white font-bold"
                    : "text-muted hover:text-foreground"
                    }`}
                >
                  Settlements
                </button>
              </div>

              {/* Quick Export Shortcuts on Tabs Panel */}
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  disabled={downloadingPdf || isLoading || !hasFiltered}
                  className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2 py-1 text-[11px] font-bold text-foreground hover:bg-surface-muted active:scale-95 transition cursor-pointer disabled:opacity-50"
                  title="Download Statement PDF with Letterhead"
                >
                  {downloadingPdf ? (
                    <RefreshCw className="h-3 w-3 animate-spin text-primary" />
                  ) : (
                    <Download className="h-3 w-3 text-primary" />
                  )}
                  <span>PDF</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadExcel}
                  disabled={downloadingExcel || isLoading || !hasFiltered}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/20 active:scale-95 transition cursor-pointer disabled:opacity-50"
                  title="Export to Excel (.xlsx)"
                >
                  {downloadingExcel ? (
                    <RefreshCw className="h-3 w-3 animate-spin text-emerald-600" />
                  ) : (
                    <FileSpreadsheet className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                  )}
                  <span>Excel</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadCsv}
                  disabled={downloadingCsv || isLoading || !hasFiltered}
                  className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2 py-1 text-[11px] font-bold text-foreground hover:bg-surface-muted active:scale-95 transition cursor-pointer disabled:opacity-50"
                  title="Export to CSV"
                >
                  {downloadingCsv ? (
                    <RefreshCw className="h-3 w-3 animate-spin text-muted" />
                  ) : (
                    <FileText className="h-3 w-3 text-muted" />
                  )}
                  <span>CSV</span>
                </button>
              </div>
            </div>

            {/* Date Filter Bar */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <Calendar className="h-3.5 w-3.5 text-muted shrink-0" />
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
              {(hasFiltered || fromDate || toDate || typeFilter !== "all") && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="rounded-lg px-2 py-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {/* Ledger Entries List */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {hasFiltered && entries.length > 0 && (
              /* Table-level Toolbar with Downloads */
              <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-border bg-card">
                <span className="text-xs font-bold text-foreground">
                  Ledger Statement ({entries.length} {entries.length === 1 ? "entry" : "entries"})
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleDownloadPdf}
                    disabled={downloadingPdf || isLoading}
                    className="inline-flex items-center gap-1 rounded-lg border border-primary/30 bg-primary/10 px-2 py-1 text-[11px] font-bold text-primary hover:bg-primary/20 active:scale-95 transition cursor-pointer disabled:opacity-50"
                    title="Download Statement PDF with Letterhead"
                  >
                    {downloadingPdf ? (
                      <RefreshCw className="h-3 w-3 animate-spin text-primary" />
                    ) : (
                      <Download className="h-3 w-3 text-primary" />
                    )}
                    <span>PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadExcel}
                    disabled={downloadingExcel || isLoading}
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/20 active:scale-95 transition cursor-pointer disabled:opacity-50"
                    title="Export to Excel (.xlsx)"
                  >
                    {downloadingExcel ? (
                      <RefreshCw className="h-3 w-3 animate-spin text-emerald-600" />
                    ) : (
                      <FileSpreadsheet className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                    )}
                    <span>Excel</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadCsv}
                    disabled={downloadingCsv || isLoading}
                    className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface-muted px-2 py-1 text-[11px] font-bold text-foreground hover:bg-card active:scale-95 transition cursor-pointer disabled:opacity-50"
                    title="Export to CSV"
                  >
                    {downloadingCsv ? (
                      <RefreshCw className="h-3 w-3 animate-spin text-muted" />
                    ) : (
                      <FileText className="h-3 w-3 text-muted" />
                    )}
                    <span>CSV</span>
                  </button>
                </div>
              </div>
            )}
            {!hasFiltered ? (
              <div className="p-8 text-center space-y-3 bg-surface-muted/20 rounded-2xl border border-dashed border-border m-2">
                <div className="mx-auto w-12 h-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary">
                  <Calendar className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-foreground">Select Date Filter to View Passbook</h3>
                  <p className="text-xs text-muted mt-1 max-w-sm mx-auto">
                    No data is queried yet for {currentUserName}. Select a date range (click <span className="font-semibold text-foreground">"This Month"</span> or choose dates) and click <span className="font-semibold text-foreground">"Filter"</span> to load transactions.
                  </p>
                </div>
                <div className="pt-2 flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={handleApplyThisMonth}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary-hover active:scale-95 transition shadow-2xs cursor-pointer"
                  >
                    <Calendar className="h-3.5 w-3.5" />
                    <span>View This Month</span>
                  </button>
                </div>
              </div>
            ) : isLoading ? (
              <div className="p-8 text-center text-xs text-muted">Loading ledger transactions…</div>
            ) : rawEntries.length === 0 ? (
              <div className="p-8 text-center space-y-3 bg-surface-muted/20 rounded-2xl border border-dashed border-border m-2">
                <div className="mx-auto w-12 h-12 rounded-2xl bg-purple-500/10 flex items-center justify-center text-purple-600 dark:text-purple-400">
                  <BookOpen className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-foreground">No Passbook Transactions Found</h3>
                  <p className="text-xs text-muted mt-1 max-w-sm mx-auto">
                    {currentUserName} has no disbursed tour advances, approved expense claims, or settlement vouchers recorded for the selected period.
                  </p>
                </div>

                {/* Quick switch to active team members */}
                {executiveOptions.length > 1 && (
                  <div className="pt-2">
                    <span className="text-[11px] font-semibold text-muted block mb-2">
                      Switch to view active team members:
                    </span>
                    <div className="flex flex-wrap items-center justify-center gap-1.5">
                      {executiveOptions
                        .filter((opt) => opt.id !== activeUserId)
                        .slice(0, 5)
                        .map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => handleSwitchUser(opt.id)}
                            className="rounded-lg border border-border bg-card px-2.5 py-1 text-xs font-semibold text-foreground hover:border-primary hover:text-primary transition cursor-pointer"
                          >
                            {opt.name}
                          </button>
                        ))}
                    </div>
                  </div>
                )}
              </div>
            ) : entries.length === 0 ? (
              <div className="p-8 text-center text-xs text-muted">
                No entries match the selected category or date filter.
              </div>
            ) : (
              entries.map((entry) => {
                const eAny = entry as any;
                const isAdvanceDisburse = entry.entry_type === "advance_disbursement" || eAny.type === "ADVANCE_DISBURSED";
                const isAdvanceApproved = entry.entry_type === "advance_approved" || eAny.type === "ADVANCE_APPROVED";
                const isAdvanceRefund = entry.entry_type === "advance_refund" || eAny.type === "ADVANCE_REFUND";
                const isExpenseApproved = entry.entry_type === "expense_approved" || eAny.type === "EXPENSE_APPROVED";
                const isExpenseSubmitted = entry.entry_type === "expense_submitted" || eAny.type === "EXPENSE_SUBMITTED";
                const isExpenseDraft = entry.entry_type === "expense_draft" || eAny.type === "EXPENSE_DRAFT";
                const isExpenseRejected = entry.entry_type === "expense_rejected" || eAny.type === "EXPENSE_REJECTED";
                const isSettlement = entry.entry_type === "settlement_voucher" || entry.entry_type === "payment_entry" || eAny.type === "PAYMENT_ENTRY" || (typeof eAny.type === "string" && eAny.type.startsWith("SETTLEMENT"));

                const itemTitle = entry.title || eAny.description || eAny.category || (isAdvanceRefund ? "Tour Advance Refund" : isAdvanceDisburse ? "Tour Advance Disbursed" : isExpenseDraft ? "Draft Claim" : isExpenseSubmitted ? "Submitted Claim" : isExpenseRejected ? "Rejected Claim" : "Ledger Entry");
                const itemRef = entry.reference || eAny.reference_number || "—";
                const itemAmount = entry.amount ?? (eAny.debit > 0 ? eAny.debit : eAny.credit) ?? 0;
                const isItemExp =
                  entry.entry_type?.startsWith("expense_") ||
                  eAny.type?.startsWith("EXPENSE_") ||
                  entry.claim_status != null;
                const isItemAdv =
                  entry.entry_type?.startsWith("advance_") ||
                  eAny.type?.startsWith("ADVANCE_") ||
                  entry.advance_status != null;

                const isItemApproved =
                  isExpenseApproved ||
                  isAdvanceApproved ||
                  isAdvanceDisburse ||
                  entry.claim_status === "approved" ||
                  entry.advance_status === "approved" ||
                  entry.advance_status === "disbursed" ||
                  (!isItemExp && !isItemAdv && isSettlement);

                const itemActor = isItemApproved
                  ? (typeof eAny.approved_by === "object" ? eAny.approved_by?.name : undefined) ||
                  (typeof eAny.disbursed_by === "object" ? eAny.disbursed_by?.name : undefined) ||
                  (typeof eAny.settled_by === "object" ? eAny.settled_by?.name : undefined) ||
                  (typeof eAny.refunded_by === "object" ? eAny.refunded_by?.name : undefined) ||
                  (entry.actor_name && !["Self", "Executive", "—", "-"].includes(entry.actor_name) ? entry.actor_name : undefined) ||
                  (isExpenseApproved || isAdvanceApproved ? "Manager" : undefined)
                  : undefined;

                return (
                  <div
                    key={entry.id}
                    className="rounded-xl border border-border bg-card p-3.5 shadow-2xs hover:shadow-xs transition space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div
                          className={`rounded-lg p-2 ${isAdvanceDisburse
                            ? "bg-purple-500/10 text-purple-600 dark:text-purple-400"
                            : isAdvanceRefund
                              ? "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                              : isExpenseApproved
                                ? "bg-sky-500/10 text-sky-600 dark:text-sky-400"
                                : isExpenseSubmitted
                                  ? "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                                  : isExpenseDraft
                                    ? "bg-slate-500/10 text-slate-600 dark:text-slate-400"
                                    : isExpenseRejected
                                      ? "bg-rose-500/10 text-rose-600 dark:text-rose-400"
                                      : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                            }`}
                        >
                          {isAdvanceDisburse ? (
                            <Wallet className="h-4 w-4" />
                          ) : isAdvanceRefund ? (
                            <RotateCcw className="h-4 w-4" />
                          ) : isExpenseApproved ? (
                            <Receipt className="h-4 w-4" />
                          ) : isExpenseSubmitted ? (
                            <Clock className="h-4 w-4" />
                          ) : isExpenseDraft ? (
                            <Receipt className="h-4 w-4" />
                          ) : isExpenseRejected ? (
                            <AlertTriangle className="h-4 w-4" />
                          ) : (
                            <FileCheck className="h-4 w-4" />
                          )}
                        </div>
                        <div>
                          <div className="text-xs font-bold text-foreground">{itemTitle}</div>
                          <div className="text-[11px] text-muted flex items-center gap-1.5 mt-0.5">
                            <span>{formatPlanDate(entry.date)}</span>
                            {hasTimeComponent(entry.date) && (
                              <span className="font-mono text-[10px]">
                                {formatTimeWithSeconds(entry.date)}
                              </span>
                            )}
                            <span>•</span>
                            <span className="font-mono text-foreground">{itemRef}</span>
                          </div>
                        </div>
                      </div>

                      <div className="text-right">
                        <div className="text-xs font-extrabold text-foreground">
                          {formatCurrency(itemAmount)}
                        </div>
                        {eAny.authorized_amount != null && (
                          <div className="text-[10px] text-indigo-600 dark:text-indigo-400 font-medium">
                            Auth: {formatCurrency(eAny.authorized_amount)}
                            {eAny.authorized_by && typeof eAny.authorized_by === "object" && eAny.authorized_by.name ? (
                              <span className="text-muted ml-1">by {eAny.authorized_by.name}</span>
                            ) : null}
                          </div>
                        )}
                        {eAny.claimed_amount != null && eAny.approved_amount != null && eAny.claimed_amount > eAny.approved_amount && (
                          <div className="text-[10px] text-muted">
                            Claimed: <s>{formatCurrency(eAny.claimed_amount)}</s>{" "}
                            <span className="text-rose-500 font-semibold">(-{formatCurrency(eAny.claimed_amount - eAny.approved_amount)})</span>
                          </div>
                        )}
                        {isAdvanceDisburse && eAny.requested_amount != null && eAny.approved_amount != null && eAny.requested_amount !== eAny.approved_amount && (
                          <div className="text-[10px] text-muted">
                            Req: <s>{formatCurrency(eAny.requested_amount)}</s>{" "}
                            <span className="text-emerald-600 dark:text-emerald-400 font-semibold">Appr: {formatCurrency(eAny.approved_amount)}</span>
                          </div>
                        )}
                        {eAny.is_amended && (
                          <span className="inline-block px-1.5 py-0.2 rounded text-[9px] font-bold bg-amber-500/10 text-amber-600 border border-amber-500/20">
                            Amended
                          </span>
                        )}
                        {itemActor && (
                          <div className="text-[10px] text-muted">by {itemActor}</div>
                        )}
                      </div>
                    </div>

                    {/* Transaction breakdown & running balances */}
                    <div className="rounded-lg bg-surface-muted/50 p-2 text-[11px] space-y-1">
                      {entry.details && <div className="text-muted">{entry.details}</div>}
                      {entry.payment_method && (
                        <div className="text-muted">
                          Mode: <span className="font-semibold text-foreground uppercase">{entry.payment_method}</span>
                          {entry.transaction_reference && ` • Ref: ${entry.transaction_reference}`}
                        </div>
                      )}

                      {/* Attachments if available */}
                      {((entry.attachment_details && entry.attachment_details.length > 0) ||
                        (entry.attachments && entry.attachments.length > 0)) && (
                          <div className="pt-1.5 border-t border-border/40">
                            <ExpenseAttachmentList
                              attachments={entry.attachment_details || []}
                              attachmentIds={entry.attachments || []}
                              onPreview={openPreview}
                              onDownload={downloadFile}
                            />
                          </div>
                        )}

                      <div className="flex items-center justify-between pt-1 border-t border-border/50 text-[10px]">
                        <span className="text-muted">
                          Advance Bal: <strong>{formatCurrency(entry.running_advance_balance)}</strong>
                        </span>
                        <span className="text-muted">
                          Claim Rec: <strong>{formatCurrency(entry.running_claim_receivable)}</strong>
                        </span>
                        <span className="font-semibold text-foreground">
                          Net: {formatCurrency(Math.abs(entry.running_net_position))}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      <FilePreviewModal
        doc={previewDoc}
        blobUrl={previewBlobUrl}
        loading={previewLoading}
        onClose={closePreview}
        onDownload={downloadFile}
      />

      {isFinanceMode && refundModalOpen && (
        <AdvanceRefundModal
          open={refundModalOpen}
          user={{
            _id: activeUserId,
            name: currentUserName,
            email: passbookData?.sales_user?.email,
          }}
          userOptions={executiveOptions.length > 0 ? executiveOptions : [{ id: activeUserId, name: currentUserName }]}
          sessionToken={sessionToken}
          onClose={() => setRefundModalOpen(false)}
          onSuccess={() => {
            setRefundModalOpen(false);
            refetch();
          }}
        />
      )}
    </>
  );
}

