"use client";

import React, { useState, useMemo, useEffect, useRef } from "react";
import Link from "next/link";
import {
  Search,
  RefreshCw,
  Wallet,
  BookOpen,
  FileCheck,
  ArrowUpRight,
  ArrowDownRight,
  Scale,
  Users,
  Zap,
  ArrowRight,
  RotateCcw,
  Download,
  Banknote,
  Calendar,
  Filter,
  FileSpreadsheet,
  FileText,
} from "lucide-react";
import { useGetExecutiveBalancesQuery } from "@/store/api/workPlannerApiSlice";
import { formatCurrency } from "@/components/expensePortal/shared/workPlanUtils";
import { canSettleForUser } from "@/components/expensePortal/shared/expensePermissions";
import { usePdfCompanyLetterhead } from "@/components/expensePortal/shared/pdfCompanyLetterhead";
import {
  downloadPdfReport,
  formatAmountForPdf,
  formatCurrencyForPdf,
  type PdfReportColumn,
  type PdfReportRow,
} from "@/components/expensePortal/finance/reports/exportPdfReport";
import { downloadExcelReport } from "@/components/expensePortal/finance/reports/exportExcelReport";
import { getCurrentMonthRange } from "@/components/expensePortal/shared/dateRangeHelpers";
import { toast } from "sonner";
import type { AuthUser, ExecutiveBalanceItem } from "@/types/workPlanner";
import type { ExecutiveTotals } from "@/types/expense";

interface ExpenseBalancesTabProps {
  currentUser: AuthUser | null | undefined;
  ownershipScope: "mine" | "team";
  selectedExecutive: string;
  setSelectedExecutive: (id: string) => void;
  executiveOptions: Array<{ id: string; name: string }>;
  elevatedOnly?: boolean;
  onTotalsChange?: (totals: ExecutiveTotals) => void;
  dateFrom?: string;
  setDateFrom?: (d: string) => void;
  dateTo?: string;
  setDateTo?: (d: string) => void;
  isFilterApplied?: boolean;
  setIsFilterApplied?: (b: boolean) => void;
  onOpenLedger: (userId: string, userName: string) => void;
  onOpenPaymentModal?: (user: { _id: string; name: string; email?: string }) => void;
  onOpenRefundModal?: (user: { _id: string; name: string; email?: string }) => void;
}

export function ExpenseBalancesTab({
  currentUser,
  ownershipScope,
  selectedExecutive,
  setSelectedExecutive,
  executiveOptions,
  elevatedOnly = false,
  onTotalsChange,
  dateFrom: propDateFrom,
  setDateFrom: propSetDateFrom,
  dateTo: propDateTo,
  setDateTo: propSetDateTo,
  isFilterApplied: propIsFilterApplied,
  setIsFilterApplied: propSetIsFilterApplied,
  onOpenLedger,
  onOpenPaymentModal,
  onOpenRefundModal,
}: ExpenseBalancesTabProps) {
  const [internalFilterApplied, setInternalFilterApplied] = useState<boolean>(true);
  const isFilterApplied =
    propIsFilterApplied !== undefined
      ? propIsFilterApplied
      : internalFilterApplied;
  const setIsFilterApplied = propSetIsFilterApplied || setInternalFilterApplied;

  const [localDateFrom, setLocalDateFrom] = useState<string>(propDateFrom || "");
  const [localDateTo, setLocalDateTo] = useState<string>(propDateTo || "");

  const [searchQuery, setSearchQuery] = useState<string>("");
  const [currentPage, setCurrentPage] = useState<number>(1);

  const currentMonthRange = useMemo(() => getCurrentMonthRange(), []);
  const isCurrentMonthActive = Boolean(
    localDateFrom &&
    localDateTo &&
    localDateFrom === currentMonthRange.from &&
    localDateTo === currentMonthRange.to
  );

  const queryParams = useMemo(() => {
    const p: Record<string, string | number | boolean | undefined> = {
      page: currentPage,
      limit: 100,
    };
    if (elevatedOnly) p.elevated = "true";
    if (selectedExecutive && selectedExecutive !== "all") p.user_id = selectedExecutive;
    if (!elevatedOnly && localDateFrom) p.from_date = localDateFrom;
    if (!elevatedOnly && localDateTo) p.to_date = localDateTo;
    return p;
  }, [currentPage, selectedExecutive, localDateFrom, localDateTo, elevatedOnly]);

  const { data: balancesRes, isLoading, refetch } = useGetExecutiveBalancesQuery(queryParams, {
    skip: !isFilterApplied,
  });

  const balances = useMemo(() => balancesRes?.data || [], [balancesRes?.data]);
  const total = balancesRes?.total || 0;
  const pages = (balancesRes as any)?.pages || 1;

  const availableExecutiveOptions = useMemo(() => {
    if (!elevatedOnly) return executiveOptions;
    if (balances.length === 0) return executiveOptions;
    const balanceUserIds = new Set(balances.map((b) => String(b.sales_user?._id)));
    const matching = executiveOptions.filter((e) => balanceUserIds.has(e.id));
    return matching.length > 0 ? matching : executiveOptions;
  }, [executiveOptions, elevatedOnly, balances]);

  const filteredBalances = useMemo(() => {
    if (!isFilterApplied) return [];
    let list = balances;
    if (!searchQuery.trim()) return list;
    const q = searchQuery.toLowerCase();
    return list.filter((b) => {
      const name = (b.sales_user?.name || "").toLowerCase();
      const email = (b.sales_user?.email || "").toLowerCase();
      const dept = (b.sales_user?.department || "").toLowerCase();
      const role = String(b.sales_user?.role || "").toLowerCase();
      return name.includes(q) || email.includes(q) || dept.includes(q) || role.includes(q);
    });
  }, [balances, searchQuery, isFilterApplied]);

  // Keep a stable ref to onTotalsChange to avoid re-triggering effect when parent re-renders
  const onTotalsChangeRef = useRef(onTotalsChange);
  useEffect(() => {
    onTotalsChangeRef.current = onTotalsChange;
  }, [onTotalsChange]);

  // Aggregate comprehensive financial totals across filtered balances and notify parent
  const lastTotalsSigRef = useRef<string>("");
  useEffect(() => {
    const netPos = filteredBalances.reduce((acc, b) => acc + Number(b.net_position ?? b.net_balance ?? 0), 0);
    const activeAdvanceBalance = filteredBalances.reduce((acc, b) => acc + (b.active_advance_balance || 0), 0);
    const totalAdvancesGiven = filteredBalances.reduce((acc, b) => acc + (b.total_advances_disbursed || 0), 0);
    const totalAdvancesRefunded = filteredBalances.reduce((acc, b) => acc + (b.total_advances_refunded || 0), 0);

    const totalDirectPaymentEntries = filteredBalances.reduce(
      (acc, b) => acc + Number(b.total_direct_payment_entries ?? b.total_payment_entries ?? 0),
      0
    );
    const totalReimbursementsPaid = filteredBalances.reduce(
      (acc, b) => acc + (b.total_settled_claims_amount ?? b.total_settled_amount ?? 0),
      0
    );
    const totalPaidByCompany = totalDirectPaymentEntries + totalReimbursementsPaid;

    const totalClaimedAmount = filteredBalances.reduce(
      (acc, b) => acc + Number(b.total_claims_submitted_amount ?? 0),
      0
    );
    const totalClaimsCount = filteredBalances.reduce(
      (acc, b) => acc + Number(b.total_claims_submitted_count ?? 0),
      0
    );

    const totalApprovedAmount = filteredBalances.reduce(
      (acc, b) => acc + Number(b.total_claims_approved_amount ?? 0),
      0
    );
    const totalApprovedCount = filteredBalances.reduce(
      (acc, b) => acc + Number(b.total_claims_approved_count ?? 0),
      0
    );
    const totalApprovedClaimedAmount = filteredBalances.reduce(
      (acc, b) => acc + Number(b.total_claims_approved_claimed_amount ?? 0),
      0
    );
    const totalClaimsCut = filteredBalances.reduce(
      (acc, b) => acc + Number(b.total_claims_disallowed_amount ?? 0),
      0
    );

    const unapprovedClaimsAmount = filteredBalances.reduce(
      (acc, b) => acc + Number(b.unapproved_claims_amount ?? 0),
      0
    );
    const unapprovedClaimsCount = filteredBalances.reduce(
      (acc, b) => acc + Number(b.unapproved_claims_count ?? 0),
      0
    );

    const totals: ExecutiveTotals = {
      netPos,
      activeAdvanceBalance,
      totalAdvancesGiven,
      totalAdvancesRefunded,
      totalPaidByCompany,
      totalDirectPaymentEntries,
      totalReimbursementsPaid,
      totalClaimedAmount,
      totalClaimsCount,
      totalApprovedAmount,
      totalApprovedCount,
      totalClaimsCut,
      totalApprovedClaimedAmount,
      unapprovedClaimsAmount,
      unapprovedClaimsCount,
    };

    const sig = `${netPos}|${activeAdvanceBalance}|${totalAdvancesGiven}|${totalPaidByCompany}|${totalClaimedAmount}|${totalApprovedAmount}|${totalClaimsCut}|${unapprovedClaimsAmount}`;
    if (lastTotalsSigRef.current !== sig) {
      lastTotalsSigRef.current = sig;
      onTotalsChangeRef.current?.(totals);
    }
  }, [filteredBalances]);

  const hasActiveFilters = Boolean(
    (selectedExecutive && selectedExecutive !== "all") || searchQuery || (!elevatedOnly && (localDateFrom || localDateTo))
  );

  const letterhead = usePdfCompanyLetterhead();
  const [downloadingPdf, setDownloadingPdf] = useState<boolean>(false);
  const [downloadingExcel, setDownloadingExcel] = useState<boolean>(false);
  const [downloadingCsv, setDownloadingCsv] = useState<boolean>(false);

  function applyFilterWithDates(from?: string, to?: string) {
    const effFrom = from !== undefined ? from : localDateFrom;
    const effTo = to !== undefined ? to : localDateTo;
    if (propSetDateFrom) propSetDateFrom(effFrom);
    if (propSetDateTo) propSetDateTo(effTo);
    setIsFilterApplied(true);
    setCurrentPage(1);
  }

  async function handleDownloadBalancesPdf() {
    if (downloadingPdf) return;
    try {
      setDownloadingPdf(true);

      const activeFilterPanel: Array<{ label: string; value: string }> = [
        {
          label: "Scope",
          value: ownershipScope === "mine" ? "Personal Balances" : elevatedOnly ? "Team Balances" : "Global Enterprise Balances",
        },
        {
          label: "Team Member",
          value:
            selectedExecutive && selectedExecutive !== "all"
              ? executiveOptions.find((e) => e.id === selectedExecutive)?.name || selectedExecutive
              : "All Members",
        },
        {
          label: "Search Keyword",
          value: searchQuery.trim() ? `"${searchQuery}"` : "None",
        },
      ];

      const columns: PdfReportColumn[] = [
        { key: "rowNum", label: "#", width: 0.35, align: "center" },
        { key: "executive", label: elevatedOnly ? "Team Member" : "Name", width: 1.8, align: "left" },
        { key: "email", label: "Email / Department", width: 1.6, align: "left" },
        { key: "claimedAmount", label: "Claimed (INR)", width: 1.1, align: "right" },
        { key: "authorisedAmount", label: "Authorised (INR)", width: 1.1, align: "right" },
        { key: "approvedAmount", label: "Approved (INR)", width: 1.1, align: "right" },
        { key: "paidAmount", label: "Paid (INR)", width: 1.1, align: "right" },
        { key: "positionStatus", label: "Position Status", width: 1.1, align: "center" },
        { key: "netBalance", label: "Net Balance (INR)", width: 1.2, align: "right" },
      ];

      const rows: PdfReportRow[] = filteredBalances.map((b, idx) => {
        const netAmt = Math.abs(b.net_position ?? b.net_balance ?? 0);
        let statusLabel = "Balanced";
        if (b.position_status === "due_to_employee") statusLabel = "Company Payable";
        else if (b.position_status === "due_to_company") statusLabel = "User Owes Company";

        const paidAmt = Number(
          b.total_paid_amount !== undefined
            ? b.total_paid_amount
            : (Number(b.total_advances_disbursed || 0) - Number(b.total_advances_refunded || 0)) +
              Number(b.total_direct_payment_entries || b.total_payment_entries || 0)
        );

        return {
          rowNum: idx + 1,
          executive: b.sales_user?.name || "User",
          email: [b.sales_user?.email, b.sales_user?.department].filter(Boolean).join(" • ") || "—",
          claimedAmount: formatAmountForPdf(b.total_claims_submitted_amount || 0),
          authorisedAmount: formatAmountForPdf(b.total_claims_authorized_amount || 0),
          approvedAmount: formatAmountForPdf(b.total_claims_approved_amount || 0),
          paidAmount: formatAmountForPdf(paidAmt),
          positionStatus: statusLabel,
          netBalance: formatAmountForPdf(netAmt),
        };
      });

      const totalClaimed = filteredBalances.reduce((acc, b) => acc + (b.total_claims_submitted_amount || 0), 0);
      const totalAuthorised = filteredBalances.reduce((acc, b) => acc + (b.total_claims_authorized_amount || 0), 0);
      const totalApproved = filteredBalances.reduce((acc, b) => acc + (b.total_claims_approved_amount || 0), 0);
      const totalPaidAll = filteredBalances.reduce(
        (acc, b) =>
          acc +
          Number(
            b.total_paid_amount !== undefined
              ? b.total_paid_amount
              : (Number(b.total_advances_disbursed || 0) - Number(b.total_advances_refunded || 0)) +
                Number(b.total_direct_payment_entries || b.total_payment_entries || 0)
          ),
        0
      );
      const totalNetBal = filteredBalances.reduce((acc, b) => acc + Number(b.net_position ?? b.net_balance ?? 0), 0);

      // Closing totals row
      rows.push({
        _rowType: "SUBTOTAL",
        rowNum: "",
        executive: "GRAND TOTALS",
        email: `${filteredBalances.length} Member(s)`,
        claimedAmount: formatAmountForPdf(totalClaimed),
        authorisedAmount: formatAmountForPdf(totalAuthorised),
        approvedAmount: formatAmountForPdf(totalApproved),
        paidAmount: formatAmountForPdf(totalPaidAll),
        positionStatus: totalNetBal > 0 ? "Company Payable" : totalNetBal < 0 ? "User Owes Company" : "Balanced",
        netBalance: formatAmountForPdf(Math.abs(totalNetBal)),
      });

      const dateStr = new Date().toISOString().slice(0, 10);

      await downloadPdfReport({
        letterhead,
        filename: `staff_balances_report_${dateStr}.pdf`,
        title: "Staff Running Balances & Passbooks Master Report",
        subtitle: `Financial governance & running ledger positions for ${filteredBalances.length} staff member(s)`,
        downloadedBy: currentUser?.name ? `${currentUser.name} (${currentUser.email || "Finance/Admin"})` : "Finance Governance",
        timestamp: new Date().toLocaleString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          hour12: true,
        }),
        filterPanel: activeFilterPanel,
        metadata: [],
        columns,
        rows,
      });

      toast.success("Staff balances report downloaded on company letterhead");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to generate PDF";
      toast.error(msg);
    } finally {
      setDownloadingPdf(false);
    }
  }

  async function handleDownloadBalancesExcel() {
    if (downloadingExcel || !isFilterApplied || filteredBalances.length === 0) return;
    try {
      setDownloadingExcel(true);
      const totalClaimed = filteredBalances.reduce((acc, b) => acc + (b.total_claims_submitted_amount || 0), 0);
      const totalAuthorised = filteredBalances.reduce((acc, b) => acc + (b.total_claims_authorized_amount || 0), 0);
      const totalApproved = filteredBalances.reduce((acc, b) => acc + (b.total_claims_approved_amount || 0), 0);
      const totalPaid = filteredBalances.reduce(
        (acc, b) =>
          acc +
          Number(
            b.total_paid_amount ??
              ((Number(b.total_direct_payment_entries || b.total_payment_entries || 0)) +
                Number(b.total_settled_claims_amount ?? b.total_settled_amount ?? 0))
          ),
        0
      );
      const totalNet = filteredBalances.reduce((acc, b) => acc + Number(b.net_position ?? b.net_balance ?? 0), 0);

      const columns = [
        { key: "rowNum", label: "#" },
        { key: "executive", label: elevatedOnly ? "Team Member" : "Name" },
        { key: "email", label: "Email" },
        { key: "department", label: "Department" },
        { key: "claimedAmount", label: "Claimed Amount (₹)" },
        { key: "authorisedAmount", label: "Authorised Amount (₹)" },
        { key: "approvedAmount", label: "Approved Amount (₹)" },
        { key: "paidAmount", label: "Paid Amount (₹)" },
        { key: "positionStatus", label: "Position Status" },
        { key: "netBalance", label: "Net Balance (₹)" },
      ];

      const excelRows: any[] = filteredBalances.map((b, idx) => {
        let statusLabel = "Balanced";
        if (b.position_status === "due_to_employee") statusLabel = "Company Payable";
        else if (b.position_status === "due_to_company") statusLabel = "User Owes Company";

        const paidAmt = Number(
          b.total_paid_amount ??
            ((Number(b.total_direct_payment_entries || b.total_payment_entries || 0)) +
              Number(b.total_settled_claims_amount ?? b.total_settled_amount ?? 0))
        );

        return {
          rowNum: idx + 1,
          executive: b.sales_user?.name || "User",
          email: b.sales_user?.email || "—",
          department: b.sales_user?.department || "—",
          claimedAmount: Number(b.total_claims_submitted_amount || 0),
          authorisedAmount: Number(b.total_claims_authorized_amount || 0),
          approvedAmount: Number(b.total_claims_approved_amount || 0),
          paidAmount: paidAmt,
          positionStatus: statusLabel,
          netBalance: Number(b.net_position ?? b.net_balance ?? 0),
        };
      });

      excelRows.push({
        rowNum: "",
        executive: "GRAND TOTALS",
        email: `${filteredBalances.length} Member(s)`,
        department: "",
        claimedAmount: totalClaimed,
        authorisedAmount: totalAuthorised,
        approvedAmount: totalApproved,
        paidAmount: totalPaid,
        positionStatus: totalNet > 0 ? "Company Payable" : totalNet < 0 ? "User Owes Company" : "Balanced",
        netBalance: totalNet,
      });

      const dateStr = new Date().toISOString().slice(0, 10);
      downloadExcelReport({
        filename: `staff_balances_${dateStr}.xlsx`,
        sheetName: "Staff Balances",
        title: "Staff Running Balances & Passbooks Master Report",
        columns,
        rows: excelRows,
      });
      toast.success("Staff balances exported to Excel (.xlsx)");
    } catch (err: any) {
      console.error("Excel export error:", err);
      toast.error(err?.message || "Failed to export Excel");
    } finally {
      setDownloadingExcel(false);
    }
  }

  function handleDownloadBalancesCsv() {
    if (downloadingCsv || !isFilterApplied || filteredBalances.length === 0) return;
    try {
      setDownloadingCsv(true);
      const totalAdvances = filteredBalances.reduce((acc, b) => acc + (b.active_advance_balance || 0), 0);
      const totalUnapproved = filteredBalances.reduce((acc, b) => acc + (b.unapproved_claims_amount ?? 0), 0);
      const totalSettled = filteredBalances.reduce(
        (acc, b) => acc + (b.total_settled_claims_amount ?? b.total_settled_amount ?? 0),
        0
      );
      const totalPaid = filteredBalances.reduce((acc, b) => acc + Number(b.total_payment_entries || 0), 0);
      const totalActiveAdvCount = filteredBalances.reduce((acc, b) => acc + Number(b.active_advance_count || 0), 0);
      const totalUnapprovedCount = filteredBalances.reduce((acc, b) => acc + Number(b.unapproved_claims_count || 0), 0);
      const totalNet = filteredBalances.reduce((acc, b) => acc + Number(b.net_position ?? b.net_balance ?? 0), 0);

      const headers = [
        "Row #",
        "Executive Name",
        "Email",
        "Department",
        "Advances in Hand (₹)",
        "Active Advances",
        "Unapproved Claims (₹)",
        "Pending Claims",
        "Settled Claims (₹)",
        "Direct Payments (₹)",
        "Position Status",
        "Net Position (₹)",
      ];

      const csvRows: (string | number)[][] = [headers];

      for (let idx = 0; idx < filteredBalances.length; idx++) {
        const b = filteredBalances[idx];
        let statusLabel = "Balanced";
        if (b.position_status === "due_to_employee") statusLabel = "Company Payable";
        else if (b.position_status === "due_to_company") statusLabel = "Staff Recoverable";

        csvRows.push([
          idx + 1,
          `"${(b.sales_user?.name || "Executive").replace(/"/g, '""')}"`,
          `"${(b.sales_user?.email || "").replace(/"/g, '""')}"`,
          `"${(b.sales_user?.department || "").replace(/"/g, '""')}"`,
          Number(b.active_advance_balance || 0),
          Number(b.active_advance_count || 0),
          Number(b.unapproved_claims_amount || 0),
          Number(b.unapproved_claims_count || 0),
          Number(b.total_settled_claims_amount ?? b.total_settled_amount ?? 0),
          Number(b.total_payment_entries || 0),
          `"${statusLabel}"`,
          Number(b.net_position ?? b.net_balance ?? 0),
        ]);
      }

      csvRows.push([
        "",
        `"GRAND TOTALS (${filteredBalances.length} Staff)"`,
        "",
        "",
        totalAdvances,
        totalActiveAdvCount,
        totalUnapproved,
        totalUnapprovedCount,
        totalSettled,
        totalPaid,
        `"${totalNet > 0 ? "Company Payable" : totalNet < 0 ? "Staff Recoverable" : "Balanced"}"`,
        totalNet,
      ]);

      const csvContent = "\uFEFF" + csvRows.map((r) => r.join(",")).join("\r\n");
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const dateStr = new Date().toISOString().slice(0, 10);
      a.download = `staff_balances_${dateStr}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success("Staff balances exported to CSV");
    } catch (err: any) {
      console.error("CSV export error:", err);
      toast.error(err?.message || "Failed to export CSV");
    } finally {
      setDownloadingCsv(false);
    }
  }

  function renderRoleBadge(u: any) {
    const role = String(u?.role || "").toLowerCase();
    const roles = Array.isArray(u?.roles) ? u.roles.map((r: any) => String(r).toLowerCase()) : [];
    const isAdmin = role.includes("admin") || roles.some((r: string) => r.includes("admin"));
    const isManager = role.includes("manager") || roles.some((r: string) => r.includes("manager"));
    const isCoordinator = role.includes("coordinator") || roles.some((r: string) => r.includes("coordinator"));

    if (isAdmin) {
      return (
        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-purple-500/10 text-purple-700 dark:text-purple-400 border border-purple-500/30">
          Admin
        </span>
      );
    }
    if (isManager) {
      return (
        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-blue-500/10 text-blue-700 dark:text-blue-400 border border-blue-500/30">
          Manager
        </span>
      );
    }
    if (isCoordinator) {
      return (
        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30">
          Coordinator
        </span>
      );
    }
    return (
      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/30">
        Elevated
      </span>
    );
  }

  function resetFilters() {
    setSelectedExecutive("all");
    setSearchQuery("");
    setLocalDateFrom("");
    setLocalDateTo("");
    if (propSetDateFrom) propSetDateFrom("");
    if (propSetDateTo) propSetDateTo("");
    if (!elevatedOnly) setIsFilterApplied(false);
    setCurrentPage(1);
  }

  return (
    <div className="space-y-3.5">
      {/* Controls Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 sm:gap-3 bg-card p-3 rounded-2xl border border-border shadow-2xs">
        {/* Left: Search & Member Selector */}
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <div className="relative flex-1 min-w-0 max-w-xs sm:max-w-sm">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={elevatedOnly ? "Search team member name, email, department..." : "Search user name, email, department..."}
              className="w-full rounded-lg border border-border bg-surface-muted pl-9 pr-3 py-1.5 text-xs text-foreground outline-none focus:border-primary"
            />
          </div>

          {(ownershipScope === "team" || elevatedOnly) && availableExecutiveOptions.length > 0 && (
            <div className="flex items-center gap-1.5 shrink-0">
              <Users className="h-3.5 w-3.5 text-muted shrink-0" />
              <select
                value={selectedExecutive}
                onChange={(e) => {
                  setSelectedExecutive(e.target.value);
                  setCurrentPage(1);
                }}
                className="rounded-lg border border-border bg-surface-muted px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-primary max-w-[170px] truncate"
              >
                <option value="all">{elevatedOnly ? "All Team Members" : "All Users"}</option>
                {availableExecutiveOptions.map((exec) => (
                  <option key={exec.id} value={exec.id}>
                    {exec.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="rounded-lg px-2 py-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 active:scale-95 transition cursor-pointer whitespace-nowrap"
            >
              Reset
            </button>
          )}
        </div>

        {/* Center: Date Range Filter (hidden when elevatedOnly / no date filter required) */}
        {!elevatedOnly && (
          <div className="flex items-center gap-1.5 text-xs flex-wrap">
            <Calendar className="h-4 w-4 text-muted shrink-0" />
            <input
              type="date"
              value={localDateFrom}
              onChange={(e) => setLocalDateFrom(e.target.value)}
              className="rounded-lg border border-border bg-surface-muted px-2 py-1 text-xs text-foreground outline-none focus:border-primary"
              title="From Date"
            />
            <span className="text-muted text-[11px]">to</span>
            <input
              type="date"
              value={localDateTo}
              onChange={(e) => setLocalDateTo(e.target.value)}
              className="rounded-lg border border-border bg-surface-muted px-2 py-1 text-xs text-foreground outline-none focus:border-primary"
              title="To Date"
            />
            <button
              type="button"
              onClick={() => {
                const range = getCurrentMonthRange();
                setLocalDateFrom(range.from);
                setLocalDateTo(range.to);
                applyFilterWithDates(range.from, range.to);
              }}
              className={`rounded-lg border px-2 py-1 text-[11px] font-semibold transition cursor-pointer whitespace-nowrap ${isCurrentMonthActive
                ? "border-primary/40 bg-primary/10 text-primary"
                : "border-border bg-surface-muted text-muted hover:text-foreground hover:bg-card"
                }`}
              title="Filter to current month"
            >
              This Month
            </button>

            <button
              type="button"
              onClick={() => applyFilterWithDates(localDateFrom, localDateTo)}
              className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1 text-[11px] font-bold text-primary-foreground hover:bg-primary-hover active:scale-95 transition cursor-pointer whitespace-nowrap shadow-2xs"
              title="Apply date range filter and query balances"
            >
              <Filter className="h-3 w-3" />
              <span>Apply Filter</span>
            </button>
          </div>
        )}

        {/* Right: Export & Action Buttons */}
        <div className="flex items-center gap-1.5 flex-wrap shrink-0">
          <button
            type="button"
            onClick={() => refetch()}
            disabled={isLoading || !isFilterApplied}
            className="rounded-lg p-1.5 text-muted hover:bg-surface-muted hover:text-foreground transition cursor-pointer disabled:opacity-50"
            title="Refresh table"
          >
            <RefreshCw className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`} />
          </button>

          {/* Export PDF (with letterhead) */}
          <button
            type="button"
            onClick={handleDownloadBalancesPdf}
            disabled={downloadingPdf || isLoading || !isFilterApplied || filteredBalances.length === 0}
            className="inline-flex items-center gap-1 rounded-xl border border-border bg-card hover:bg-surface-muted px-2.5 py-1.5 text-xs font-semibold text-foreground active:scale-95 transition cursor-pointer shrink-0 disabled:opacity-50"
            title="Download Staff Balances PDF Report (with Company Letterhead)"
          >
            {downloadingPdf ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin text-primary" />
            ) : (
              <Download className="h-3.5 w-3.5 text-primary" />
            )}
            <span className="hidden sm:inline">PDF</span>
          </button>

          {/* Export Excel (.xlsx) */}
          <button
            type="button"
            onClick={handleDownloadBalancesExcel}
            disabled={downloadingExcel || isLoading || !isFilterApplied || filteredBalances.length === 0}
            className="inline-flex items-center gap-1 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/20 active:scale-95 transition cursor-pointer shrink-0 disabled:opacity-50"
            title="Export Staff Balances Report to Excel (.xlsx)"
          >
            {downloadingExcel ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin text-emerald-600" />
            ) : (
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            )}
            <span className="hidden sm:inline">Excel</span>
          </button>

          {/* Export CSV (.csv) */}
          <button
            type="button"
            onClick={handleDownloadBalancesCsv}
            disabled={downloadingCsv || isLoading || !isFilterApplied || filteredBalances.length === 0}
            className="inline-flex items-center gap-1 rounded-xl border border-border bg-card hover:bg-surface-muted px-2.5 py-1.5 text-xs font-semibold text-foreground active:scale-95 transition cursor-pointer shrink-0 disabled:opacity-50"
            title="Export Staff Balances Report to CSV"
          >
            {downloadingCsv ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin text-muted" />
            ) : (
              <FileText className="h-3.5 w-3.5 text-muted" />
            )}
            <span className="hidden sm:inline">CSV</span>
          </button>
        </div>
      </div>

      {/* Balances Table Container */}
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        {/* Mobile View */}
        <div className="md:hidden divide-y divide-border">
          {!isFilterApplied ? (
            <div className="p-8 text-center space-y-3">
              <div className="mx-auto w-10 h-10 rounded-2xl bg-primary/10 flex items-center justify-center text-primary">
                <Calendar className="h-5 w-5" />
              </div>
              <h3 className="text-xs font-bold text-foreground">Select Date Range &amp; Apply Filter</h3>
              <p className="text-[11px] text-muted max-w-xs mx-auto">
                Select a period or click &ldquo;This Month&rdquo; and click &ldquo;Apply Filter&rdquo; to query and load staff balances.
              </p>
              <button
                type="button"
                onClick={() => {
                  const range = getCurrentMonthRange();
                  setLocalDateFrom(range.from);
                  setLocalDateTo(range.to);
                  applyFilterWithDates(range.from, range.to);
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground hover:bg-primary-hover active:scale-95 transition cursor-pointer"
              >
                <span>Load This Month</span>
              </button>
            </div>
          ) : isLoading ? (
            <div className="p-8 text-center text-xs text-muted">
              {elevatedOnly ? "Loading team member balances…" : "Loading balances…"}
            </div>
          ) : filteredBalances.length === 0 ? (
            <div className="p-8 text-center text-xs text-muted">
              {elevatedOnly ? "No team members found." : "No balances found for the selected period."}
            </div>
          ) : (
            filteredBalances.map((b) => {
              const uId = b.sales_user?._id || "";
              const uName = b.sales_user?.name || (elevatedOnly ? "Team Member" : "Executive");

              return (
                <div key={uId} className="p-4 space-y-2.5 hover:bg-surface-muted/30 transition">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-bold text-foreground">{uName}</span>
                        {renderRoleBadge(b.sales_user)}
                      </div>
                      <div className="text-[11px] text-muted">{b.sales_user?.email}</div>
                    </div>
                    <div className="text-right">
                      <span
                        className={`text-xs font-extrabold ${b.position_status === "due_to_employee"
                          ? "text-rose-600 dark:text-rose-400"
                          : b.position_status === "due_to_company"
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-foreground"
                          }`}
                      >
                        {formatCurrency(Math.abs(b.net_position ?? b.net_balance ?? 0))}
                      </span>
                      <span className="block text-[10px] text-muted">
                        {b.position_status === "due_to_employee"
                          ? "Due to Employee"
                          : b.position_status === "due_to_company"
                            ? "Due to Company"
                            : "Balanced"}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-lg bg-surface-muted/50 p-2 text-xs">
                    <div>
                      <span className="text-[10px] text-muted uppercase font-semibold">Claimed</span>
                      <p className="font-bold text-foreground">
                        {formatCurrency(b.total_claims_submitted_amount || 0)}
                      </p>
                      <span className="text-[10px] text-muted block">
                        {b.total_claims_submitted_count || 0} claims
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-muted uppercase font-semibold">Authorised</span>
                      <p className="font-bold text-indigo-600 dark:text-indigo-400">
                        {formatCurrency(b.total_claims_authorized_amount || 0)}
                      </p>
                      <span className="text-[10px] text-muted block">
                        {b.total_claims_authorized_count || 0} auth
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-muted uppercase font-semibold">Approved</span>
                      <p className="font-bold text-sky-600 dark:text-sky-400">
                        {formatCurrency(b.total_claims_approved_amount || 0)}
                      </p>
                      <span className="text-[10px] text-muted block">
                        {b.total_claims_approved_count || 0} appv
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-muted uppercase font-semibold">Paid Amount</span>
                      <p className="font-bold text-emerald-600 dark:text-emerald-400">
                        {formatCurrency(
                          Number(
                            b.total_paid_amount !== undefined
                              ? b.total_paid_amount
                              : (Number(b.total_advances_disbursed || 0) - Number(b.total_advances_refunded || 0)) +
                                Number(b.total_direct_payment_entries || b.total_payment_entries || 0)
                          )
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-1 border-t border-border/50">
                    {onOpenPaymentModal && (
                      <button
                        type="button"
                        onClick={() => onOpenPaymentModal({ _id: uId, name: uName, email: b.sales_user?.email })}
                        className="inline-flex items-center justify-center gap-1 rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1.5 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/20 active:scale-95 transition cursor-pointer"
                        title={`Record payment to ${uName}`}
                      >
                        <Banknote className="h-3.5 w-3.5" />
                        <span>Pay</span>
                      </button>
                    )}
                    {onOpenRefundModal && (b.active_advance_balance || 0) > 0 && (
                      <button
                        type="button"
                        onClick={() => onOpenRefundModal({ _id: uId, name: uName, email: b.sales_user?.email })}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-purple-500/30 bg-purple-500/10 px-3 py-1.5 text-xs font-bold text-purple-600 dark:text-purple-400 hover:bg-purple-500/20 active:scale-95 transition cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Refund</span>
                      </button>
                    )}
                    <Link
                      href={`/dashboard/ledgers/${encodeURIComponent(uId)}/passbook-ledger`}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-1.5 text-xs font-bold text-foreground hover:bg-surface-muted hover:border-primary/40 active:scale-95 transition shadow-2xs flex-1 justify-center"
                    >
                      <span>View Passbook &amp; Ledger Dossier</span>
                      <ArrowRight className="h-3.5 w-3.5 text-primary" />
                    </Link>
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
                <th className="px-4 py-3">{elevatedOnly ? "Team Member" : "Portal User"}</th>
                <th className="px-4 py-3">Claimed Amounts</th>
                <th className="px-4 py-3">Authorised Amounts</th>
                <th className="px-4 py-3">Approved Amounts</th>
                <th className="px-4 py-3">Paid Amount</th>
                <th className="px-4 py-3">Net Balance</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {!isFilterApplied ? (
                <tr>
                  <td colSpan={7} className="p-12 text-center">
                    <div className="flex flex-col items-center justify-center space-y-3">
                      <div className="w-12 h-12 rounded-2xl bg-primary/10 flex items-center justify-center text-primary">
                        <Calendar className="h-6 w-6" />
                      </div>
                      <div className="text-sm font-bold text-foreground">Select Date Range &amp; Apply Filter</div>
                      <p className="text-xs text-muted max-w-md">
                        Choose From Date and To Date (or click &ldquo;This Month&rdquo;) and click &ldquo;Apply Filter&rdquo; to query and fetch running balances.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          const range = getCurrentMonthRange();
                          setLocalDateFrom(range.from);
                          setLocalDateTo(range.to);
                          applyFilterWithDates(range.from, range.to);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-1.5 text-xs font-bold text-primary-foreground hover:bg-primary-hover active:scale-95 transition cursor-pointer shadow-2xs"
                      >
                        <Calendar className="h-3.5 w-3.5" />
                        <span>Load This Month</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ) : isLoading ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-xs text-muted">
                    {elevatedOnly ? "Loading team member balances…" : "Loading balances…"}
                  </td>
                </tr>
              ) : filteredBalances.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-xs text-muted">
                    {elevatedOnly ? "No team members found." : "No balances found for the selected period."}
                  </td>
                </tr>
              ) : (
                filteredBalances.map((b) => {
                  const uId = b.sales_user?._id || "";
                  const uName = b.sales_user?.name || (elevatedOnly ? "Team Member" : "User");

                  const claimedAmt = Number(b.total_claims_submitted_amount || 0);
                  const claimedCount = Number(b.total_claims_submitted_count || 0);
                  const authAmt = Number(b.total_claims_authorized_amount || 0);
                  const authCount = Number(b.total_claims_authorized_count || 0);
                  const appvAmt = Number(b.total_claims_approved_amount || 0);
                  const appvCount = Number(b.total_claims_approved_count || 0);
                  const paidAmt = Number(
                    b.total_paid_amount !== undefined
                      ? b.total_paid_amount
                      : (Number(b.total_advances_disbursed || 0) - Number(b.total_advances_refunded || 0)) +
                        Number(b.total_direct_payment_entries || b.total_payment_entries || 0)
                  );
                  const netAmt = Math.abs(Number(b.net_position ?? b.net_balance ?? 0));

                  return (
                    <tr key={uId} className="hover:bg-surface-muted/30 transition">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <Link
                          href={`/dashboard/ledgers/${encodeURIComponent(uId)}/passbook-ledger`}
                          className="group block font-semibold text-foreground hover:text-primary transition"
                        >
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="group-hover:underline block">{uName}</span>
                            {renderRoleBadge(b.sales_user)}
                          </div>
                          <span className="text-[11px] text-muted block font-normal">{b.sales_user?.email}</span>
                        </Link>
                      </td>

                      {/* Claimed Amounts */}
                      <td className="px-4 py-3 whitespace-nowrap font-medium text-foreground">
                        <span className="font-bold text-foreground">
                          {formatCurrency(claimedAmt)}
                        </span>
                        <span className="text-[10px] text-muted block">
                          {claimedCount} claim{claimedCount !== 1 ? "s" : ""}
                        </span>
                      </td>

                      {/* Authorised Amounts */}
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="font-bold text-indigo-600 dark:text-indigo-400">
                          {formatCurrency(authAmt)}
                        </span>
                        <span className="text-[10px] text-muted block">
                          {authCount} auth
                        </span>
                      </td>

                      {/* Approved Amounts */}
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="font-bold text-sky-600 dark:text-sky-400">
                          {formatCurrency(appvAmt)}
                        </span>
                        <span className="text-[10px] text-muted block">
                          {appvCount} approved
                        </span>
                      </td>

                      {/* Paid Amount */}
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="font-bold text-emerald-600 dark:text-emerald-400">
                          {formatCurrency(paidAmt)}
                        </span>
                        <span className="text-[10px] text-muted block">
                          Settled / Disbursed
                        </span>
                      </td>

                      {/* Net Balance */}
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`font-bold ${
                            b.position_status === "due_to_employee"
                              ? "text-rose-600 dark:text-rose-400"
                              : b.position_status === "due_to_company"
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-foreground"
                          }`}
                        >
                          {formatCurrency(netAmt)}
                        </span>
                        <span className="text-[10px] block text-muted">
                          {b.position_status === "due_to_employee"
                            ? "Company Payable"
                            : b.position_status === "due_to_company"
                              ? "User Owes Company"
                              : "Balanced"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5 justify-end">
                          {onOpenPaymentModal && (
                            <button
                              type="button"
                              onClick={() => onOpenPaymentModal({ _id: uId, name: uName, email: b.sales_user?.email })}
                              className="inline-flex items-center gap-1 rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1.5 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/20 active:scale-95 transition cursor-pointer"
                              title={`Record direct payment to ${uName}`}
                            >
                              <Banknote className="h-3.5 w-3.5" />
                              <span>Pay</span>
                            </button>
                          )}
                          {onOpenRefundModal && (b.active_advance_balance || 0) > 0 && (
                            <button
                              type="button"
                              onClick={() => onOpenRefundModal({ _id: uId, name: uName, email: b.sales_user?.email })}
                              className="inline-flex items-center gap-1 rounded-xl border border-purple-500/30 bg-purple-500/10 px-2.5 py-1.5 text-xs font-bold text-purple-600 dark:text-purple-400 hover:bg-purple-500/20 active:scale-95 transition cursor-pointer"
                              title={`Record advance refund from ${uName}`}
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              <span>Refund</span>
                            </button>
                          )}
                          <Link
                            href={`/dashboard/ledgers/${encodeURIComponent(uId)}/passbook-ledger`}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-1.5 text-xs font-bold text-foreground hover:bg-surface-muted hover:border-primary/40 active:scale-95 transition shadow-2xs"
                          >
                            <span>Passbook &amp; Ledger</span>
                            <ArrowRight className="h-3.5 w-3.5 text-primary" />
                          </Link>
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
    </div>
  );
}
