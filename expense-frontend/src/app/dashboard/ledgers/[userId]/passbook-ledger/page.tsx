"use client";

import React, { useState, useMemo, use } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  User,
  Mail,
  Phone,
  Building,
  Scale,
  Receipt,
  Wallet,
  CreditCard,
  Plus,
  CheckCircle,
  FileCheck,
  Eye,
  FileSpreadsheet,
  Clock,
  AlertTriangle,
  FileText,
  DollarSign,
  Download,
  Filter,
  RefreshCw,
  Calendar,
  Sliders,
} from "lucide-react";
import { toast } from "sonner";
import {
  useGetExecutivePassbookQuery,
  useAuthorizeExpenseMutation,
  useAmendExpenseAuthorizationMutation,
  useApproveExpenseMutation,
  useRejectExpenseMutation,
  useRevertRejectedExpenseMutation,
  useBulkAuthorizeExpensesMutation,
  useBulkApproveExpensesMutation,
  useBulkRejectExpensesMutation,
  useBulkRevertRejectedExpensesMutation,
  useAmendExpenseApprovalMutation,
  useDisburseTourAdvanceMutation,
  useCreateExpenseMutation,
} from "@/store/api/expenseApiSlice";
import { useExpenseRole } from "@/context/ExpenseRoleContext";
import {
  formatCurrency,
  formatPlanDate,
  hasTimeComponent,
  formatTimeWithSeconds,
  renderExpenseStatusBadge,
} from "@/components/expensePortal/shared/workPlanUtils";
import {
  canAuthorizeExpenseRecord,
  canApproveExpenseRecord,
  canRejectExpenseRecord,
  canRevertRejectedExpenseRecord,
  canAmendAuthorizationRecord,
  canAmendApprovalRecord,
} from "@/components/expensePortal/shared/expensePermissions";
import { resolvePublicAssetUrl, withFileAccessToken } from "@/lib/env";
import { readSessionFromStorage } from "@/utils/authStorage";
import { PaymentEntryModal } from "@/components/expensePortal/finance/settlements/PaymentEntryModal";
import { AdvanceFormModal } from "@/components/expensePortal/admin/advances/AdvanceFormModal";
import { AdvanceDisburseModal } from "@/components/expensePortal/finance/disbursements/AdvanceDisburseModal";
import { ExpenseFormModal, type ExpenseFormPayload } from "@/components/expensePortal/admin/claims/ExpenseFormModal";
import { AdvanceRefundModal } from "@/components/expensePortal/finance/disbursements/AdvanceRefundModal";
import { SettlementVoucherModal } from "@/components/expensePortal/finance/settlements/SettlementVoucherModal";
import { AuthorizeExpenseModal } from "@/components/expensePortal/admin/claims/AuthorizeExpenseModal";
import { ApproveExpenseModal } from "@/components/expensePortal/admin/claims/ApproveExpenseModal";
import { AmendApprovalModal, type AmendExpenseTarget } from "@/components/expensePortal/shared/AmendApprovalModal";
import { RejectExpenseModal } from "@/components/expensePortal/admin/claims/RejectExpenseModal";
import { RevertRejectedExpenseModal } from "@/components/expensePortal/admin/claims/RevertRejectedExpenseModal";
import { BulkExpenseActionModal, type BulkExpenseActionTarget } from "@/components/expensePortal/admin/claims/BulkExpenseActionModal";
import { FilePreviewModal, useFilePreview } from "@/components/expensePortal/shared/FilePreviewModal";
import { usePdfCompanyLetterhead } from "@/components/expensePortal/shared/pdfCompanyLetterhead";
import {
  downloadPdfReport,
  formatAmountForPdf,
  formatCurrencyForPdf,
  type PdfReportColumn,
  type PdfReportRow,
} from "@/components/expensePortal/finance/reports/exportPdfReport";
import { downloadExcelReport } from "@/components/expensePortal/finance/reports/exportExcelReport";

export default function UserPassbookLedgerPage({
  params,
}: {
  params: Promise<{ userId: string }>;
}) {
  const resolvedParams = use(params);
  const userId = decodeURIComponent(resolvedParams.userId);

  const session = readSessionFromStorage();
  const sessionToken = session?.token;
  const {
    isCurrentAdminMode,
    isCurrentFinanceMode,
    isCurrentManagerMode,
    isCurrentCoordinatorMode,
    isCurrentElevatedMode,
    user: currentUser,
  } = useExpenseRole();
  const authUser = currentUser || session?.user;

  const [activeTab, setActiveTab] = useState<"passbook" | "claims" | "approved" | "advances" | "settlements">("passbook");
  const [claimStatusFilter, setClaimStatusFilter] = useState<string>("all");
  const LEDGER_PAGE_SIZE = 10;
  const [tablePages, setTablePages] = useState<
    Record<"passbook" | "claims" | "approved" | "advances" | "settlements", number>
  >({
    passbook: 1,
    claims: 1,
    approved: 1,
    advances: 1,
    settlements: 1,
  });

  function resetAllTablePages() {
    setTablePages({
      passbook: 1,
      claims: 1,
      approved: 1,
      advances: 1,
      settlements: 1,
    });
  }

  // Date Filter State
  const [fromDate, setFromDate] = useState<string>("");
  const [toDate, setToDate] = useState<string>("");
  const [appliedFromDate, setAppliedFromDate] = useState<string>("");
  const [appliedToDate, setAppliedToDate] = useState<string>("");
  const [hasFiltered, setHasFiltered] = useState<boolean>(false);

  function getCurrentMonthYmd(): { from: string; to: string } {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const lastDay = new Date(y, now.getMonth() + 1, 0).getDate();
    return {
      from: `${y}-${m}-01`,
      to: `${y}-${m}-${String(lastDay).padStart(2, "0")}`,
    };
  }

  const defaultMonthRange = useMemo(() => getCurrentMonthYmd(), []);
  const isCurrentMonthActive = Boolean(
    hasFiltered &&
    appliedFromDate &&
    appliedToDate &&
    appliedFromDate === defaultMonthRange.from &&
    appliedToDate === defaultMonthRange.to
  );

  const handleApplyThisMonth = () => {
    const range = getCurrentMonthYmd();
    setFromDate(range.from);
    setToDate(range.to);
    setAppliedFromDate(range.from);
    setAppliedToDate(range.to);
    setHasFiltered(true);
    resetAllTablePages();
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
    resetAllTablePages();
  };

  const handleResetFilters = () => {
    setFromDate("");
    setToDate("");
    setAppliedFromDate("");
    setAppliedToDate("");
    setHasFiltered(false);
    resetAllTablePages();
  };

  // Modals state
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [advanceModalOpen, setAdvanceModalOpen] = useState(false);
  const [disburseTarget, setDisburseTarget] = useState<any | null>(null);
  const [refundTarget, setRefundTarget] = useState<any | null>(null);
  const [voucherModalId, setVoucherModalId] = useState<string | null>(null);

  // File Preview
  const {
    previewDoc,
    previewBlobUrl,
    previewLoading,
    openPreview,
    closePreview,
    downloadFile,
  } = useFilePreview(sessionToken);

  // Mutations
  const [authorizeExpense, { isLoading: isAuthorizing }] = useAuthorizeExpenseMutation();
  const [amendExpenseAuth, { isLoading: isAmendingAuth }] = useAmendExpenseAuthorizationMutation();
  const [approveExpense, { isLoading: isApproving }] = useApproveExpenseMutation();
  const [rejectExpense, { isLoading: isRejecting }] = useRejectExpenseMutation();
  const [revertRejectedExpense, { isLoading: isReverting }] = useRevertRejectedExpenseMutation();
  const [bulkAuthorizeExpenses, { isLoading: isBulkAuthorizing }] = useBulkAuthorizeExpensesMutation();
  const [bulkApproveExpenses, { isLoading: isBulkApproving }] = useBulkApproveExpensesMutation();
  const [bulkRejectExpenses, { isLoading: isBulkRejecting }] = useBulkRejectExpensesMutation();
  const [bulkRevertExpenses, { isLoading: isBulkReverting }] = useBulkRevertRejectedExpensesMutation();
  const isBulkActionLoading = isBulkAuthorizing || isBulkApproving || isBulkRejecting || isBulkReverting;
  const [amendExpenseApproval, { isLoading: isAmendingExpense }] = useAmendExpenseApprovalMutation();
  const [createExpense, { isLoading: isCreatingExpense }] = useCreateExpenseMutation();
  const [addClaimModalOpen, setAddClaimModalOpen] = useState(false);

  // Approval, Authorization & Amend Modals Target States
  const [authorizeExpenseTarget, setAuthorizeExpenseTarget] = useState<{ planId: string; expense: any } | null>(null);
  const [approveExpenseTarget, setApproveExpenseTarget] = useState<{ planId: string; expense: any } | null>(null);
  const [amendTarget, setAmendTarget] = useState<AmendExpenseTarget | null>(null);
  const [rejectExpenseTarget, setRejectExpenseTarget] = useState<{ planId: string; expenseId: string } | null>(null);
  const [revertExpenseTarget, setRevertExpenseTarget] = useState<{ planId: string; expense: any } | null>(null);
  const [bulkExpenseTarget, setBulkExpenseTarget] = useState<BulkExpenseActionTarget | null>(null);
  const [selectedClaimIds, setSelectedClaimIds] = useState<Set<string>>(new Set());

  // 1. All-time Passbook query for the top balance cards (ALWAYS populated)
  const {
    data: allTimeDossierData,
    isLoading: isAllTimeLoading,
    refetch: refetchAllTime,
  } = useGetExecutivePassbookQuery(
    { userId },
    { pollingInterval: 20000, skip: !userId }
  );

  // 2. Filtered Passbook query for statement timeline & tables
  const {
    data: filteredDossierData,
    isLoading: isFilteredLoading,
    refetch: refetchFiltered,
  } = useGetExecutivePassbookQuery(
    {
      userId,
      from_date: appliedFromDate || undefined,
      to_date: appliedToDate || undefined,
    },
    { skip: !userId || !hasFiltered }
  );

  const dossierData = hasFiltered ? filteredDossierData : allTimeDossierData;
  const isLoading = hasFiltered ? isFilteredLoading : isAllTimeLoading;
  const refetch = () => {
    refetchAllTime();
    if (hasFiltered) refetchFiltered();
  };

  const allTimeSummary = (allTimeDossierData as any)?.summary || (dossierData as any)?.summary;
  const user = allTimeDossierData?.user || dossierData?.user;
  const summary = allTimeSummary;
  const entries = dossierData?.entries || [];
  const claims = (dossierData as any)?.claims || [];
  const approvedClaims = (dossierData as any)?.approved_claims || [];
  const advances = (dossierData as any)?.advances || [];
  const settlements = (dossierData as any)?.settlements || [];

  const salesUserObj = useMemo(() => {
    if (!user) return null;
    return {
      _id: String(user._id || user.id),
      name: user.name || "Employee",
      email: user.email,
    };
  }, [user]);

  const userOptionsObj = useMemo(() => {
    if (!salesUserObj) return [];
    return [{ id: salesUserObj._id, name: salesUserObj.name, email: salesUserObj.email }];
  }, [salesUserObj]);

  const filteredClaims = useMemo(() => {
    const list = claimStatusFilter === "all" ? claims : claims.filter((c: any) => c.status === claimStatusFilter);
    return [...list].sort((a: any, b: any) => {
      const tA = new Date(a.expense_date || a.createdAt || 0).getTime();
      const tB = new Date(b.expense_date || b.createdAt || 0).getTime();
      return tB - tA;
    });
  }, [claims, claimStatusFilter]);

  function getPaginatedSlice<T>(
    items: T[],
    tabKey: "passbook" | "claims" | "approved" | "advances" | "settlements"
  ): T[] {
    const totalPages = Math.max(1, Math.ceil(items.length / LEDGER_PAGE_SIZE));
    const page = Math.min(Math.max(1, tablePages[tabKey] || 1), totalPages);
    const start = (page - 1) * LEDGER_PAGE_SIZE;
    return items.slice(start, start + LEDGER_PAGE_SIZE);
  }

  function renderTablePagination(
    tabKey: "passbook" | "claims" | "approved" | "advances" | "settlements",
    totalItems: number
  ) {
    const totalPages = Math.max(1, Math.ceil(totalItems / LEDGER_PAGE_SIZE));
    if (totalPages <= 1) return null;
    const currentPage = Math.min(Math.max(1, tablePages[tabKey] || 1), totalPages);
    return (
      <div className="flex items-center justify-between border-t border-border px-4 py-3 text-xs">
        <div className="text-muted">
          Showing page <span className="font-semibold text-foreground">{currentPage}</span> of{" "}
          <span className="font-semibold text-foreground">{totalPages}</span> ({totalItems} items)
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={currentPage <= 1}
            onClick={() =>
              setTablePages((prev) => ({ ...prev, [tabKey]: Math.max(1, currentPage - 1) }))
            }
            className="rounded-lg border border-border px-3 py-1 font-medium text-foreground hover:bg-surface-muted disabled:opacity-50 transition cursor-pointer"
          >
            Previous
          </button>
          <button
            type="button"
            disabled={currentPage >= totalPages}
            onClick={() =>
              setTablePages((prev) => ({ ...prev, [tabKey]: Math.min(totalPages, currentPage + 1) }))
            }
            className="rounded-lg border border-border px-3 py-1 font-medium text-foreground hover:bg-surface-muted disabled:opacity-50 transition cursor-pointer"
          >
            Next
          </button>
        </div>
      </div>
    );
  }

  async function handleAuthorizeExpenseConfirm(remarks?: string, authorizedAmount?: number) {
    if (!authorizeExpenseTarget) return;
    try {
      const expId = authorizeExpenseTarget.expense._id || authorizeExpenseTarget.expense.id || "";
      await authorizeExpense({
        expenseId: expId,
        authorized_amount: authorizedAmount,
        remarks,
      }).unwrap();
      toast.success("Expense claim authorized successfully");
      setAuthorizeExpenseTarget(null);
      refetch();
    } catch (err: any) {
      const msg = err?.data?.message || err?.message || "Failed to authorize expense";
      toast.error(msg);
    }
  }

  function handleAuthorizeClaim(claim: any) {
    setAuthorizeExpenseTarget({
      planId: claim.work_plan?._id || claim.work_plan || "standalone",
      expense: claim,
    });
  }

  function handleAmendAuthClaim(claim: any) {
    setAmendTarget({
      type: "expense",
      planId: claim.work_plan?._id || claim.work_plan || "standalone",
      expense: claim,
    });
  }

  async function handleApproveExpenseConfirm(remarks?: string, approvedAmount?: number) {
    if (!approveExpenseTarget) return;
    try {
      const expId = approveExpenseTarget.expense._id || approveExpenseTarget.expense.id || "";
      await approveExpense({
        planId: approveExpenseTarget.planId,
        expenseId: expId,
        approved_amount: approvedAmount,
        remarks,
      }).unwrap();
      toast.success("Expense claim approved successfully");
      setApproveExpenseTarget(null);
      refetch();
    } catch (err: any) {
      const msg = err?.data?.message || err?.message || "Failed to approve expense";
      toast.error(msg);
    }
  }

  async function handleAmendConfirm(payload: {
    approved_amount?: number;
    authorized_amount?: number;
    reason: string;
    remarks?: string;
    notes?: string;
    revert_to_authorized?: boolean;
    revert_to_submitted?: boolean;
    revert_to_pending?: boolean;
  }) {
    if (!amendTarget) return;
    try {
      if (amendTarget.type === "expense") {
        const exp = amendTarget.expense;
        const expId = exp._id || exp.id || "";
        if (exp.status === "authorized" || payload.authorized_amount !== undefined) {
          await amendExpenseAuth({
            expenseId: expId,
            authorized_amount: payload.authorized_amount,
            remarks: payload.remarks || payload.reason,
            reason: payload.reason,
            revert_to_submitted: payload.revert_to_submitted,
          }).unwrap();
          toast.success(
            payload.revert_to_submitted
              ? "Expense authorization revoked and reverted to submitted"
              : exp.status === "approved"
              ? "Expense approval revoked; returned to authorized pending Admin re-approval"
              : "Expense authorization amended successfully"
          );
        } else {
          await amendExpenseApproval({
            expenseId: expId,
            approved_amount: payload.approved_amount,
            reason: payload.reason,
            remarks: payload.remarks,
            revert_to_authorized: payload.revert_to_authorized,
            revert_to_submitted: payload.revert_to_submitted,
          }).unwrap();
          toast.success(
            payload.revert_to_submitted
              ? "Expense approval revoked and reverted to submitted"
              : payload.revert_to_authorized
              ? "Expense approval reverted to authorized state"
              : "Expense approval amended successfully"
          );
        }
      }
      setAmendTarget(null);
      refetch();
    } catch (err: any) {
      const msg = err?.data?.message || err?.message || "Failed to amend expense approval";
      toast.error(msg);
    }
  }

  async function handleRejectExpenseConfirm(reason: string) {
    if (!rejectExpenseTarget) return;
    try {
      await rejectExpense({
        expenseId: rejectExpenseTarget.expenseId,
        rejection_reason: reason,
      }).unwrap();
      toast.success("Expense claim rejected");
      setRejectExpenseTarget(null);
      refetch();
    } catch (err: any) {
      const msg = err?.data?.message || err?.message || "Failed to reject expense";
      toast.error(msg);
    }
  }

  async function handleRevertExpenseConfirm(reason: string) {
    if (!revertExpenseTarget) return;
    try {
      const expId = revertExpenseTarget.expense._id || revertExpenseTarget.expense.id || "";
      await revertRejectedExpense({
        planId: revertExpenseTarget.planId,
        expenseId: expId,
        reason: reason || undefined,
      }).unwrap();
      toast.success("Rejected expense claim reverted to submitted");
      setRevertExpenseTarget(null);
      refetch();
    } catch (err: any) {
      const msg = err?.data?.message || err?.message || "Failed to revert rejected expense";
      toast.error(msg);
    }
  }

  async function handleBulkExpenseConfirm(text: string, amounts?: Record<string, number>) {
    if (!bulkExpenseTarget) return;
    const { mode, expenseIds } = bulkExpenseTarget;
    try {
      if (mode === "authorize") {
        const res = await bulkAuthorizeExpenses({
          expense_ids: expenseIds,
          remarks: text || undefined,
          amounts,
        }).unwrap();
        toast.success(`Authorized ${res.authorized_count} of ${res.total} claim(s)`);
      } else if (mode === "approve") {
        const res = await bulkApproveExpenses({
          expense_ids: expenseIds,
          remarks: text || undefined,
          amounts,
        }).unwrap();
        toast.success(`Approved ${res.approved_count} of ${res.total} claim(s)`);
      } else if (mode === "reject") {
        const res = await bulkRejectExpenses({
          expense_ids: expenseIds,
          rejection_reason: text,
        }).unwrap();
        toast.success(`Rejected ${res.rejected_count} of ${res.total} claim(s)`);
      } else if (mode === "revert") {
        const res = await bulkRevertExpenses({
          expense_ids: expenseIds,
          reason: text || undefined,
        }).unwrap();
        toast.success(`Restored ${res.reverted_count} of ${res.total} rejected claim(s)`);
      }
      setBulkExpenseTarget(null);
      setSelectedClaimIds(new Set());
      refetch();
    } catch (err: any) {
      const msg = err?.data?.message || err?.message || `Failed to bulk ${mode} claims`;
      toast.error(msg);
    }
  }

  async function handleApproveClaim(claim: any) {
    setApproveExpenseTarget({
      planId: claim.work_plan?._id || claim.work_plan || "standalone",
      expense: claim,
    });
  }

  async function handleRejectClaim(claim: any) {
    setRejectExpenseTarget({
      planId: claim.work_plan?._id || claim.work_plan || "standalone",
      expenseId: claim._id || claim.id,
    });
  }

  const letterhead = usePdfCompanyLetterhead();
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [downloadingExcel, setDownloadingExcel] = useState(false);
  const [downloadingCsv, setDownloadingCsv] = useState(false);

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

    // Standard accounting ledger order: chronological ascending (oldest first -> newest last),
    // so running balance adds up row-by-row to the closing totals.
    const sortedEntries = [...entries].sort((a: any, b: any) => {
      const tA = new Date(a.date).getTime() || 0;
      const tB = new Date(b.date).getTime() || 0;
      const diff = tA - tB;
      if (diff !== 0) return diff;
      const prioA = typePriority[a.entry_type] || typePriority[a.type] || 50;
      const prioB = typePriority[b.entry_type] || typePriority[b.type] || 50;
      return prioA - prioB;
    });

    const rows = sortedEntries.map((e: any) => {
      globalIdx++;
      let typeLabel = "Transaction";
      let statusLabel = "POSTED";

      if (e.entry_type === "advance_disbursement" || e.type === "ADVANCE_DISBURSED") {
        typeLabel = "Advance Disbursed";
        statusLabel = "DISBURSED";
      } else if (e.entry_type === "advance_refund" || e.type === "ADVANCE_REFUND") {
        typeLabel = "Advance Refund";
        statusLabel = "REFUNDED";
      } else if (e.entry_type === "expense_draft" || e.type === "EXPENSE_DRAFT") {
        typeLabel = `Draft Claim (${e.category || "General"})`;
        statusLabel = "DRAFT";
      } else if (e.entry_type === "expense_submitted" || e.type === "EXPENSE_SUBMITTED") {
        typeLabel = `Submitted Claim (${e.category || "General"})`;
        statusLabel = "PENDING";
      } else if (e.entry_type === "expense_approved" || e.type === "EXPENSE_APPROVED") {
        typeLabel = `Approved Claim (${e.category || "General"})`;
        statusLabel = "APPROVED";
      } else if (e.entry_type === "expense_rejected" || e.type === "EXPENSE_REJECTED") {
        typeLabel = `Rejected Claim (${e.category || "General"})`;
        statusLabel = "REJECTED";
      } else if (e.entry_type === "payment_entry" || e.type === "PAYMENT_ENTRY") {
        typeLabel = "Treasury Payment";
        statusLabel = "PAID";
      } else if (e.entry_type === "settlement_voucher" || (typeof e.type === "string" && e.type.startsWith("SETTLEMENT"))) {
        typeLabel = "Settlement Voucher";
        statusLabel = "SETTLED";
      }

      const particulars = [
        e.title || e.description,
        e.details && e.details !== e.title ? e.details : "",
        e.vendor_name || e.vendor ? `Vendor: ${e.vendor_name || e.vendor}` : "",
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
        e.type?.startsWith("EXPENSE_") ||
        e.claim_status != null;
      const isRowAdv =
        e.entry_type?.startsWith("advance_") ||
        e.type?.startsWith("ADVANCE_") ||
        e.advance_status != null;

      const isRowApproved =
        e.entry_type === "expense_approved" ||
        e.type === "EXPENSE_APPROVED" ||
        e.claim_status === "approved" ||
        e.entry_type === "advance_approved" ||
        e.type === "ADVANCE_APPROVED" ||
        e.entry_type === "advance_disbursement" ||
        e.type === "ADVANCE_DISBURSED" ||
        e.advance_status === "approved" ||
        e.advance_status === "disbursed" ||
        (!isRowExp && !isRowAdv && (e.entry_type === "payment_entry" || e.type === "PAYMENT_ENTRY" || e.entry_type === "settlement_voucher" || (typeof e.type === "string" && e.type.startsWith("SETTLEMENT"))));

      let approvedByName = "";
      if (isRowApproved) {
        const approver =
          e.approved_by ||
          e.settled_by ||
          e.disbursed_by ||
          e.refunded_by ||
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
          (e.entry_type === "expense_approved" || e.type === "EXPENSE_APPROVED" || e.entry_type === "advance_approved")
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

      const rawAmt = Number(e.amount ?? (e.debit > 0 ? e.debit : e.credit) ?? 0);
      const isAdvance = e.entry_type?.startsWith("advance") || (typeof e.type === "string" && e.type.startsWith("ADVANCE"));
      const isCreditEntry = (e.credit || 0) > 0 || e.entry_type === "expense_approved" || e.type === "EXPENSE_APPROVED";

      let claimedVal: number | null = null;
      let sanctionedVal: number = rawAmt;

      if (isAdvance) {
        claimedVal = e.requested_amount != null ? Number(e.requested_amount) : Number(rawAmt);
        sanctionedVal = e.approved_amount != null ? Number(e.approved_amount) : Number(rawAmt);
      } else if (isCreditEntry || e.entry_type?.startsWith("expense") || (typeof e.type === "string" && e.type.startsWith("EXPENSE"))) {
        claimedVal = e.claimed_amount != null ? Number(e.claimed_amount) : Number(rawAmt);
        sanctionedVal = e.approved_amount != null ? Number(e.approved_amount) : Number(rawAmt);
      }

      return {
        rowNum: globalIdx,
        rawDate: e.date,
        date: hasTimeComponent(e.date)
          ? `${formatPlanDate(e.date)}\n${formatTimeWithSeconds(e.date)}`
          : formatPlanDate(e.date),
        ref: e.reference || e.reference_number || "—",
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
    try {
      setDownloadingPdf(true);

      const activeFilterPanel: Array<{ label: string; value: string }> = [
        {
          label: "Employee",
          value: user?.name || "Employee",
        },
        {
          label: "Department",
          value: user?.department || "Field Staff",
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
                  : "All Time (Unfiltered)",
        },
        {
          label: "Active View",
          value:
            activeTab === "passbook"
              ? "All Transactions"
              : activeTab === "claims"
                ? `Claims (${claimStatusFilter.toUpperCase()})`
                : activeTab === "approved"
                  ? "Approved Claims"
                  : activeTab === "advances"
                    ? "Tour Advances"
                    : "Settlements & Payments",
        },
        {
          label: "Filtered Records",
          value: `${entries.length} entries`,
        },
      ];

      const advanceGivenAmt =
        summary?.total_advances_received ?? summary?.total_advances_approved ?? 0;
      const advanceRefundedAmt = Number(summary?.total_advances_refunded || 0);
      const advanceInHandAmt = Number(summary?.active_advance_balance || 0);
      const advanceAdjustedAmt = Number(summary?.total_advances_adjusted || Math.max(0, (advanceGivenAmt - advanceRefundedAmt) - advanceInHandAmt));
      const netAdvanceDisbursedAmt = Number(summary?.net_advances_disbursed ?? Math.max(0, advanceGivenAmt - advanceRefundedAmt));
      const advanceSubtext = [
        `Given: ${formatCurrencyForPdf(advanceGivenAmt)}`,
        advanceRefundedAmt > 0 ? `• Refunded: ${formatCurrencyForPdf(advanceRefundedAmt)}` : "",
        advanceInHandAmt > 0 ? `• In Hand: ${formatCurrencyForPdf(advanceInHandAmt)}` : (advanceAdjustedAmt > 0 ? `• Adjusted: ${formatCurrencyForPdf(advanceAdjustedAmt)}` : ""),
      ]
        .filter(Boolean)
        .join(" ");

      const totalPaidCompany = Number(
        summary?.total_treasury_payouts ??
        ((summary?.total_payment_entries_amount || 0) + (summary?.total_direct_payouts_amount || 0))
      );
      const directPaymentsAmt = Number(summary?.total_payment_entries_amount || 0);
      const directPayoutsAmt = Number(summary?.total_direct_payouts_amount || 0);
      const paymentsSubtext =
        directPaymentsAmt > 0 && directPayoutsAmt > 0
          ? `Direct: ${formatCurrencyForPdf(directPaymentsAmt)} • Reimb: ${formatCurrencyForPdf(directPayoutsAmt)}`
          : directPaymentsAmt > 0
            ? `Direct: ${formatCurrencyForPdf(directPaymentsAmt)}`
            : directPayoutsAmt > 0
              ? `Reimb: ${formatCurrencyForPdf(directPayoutsAmt)}`
              : "Direct payments & payouts";

      const claimsApprovedAmt = Number(summary?.total_claims_approved_amount ?? 0);
      const claimsApprovedCount = summary?.total_claims_approved_count ?? approvedClaims.length;
      const claimsDisallowedAmt = Number(summary?.total_claims_disallowed_amount || 0);
      const approvedSubtext = [
        `${claimsApprovedCount} Claims`,
        claimsDisallowedAmt > 0 ? `• Cut: -${formatCurrencyForPdf(claimsDisallowedAmt)}` : "",
      ]
        .filter(Boolean)
        .join(" ");

      const decidedBase = (summary as any)?.total_claims_approved_claimed_amount ?? (summary as any)?.total_claims_decided_claimed_amount;
      const sanctionRateStr = summary?.sanction_rate != null
        ? `${summary.sanction_rate}% Sanction Rate on Decided Claims`
        : decidedBase
          ? `${Math.round((claimsApprovedAmt / decidedBase) * 100)}% Sanction Rate on Decided Claims`
          : "100% Sanction Rate on Decided Claims";

      const unapprovedAmt = Number(
        (summary as any)?.unapproved_claims_amount ??
        (summary as any)?.total_claims_unapproved_amount ??
        claims.filter((c: any) => c.status === "submitted").reduce((acc: number, c: any) => acc + (c.amount || 0), 0)
      );
      const unapprovedCount =
        (summary as any)?.unapproved_claims_count ??
        (summary as any)?.total_claims_unapproved_count ??
        claims.filter((c: any) => c.status === "submitted").length;

      const activeMetadata: Array<{ label: string; value: string; subtext?: string }> = [
        {
          label: "Net Running Position",
          value: formatCurrencyForPdf(Math.abs(summary?.net_balance || 0)),
          subtext: summary?.position || "Balanced",
        },
        {
          label: "Tour Advances Disbursed",
          value: formatCurrencyForPdf(netAdvanceDisbursedAmt),
          subtext: advanceSubtext,
        },
        {
          label: "Paid by Company",
          value: formatCurrencyForPdf(totalPaidCompany),
          subtext: paymentsSubtext,
        },
        {
          label: "Claimed Amount",
          value: formatCurrencyForPdf(summary?.total_claims_submitted_amount || 0),
          subtext: `${summary?.total_claims_submitted_count ?? claims.length} Total Claims Submitted`,
        },
        {
          label: "Approved / Sanctioned",
          value: formatCurrencyForPdf(claimsApprovedAmt),
          subtext: approvedSubtext,
        },
        {
          label: "Claims Variance / Cut",
          value: claimsDisallowedAmt > 0 ? `-${formatCurrencyForPdf(claimsDisallowedAmt)}` : "Rs. 0.00",
          subtext: sanctionRateStr,
        },
        {
          label: "Unapproved Claims",
          value: formatCurrencyForPdf(unapprovedAmt),
          subtext: `Pending Sanction: ${unapprovedCount} claim(s)`,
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

      const safeName = (user?.name || "employee").toLowerCase().replace(/[^a-z0-9]+/g, "_");
      const dateStr = new Date().toISOString().slice(0, 10);

      await downloadPdfReport({
        letterhead,
        filename: `passbook_statement_${safeName}_${dateStr}.pdf`,
        title: "Executive Financial Passbook & Statement of Account",
        subtitle: `Statement of Account & Claims Ledger for ${user?.name || "Employee"} (${user?.department || "Field Staff"})`,
        downloadedBy: session?.user?.name ? `${session.user.name} (${session.user.email || "Admin"})` : "Finance Governance",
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
    try {
      setDownloadingExcel(true);
      const safeName = (user?.name || "employee").toLowerCase().replace(/[^a-z0-9]+/g, "_");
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
        title: `Financial Passbook & Statement of Account — ${user?.name || "Employee"}`,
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
      const safeName = (user?.name || "employee").toLowerCase().replace(/[^a-z0-9]+/g, "_");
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

  const netBalance = summary?.net_balance ?? summary?.current_running_balance ?? 0;
  const isCompanyPayable = netBalance > 0;
  const isUserOwes = netBalance < 0;

  if (isLoading && !dossierData) {
    return (
      <div className="flex h-96 items-center justify-center font-sans text-sm text-muted">
        Loading employee financial dossier &amp; passbook...
      </div>
    );
  }

  if (!user && !isLoading) {
    return (
      <div className="space-y-4 font-sans p-6 text-center">
        <h2 className="text-lg font-bold text-foreground">User Not Found</h2>
        <p className="text-xs text-muted">Could not find financial dossier for user ID: {userId}</p>
        <Link
          href="/dashboard/ledgers"
          className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Staff Running Balances</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5 font-sans w-full max-w-full pb-10">
      {/* Breadcrumb & Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
        <div className="flex items-center gap-2 text-xs text-muted">
          <Link
            href="/dashboard/ledgers"
            className="inline-flex items-center gap-1 font-semibold text-foreground hover:text-primary transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Staff Running Balances</span>
          </Link>
          <span>/</span>
          <span className="font-bold text-foreground truncate max-w-[200px]">
            {user?.name || "Employee Passbook"}
          </span>
          <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded-md bg-surface-muted border border-border">
            Dossier &amp; Ledger
          </span>
        </div>

        {/* Role Pill Indicator */}
        <div className="flex items-center gap-2">
          <span
            className={`text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-full border ${isCurrentAdminMode
              ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-400 dark:border-emerald-800"
              : "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-400 dark:border-indigo-800"
              }`}
          >
            {isCurrentAdminMode ? "Admin Governance Mode" : "Finance Treasury Desk"}
          </span>
        </div>
      </div>

      {/* Employee Profile Header & Quick Actions */}
      <div className="rounded-2xl border border-border bg-card p-5 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* User Bio */}
          <div className="flex items-start gap-4">
            <div className="h-14 w-14 shrink-0 rounded-2xl bg-gradient-to-tr from-primary/20 via-primary/10 to-indigo-500/20 flex items-center justify-center border border-primary/20 text-primary font-black text-lg">
              {user?.name?.slice(0, 2).toUpperCase() || "WP"}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl font-bold tracking-tight text-foreground">{user?.name}</h1>
                <span className="rounded-full bg-surface-muted px-2.5 py-0.5 text-[11px] font-semibold text-muted border border-border">
                  {user?.department || "Field Staff"}
                </span>
                <span className="rounded-full bg-primary/10 text-primary px-2.5 py-0.5 text-[10px] font-bold uppercase border border-primary/20">
                  {user?.wp_role || "Executive"}
                </span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
                {user?.email && (
                  <span className="flex items-center gap-1.5">
                    <Mail className="h-3.5 w-3.5 text-muted-foreground" />
                    <span>{user.email}</span>
                  </span>
                )}
                {user?.phone && (
                  <span className="flex items-center gap-1.5">
                    <Phone className="h-3.5 w-3.5 text-muted-foreground" />
                    <span>{user.phone}</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Action Buttons (Admin vs Finance) */}
          <div className="flex items-center gap-2 flex-wrap">
            {isCurrentAdminMode && (
              <>
                <button
                  type="button"
                  onClick={() => setAddClaimModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-primary/40 bg-primary/10 px-3.5 py-2 text-xs font-bold text-primary hover:bg-primary/20 active:scale-95 transition shadow-xs cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  <span>Add Expense Claim</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAdvanceModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-bold text-primary-foreground hover:bg-primary-hover active:scale-95 transition shadow-xs cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  <span>Sanction Advance</span>
                </button>
              </>
            )}

            {isCurrentFinanceMode && (
              <button
                type="button"
                onClick={() => setPaymentModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-indigo-700 active:scale-95 transition shadow-xs cursor-pointer"
                title="Record direct payment or disbursement entry to this employee"
              >
                <CreditCard className="h-4 w-4" />
                <span>Payment Entry</span>
              </button>
            )}

            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={downloadingPdf || isLoading}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-2 text-xs font-bold text-foreground hover:bg-surface-muted active:scale-95 transition shadow-xs cursor-pointer disabled:opacity-50"
                title="Download Passbook Statement PDF (with Company Letterhead)"
              >
                {downloadingPdf ? (
                  <RefreshCw className="h-4 w-4 animate-spin text-primary" />
                ) : (
                  <Download className="h-4 w-4 text-primary" />
                )}
                <span>Statement PDF</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadExcel}
                disabled={downloadingExcel || isLoading}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/20 active:scale-95 transition shadow-xs cursor-pointer disabled:opacity-50"
                title="Export Ledger Statement to Excel (.xlsx)"
              >
                {downloadingExcel ? (
                  <RefreshCw className="h-4 w-4 animate-spin text-emerald-600" />
                ) : (
                  <FileSpreadsheet className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                )}
                <span>Excel</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadCsv}
                disabled={downloadingCsv || isLoading}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-2 text-xs font-bold text-foreground hover:bg-surface-muted active:scale-95 transition shadow-xs cursor-pointer disabled:opacity-50"
                title="Export Ledger Statement to CSV"
              >
                {downloadingCsv ? (
                  <RefreshCw className="h-4 w-4 animate-spin text-muted" />
                ) : (
                  <FileText className="h-4 w-4 text-muted" />
                )}
                <span>CSV</span>
              </button>
            </div>
          </div>
        </div>

        {/* Financial KPI Summary Cards */}
        <div className="mt-5 grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-7 gap-3 pt-4 border-t border-border">
          {/* Net Running Position */}
          <div className="rounded-xl border border-border bg-surface-muted/40 p-3 col-span-2 sm:col-span-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-muted">
              Net Running Position
            </span>
            <div
              className={`text-lg font-black mt-0.5 ${isCompanyPayable
                ? "text-emerald-600 dark:text-emerald-400"
                : isUserOwes
                  ? "text-rose-600 dark:text-rose-400"
                  : "text-foreground"
                }`}
            >
              {formatCurrency(Math.abs(netBalance))}
            </div>
            <span
              className={`inline-block mt-1 text-[10px] font-bold px-1.5 py-0.5 rounded ${isCompanyPayable
                ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                : isUserOwes
                  ? "bg-rose-500/10 text-rose-700 dark:text-rose-300"
                  : "bg-surface-muted text-muted"
                }`}
            >
              {summary?.position || "Balanced"}
            </span>
          </div>

          {/* Advances */}
          <div className="rounded-xl border border-border bg-surface-muted/40 p-3">
            <span className="text-[10px] font-bold uppercase tracking-wider text-muted">
              Tour Advances Disbursed
            </span>
            <div className="text-lg font-bold text-purple-600 dark:text-purple-400 mt-0.5">
              {formatCurrency(summary?.net_advances_disbursed ?? Math.max(0, (Number(summary?.total_advances_received ?? summary?.total_advances_approved ?? 0) - Number(summary?.total_advances_refunded || 0))))}
            </div>
            <div className="text-[10px] text-muted flex flex-wrap items-center gap-x-1.5 gap-y-0.5 mt-1">
              <span>Given: <strong className="text-foreground">{formatCurrency(summary?.total_advances_received ?? summary?.total_advances_approved ?? 0)}</strong></span>
              {Number(summary?.total_advances_refunded || 0) > 0 && (
                <span className="text-teal-600 dark:text-teal-400 font-semibold">
                  • Refunded: {formatCurrency(summary?.total_advances_refunded)}
                </span>
              )}
              {Number(summary?.active_advance_balance || 0) > 0 ? (
                <span className="text-amber-600 dark:text-amber-400 font-semibold">
                  • In Hand: {formatCurrency(summary?.active_advance_balance)}
                </span>
              ) : Number(summary?.total_advances_adjusted || 0) > 0 ? (
                <span className="text-muted">
                  • Adjusted: {formatCurrency(summary?.total_advances_adjusted)}
                </span>
              ) : null}
            </div>
          </div>

          {/* Payments & Payouts */}
          <div className="rounded-xl border border-border bg-surface-muted/40 p-3">
            <span className="text-[10px] font-bold uppercase tracking-wider text-muted">
              Paid by Company
            </span>
            <div className="text-lg font-bold text-indigo-600 dark:text-indigo-400 mt-0.5">
              {formatCurrency(Number(summary?.total_treasury_payouts ?? ((summary?.total_payment_entries_amount || 0) + (summary?.total_direct_payouts_amount || 0))))}
            </div>
            <div className="text-[10px] text-muted flex flex-wrap items-center gap-x-1.5 gap-y-0.5 mt-1">
              {Number(summary?.total_payment_entries_amount || 0) > 0 && (
                <span>Direct: <strong className="text-foreground">{formatCurrency(summary?.total_payment_entries_amount)}</strong></span>
              )}
              {Number(summary?.total_direct_payouts_amount || 0) > 0 && (
                <span>{Number(summary?.total_payment_entries_amount || 0) > 0 ? "• " : ""}Reimb: <strong className="text-foreground">{formatCurrency(summary?.total_direct_payouts_amount)}</strong></span>
              )}
              {!summary?.total_payment_entries_amount && !summary?.total_direct_payouts_amount && (
                <span>Direct payment &amp; payouts</span>
              )}
            </div>
          </div>

          {/* Total Claims Submitted / Claimed */}
          <div className="rounded-xl border border-border bg-surface-muted/40 p-3">
            <span className="text-[10px] font-bold uppercase tracking-wider text-muted">
              Claimed Amount
            </span>
            <div className="text-lg font-bold text-foreground mt-0.5">
              {formatCurrency(summary?.total_claims_submitted_amount ?? 0)}
            </div>
            <span className="text-[10px] text-muted block mt-1">
              {summary?.total_claims_submitted_count ?? claims.length} Total Claims Submitted
            </span>
          </div>

          {/* Approved Claims Total */}
          <div className="rounded-xl border border-border bg-surface-muted/40 p-3">
            <span className="text-[10px] font-bold uppercase tracking-wider text-muted">
              Approved / Sanctioned
            </span>
            <div className="text-lg font-bold text-sky-600 dark:text-sky-400 mt-0.5">
              {formatCurrency(summary?.total_claims_approved_amount ?? 0)}
            </div>
            <div className="text-[10px] text-muted flex flex-wrap items-center gap-x-1.5 gap-y-0.5 mt-1">
              <span>{summary?.total_claims_approved_count ?? approvedClaims.length} Claims</span>
              {Number(summary?.total_claims_disallowed_amount || 0) > 0 && (
                <span className="text-rose-500 font-semibold">
                  • Cut: -{formatCurrency(summary?.total_claims_disallowed_amount)}
                </span>
              )}
            </div>
          </div>

          {/* Claims Variance / Disallowed */}
          <div className="rounded-xl border border-border bg-surface-muted/40 p-3">
            <span className="text-[10px] font-bold uppercase tracking-wider text-muted">
              Claims Variance / Cut
            </span>
            <div className="text-lg font-bold text-rose-500 mt-0.5">
              {Number(summary?.total_claims_disallowed_amount || 0) > 0
                ? `-${formatCurrency(summary?.total_claims_disallowed_amount)}`
                : "₹0.00"}
            </div>
            <span className="text-[10px] text-muted block mt-1">
              {summary?.sanction_rate != null
                ? `${summary.sanction_rate}% Sanction Rate on Decided Claims`
                : (summary as any)?.total_claims_approved_claimed_amount
                  ? `${Math.round(((summary?.total_claims_approved_amount || 0) / (summary as any).total_claims_approved_claimed_amount) * 100)}% Sanction Rate on Decided Claims`
                  : "100% Sanction Rate"}
            </span>
          </div>

          {/* Unapproved Claims */}
          <div className="rounded-xl border border-border bg-surface-muted/40 p-3 col-span-2 sm:col-span-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-muted">
              Unapproved Claims
            </span>
            <div className="text-lg font-bold text-amber-600 dark:text-amber-400 mt-0.5">
              {formatCurrency(
                (summary as any)?.unapproved_claims_amount ??
                (summary as any)?.total_claims_unapproved_amount ??
                claims.filter((c: any) => c.status === "submitted").reduce((acc: number, c: any) => acc + (c.amount || 0), 0)
              )}
            </div>
            <div className="text-[10px] text-muted flex flex-wrap items-center gap-x-1.5 gap-y-0.5 mt-1">
              <span>Pending Sanction: <strong className="text-foreground">
                {(summary as any)?.unapproved_claims_count ??
                  (summary as any)?.total_claims_unapproved_count ??
                  claims.filter((c: any) => c.status === "submitted").length} claim(s)
              </strong></span>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs & Date Filter Panel */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-2xl border border-border bg-card p-2.5 shadow-xs">
        {/* Category Tabs Switcher */}
        <div className="flex items-center gap-1 overflow-x-auto scrollbar-none">
          <button
            type="button"
            onClick={() => setActiveTab("passbook")}
            className={`flex items-center gap-2 rounded-xl px-3.5 py-1.5 text-xs font-bold whitespace-nowrap active:scale-95 transition cursor-pointer ${activeTab === "passbook"
              ? "bg-primary text-primary-foreground shadow-xs"
              : "text-muted hover:bg-surface-muted hover:text-foreground"
              }`}
          >
            <Scale className="h-4 w-4" />
            <span>Passbook Ledger ({entries.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("claims")}
            className={`flex items-center gap-2 rounded-xl px-3.5 py-1.5 text-xs font-bold whitespace-nowrap active:scale-95 transition cursor-pointer ${activeTab === "claims"
              ? "bg-primary text-primary-foreground shadow-xs"
              : "text-muted hover:bg-surface-muted hover:text-foreground"
              }`}
          >
            <Receipt className="h-4 w-4" />
            <span>All Claims ({claims.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("approved")}
            className={`flex items-center gap-2 rounded-xl px-3.5 py-1.5 text-xs font-bold whitespace-nowrap active:scale-95 transition cursor-pointer ${activeTab === "approved"
              ? "bg-primary text-primary-foreground shadow-xs"
              : "text-muted hover:bg-surface-muted hover:text-foreground"
              }`}
          >
            <CheckCircle className="h-4 w-4 text-emerald-500" />
            <span>Approved Claims ({approvedClaims.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("advances")}
            className={`flex items-center gap-2 rounded-xl px-3.5 py-1.5 text-xs font-bold whitespace-nowrap active:scale-95 transition cursor-pointer ${activeTab === "advances"
              ? "bg-primary text-primary-foreground shadow-xs"
              : "text-muted hover:bg-surface-muted hover:text-foreground"
              }`}
          >
            <Wallet className="h-4 w-4" />
            <span>Received Advances ({advances.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("settlements")}
            className={`flex items-center gap-2 rounded-xl px-3.5 py-1.5 text-xs font-bold whitespace-nowrap active:scale-95 transition cursor-pointer ${activeTab === "settlements"
              ? "bg-primary text-primary-foreground shadow-xs"
              : "text-muted hover:bg-surface-muted hover:text-foreground"
              }`}
          >
            <CreditCard className="h-4 w-4" />
            <span>Settlements &amp; Payments ({settlements.length})</span>
          </button>
        </div>

        {/* Date Filter Bar on Tabs Panel */}
        <div className="flex items-center gap-1.5 text-xs flex-wrap pt-2 lg:pt-0 border-t lg:border-t-0 border-border">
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
          {(hasFiltered || fromDate || toDate) && (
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

      {/* ================= TAB 1: PASSBOOK LEDGER ================= */}
      {activeTab === "passbook" && (
        <div className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden">
          <div className="p-4 border-b border-border bg-surface-muted/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-foreground">Chronological Passbook Timeline</h2>
              <p className="text-[11px] text-muted">
                Every advance disbursed, claim approved, offset executed, and direct payment entry.
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              {/* Table-level Download Buttons */}
              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={downloadingPdf || isLoading}
                className="inline-flex items-center gap-1.5 rounded-lg border border-primary/30 bg-primary/10 px-2.5 py-1 text-xs font-bold text-primary hover:bg-primary/20 active:scale-95 transition cursor-pointer disabled:opacity-50"
                title="Download Statement PDF on Letterhead"
              >
                <Download className={`h-3.5 w-3.5 ${downloadingPdf ? "animate-bounce" : ""}`} />
                <span>{downloadingPdf ? "PDF…" : "PDF"}</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadExcel}
                disabled={downloadingExcel || isLoading}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/20 active:scale-95 transition cursor-pointer disabled:opacity-50"
                title="Export Statement to Excel (.xlsx)"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>{downloadingExcel ? "Excel…" : "Excel"}</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadCsv}
                disabled={downloadingCsv || isLoading}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1 text-xs font-bold text-foreground hover:bg-surface-muted active:scale-95 transition cursor-pointer disabled:opacity-50"
                title="Export Statement to CSV"
              >
                <FileText className="h-3.5 w-3.5 text-muted" />
                <span>{downloadingCsv ? "CSV…" : "CSV"}</span>
              </button>

              <span className="text-xs font-mono font-bold text-primary ml-2">
                Running Balance: {formatCurrency(netBalance)}
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-muted">
              <thead className="border-b border-border bg-surface-muted/60 text-[11px] font-semibold uppercase text-foreground">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Event Type</th>
                  <th className="px-4 py-3">Reference #</th>
                  <th className="px-4 py-3">Description</th>
                  <th className="px-4 py-3">Method / Ref</th>
                  <th className="px-4 py-3 text-right">Debit (Adv/Paid)</th>
                  <th className="px-4 py-3 text-right">Credit (Sanctioned)</th>
                  <th className="px-4 py-3 text-right">Net Balance</th>
                  <th className="px-4 py-3 text-right">Approved By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {entries.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-muted text-xs">
                      No ledger transactions found in this employee&apos;s passbook for the selected period.
                    </td>
                  </tr>
                ) : (
                  getPaginatedSlice(entries, "passbook").map((item: any, idx: number) => {
                    const isDebit = item.debit > 0;
                    const isCredit = item.credit > 0;
                    const approver = item.approved_by || item.settled_by || item.disbursed_by || item.refunded_by;
                    const hasDeduction = item.claimed_amount != null && item.approved_amount != null && item.claimed_amount > item.approved_amount;

                    return (
                      <tr key={item.id || idx} className="hover:bg-surface-muted/30 transition">
                        <td className="px-4 py-3 whitespace-nowrap font-medium text-foreground">
                          <div>{formatPlanDate(item.date)}</div>
                          {hasTimeComponent(item.date) && (
                            <div className="text-[10px] text-muted font-mono font-normal">
                              {formatTimeWithSeconds(item.date)}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span
                            className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${item.type === "ADVANCE_DISBURSED"
                              ? "bg-purple-500/10 text-purple-700 dark:text-purple-300 border border-purple-500/20"
                              : item.type === "ADVANCE_REFUND"
                                ? "bg-teal-500/10 text-teal-700 dark:text-teal-300 border border-teal-500/20"
                                : item.type === "EXPENSE_APPROVED"
                                  ? "bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-500/20"
                                  : item.type === "SETTLEMENT_ADVANCE_OFFSET"
                                    ? "bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20"
                                    : item.type === "PAYMENT_ENTRY"
                                      ? "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-500/20"
                                      : item.type === "SETTLEMENT_DIRECT_PAYOUT"
                                        ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20"
                                        : "bg-surface-muted text-muted"
                              }`}
                          >
                            {item.type === "ADVANCE_REFUND" ? "Advance Refund" : item.type === "PAYMENT_ENTRY" ? "Payment Entry" : item.category || item.type}
                          </span>
                          {item.is_amended && (
                            <span className="ml-1 inline-block px-1.5 py-0.2 rounded text-[9px] font-bold bg-amber-500/10 text-amber-600 border border-amber-500/20">
                              Amended
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px] font-bold text-foreground whitespace-nowrap">
                          {item.reference_number || "—"}
                        </td>
                        <td className="px-4 py-3 max-w-xs text-foreground font-medium truncate">
                          {item.description || "—"}
                        </td>
                        <td className="px-4 py-3 text-[11px] whitespace-nowrap">
                          {item.payment_method || "—"}
                          {item.transaction_reference && (
                            <span className="block text-[10px] text-muted font-mono">
                              {item.transaction_reference}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-purple-600 dark:text-purple-400 whitespace-nowrap">
                          {isDebit ? formatCurrency(item.debit) : "—"}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          {isCredit ? (
                            <div>
                              <span className="font-bold text-sky-600 dark:text-sky-400 block">
                                {formatCurrency(item.credit)}
                              </span>
                              {hasDeduction && (
                                <span className="text-[10px] text-muted block">
                                  Claimed: <s className="text-muted-foreground">{formatCurrency(item.claimed_amount)}</s>{" "}
                                  <span className="text-rose-500 font-semibold">(-{formatCurrency(item.disallowed_amount || (item.claimed_amount - item.approved_amount))})</span>
                                </span>
                              )}
                            </div>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td
                          className={`px-4 py-3 text-right font-black whitespace-nowrap ${item.running_balance > 0
                            ? "text-emerald-600 dark:text-emerald-400"
                            : item.running_balance < 0
                              ? "text-rose-600 dark:text-rose-400"
                              : "text-foreground"
                            }`}
                        >
                          {formatCurrency(Math.abs(item.running_balance))}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          {approver ? (
                            <span className="text-xs font-semibold text-foreground">
                              {typeof approver === "object" ? approver.name || approver.email : approver}
                            </span>
                          ) : (
                            <span className="text-muted text-[11px]">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          {renderTablePagination("passbook", entries.length)}
        </div>
      )}

      {/* ================= TAB 2: ALL CLAIMS ================= */}
      {activeTab === "claims" && (() => {
        const normalizedClaims = filteredClaims.map((rawClaim: any) => ({
          ...rawClaim,
          sales_user: rawClaim.sales_user || user || userId,
        }));
        const activeList =
          selectedClaimIds.size > 0
            ? normalizedClaims.filter((c: any) => selectedClaimIds.has(String(c._id || c.id)))
            : normalizedClaims;
        const authClaims = activeList.filter((c: any) => canAuthorizeExpenseRecord(authUser, c));
        const authIds = authClaims.map((c: any) => String(c._id || c.id));
        const authAmt = authClaims.reduce((s: number, c: any) => s + (Number(c.amount) || 0), 0);
        const apprClaims = activeList.filter((c: any) => canApproveExpenseRecord(authUser, c));
        const apprIds = apprClaims.map((c: any) => String(c._id || c.id));
        const apprAmt = apprClaims.reduce((s: number, c: any) => s + (Number(c.amount) || 0), 0);
        const rejClaims = activeList.filter((c: any) => canRejectExpenseRecord(authUser, c));
        const rejIds = rejClaims.map((c: any) => String(c._id || c.id));
        const rejAmt = rejClaims.reduce((s: number, c: any) => s + (Number(c.amount) || 0), 0);
        const revClaims = activeList.filter((c: any) => canRevertRejectedExpenseRecord(authUser, c));
        const revIds = revClaims.map((c: any) => String(c._id || c.id));
        const revAmt = revClaims.reduce((s: number, c: any) => s + (Number(c.amount) || 0), 0);

        const pagedClaims = getPaginatedSlice(normalizedClaims, "claims");
        const isBulkEligible = (c: any) =>
          canAuthorizeExpenseRecord(authUser, c) ||
          canApproveExpenseRecord(authUser, c) ||
          canRejectExpenseRecord(authUser, c) ||
          canRevertRejectedExpenseRecord(authUser, c);
        const pagedEligibleIds = pagedClaims
          .filter(isBulkEligible)
          .map((c: any) => String(c._id || c.id));
        const allPageSelected =
          pagedEligibleIds.length > 0 && pagedEligibleIds.every((id) => selectedClaimIds.has(id));
        const hasAnyBulk =
          !isCurrentFinanceMode &&
          (authIds.length > 0 || apprIds.length > 0 || rejIds.length > 0 || revIds.length > 0);
        const scopeLabel = selectedClaimIds.size > 0 ? "Selected" : "All";

        return (
        <div className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden space-y-3">
          <div className="p-4 border-b border-border bg-surface-muted/30 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-foreground">Submitted Expense Claims</h2>
              <p className="text-[11px] text-muted">
                All daily travel, visit, food, and lodging expenses filed by {user?.name}.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {hasAnyBulk && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {selectedClaimIds.size > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedClaimIds(new Set())}
                      className="text-[11px] font-semibold text-muted hover:text-foreground underline cursor-pointer mr-1"
                    >
                      Clear ({selectedClaimIds.size})
                    </button>
                  )}
                  {authIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setBulkExpenseTarget({
                          mode: "authorize",
                          expenseIds: authIds,
                          expenses: authClaims,
                          totalAmount: authAmt,
                          userName: user?.name,
                        })
                      }
                      className="rounded-lg bg-indigo-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-indigo-700 transition cursor-pointer"
                    >
                      Authorize {scopeLabel} ({authIds.length})
                    </button>
                  )}
                  {apprIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setBulkExpenseTarget({
                          mode: "approve",
                          expenseIds: apprIds,
                          expenses: apprClaims,
                          totalAmount: apprAmt,
                          userName: user?.name,
                        })
                      }
                      className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700 transition cursor-pointer"
                    >
                      Approve {scopeLabel} ({apprIds.length})
                    </button>
                  )}
                  {rejIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setBulkExpenseTarget({
                          mode: "reject",
                          expenseIds: rejIds,
                          expenses: rejClaims,
                          totalAmount: rejAmt,
                          userName: user?.name,
                        })
                      }
                      className="rounded-lg bg-rose-500/15 border border-rose-500/30 px-2.5 py-1.5 text-[11px] font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-500/25 transition cursor-pointer"
                    >
                      Reject {scopeLabel} ({rejIds.length})
                    </button>
                  )}
                  {revIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setBulkExpenseTarget({
                          mode: "revert",
                          expenseIds: revIds,
                          expenses: revClaims,
                          totalAmount: revAmt,
                          userName: user?.name,
                        })
                      }
                      className="rounded-lg bg-amber-500/15 border border-amber-500/30 px-2.5 py-1.5 text-[11px] font-bold text-amber-700 dark:text-amber-400 hover:bg-amber-500/25 transition cursor-pointer"
                    >
                      Restore {scopeLabel} ({revIds.length})
                    </button>
                  )}
                </div>
              )}

              {/* Status Filter */}
              <div className="flex items-center gap-1.5">
                <Filter className="h-3.5 w-3.5 text-muted" />
                <select
                  value={claimStatusFilter}
                  onChange={(e) => {
                    setClaimStatusFilter(e.target.value);
                    setTablePages((prev) => ({ ...prev, claims: 1 }));
                  }}
                  className="rounded-xl border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-foreground focus:border-primary focus:outline-none transition"
                >
                  <option value="all">All Statuses ({claims.length})</option>
                  <option value="submitted">Submitted / Pending Approval</option>
                  <option value="approved">Approved</option>
                  <option value="rejected">Rejected</option>
                  <option value="draft">Draft</option>
                </select>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-muted">
              <thead className="border-b border-border bg-surface-muted/60 text-[11px] font-semibold uppercase text-foreground">
                <tr>
                  {!isCurrentFinanceMode && (
                    <th className="px-3 py-3 w-9">
                      {pagedEligibleIds.length > 0 ? (
                        <input
                          type="checkbox"
                          checked={allPageSelected}
                          onChange={() => {
                            setSelectedClaimIds((prev) => {
                              const next = new Set(prev);
                              if (allPageSelected) {
                                pagedEligibleIds.forEach((id) => next.delete(id));
                              } else {
                                pagedEligibleIds.forEach((id) => next.add(id));
                              }
                              return next;
                            });
                          }}
                          className="h-3.5 w-3.5 rounded border-border text-primary focus:ring-primary cursor-pointer"
                          aria-label="Select all claims on this page"
                        />
                      ) : null}
                    </th>
                  )}
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Description / Breakdown</th>
                  <th className="px-4 py-3">Receipts</th>
                  <th className="px-4 py-3 text-right">Claimed</th>
                  <th className="px-4 py-3 text-right">Authorized</th>
                  <th className="px-4 py-3 text-right">Approved</th>
                  <th className="px-4 py-3 text-right">Variance</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Authorized By</th>
                  <th className="px-4 py-3">Approved By</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {normalizedClaims.length === 0 ? (
                  <tr>
                    <td colSpan={isCurrentFinanceMode ? 12 : 13} className="py-10 text-center text-muted">
                      No claims found for the selected period and filter.
                    </td>
                  </tr>
                ) : (
                  pagedClaims.map((claim: any) => {
                    const claimId = String(claim._id || claim.id);
                    const canAuthorize = canAuthorizeExpenseRecord(authUser, claim);
                    const canApprove = canApproveExpenseRecord(authUser, claim);
                    const canReject = canRejectExpenseRecord(authUser, claim);
                    const canRevert = canRevertRejectedExpenseRecord(authUser, claim);
                    const canAmendAuth = canAmendAuthorizationRecord(authUser, claim);
                    const canAmendAppr = canAmendApprovalRecord(authUser, claim);
                    const isApproved = claim.status === "approved";
                    const isAuthorized = claim.status === "authorized";
                    const approvedAmt = claim.approved_amount != null ? Number(claim.approved_amount) : (isApproved ? Number(claim.amount || 0) : null);
                    const authorizedAmt = claim.authorized_amount != null ? Number(claim.authorized_amount) : (isAuthorized || isApproved ? Number(claim.amount || 0) : null);
                    const claimedAmt = Number(claim.amount || 0);
                    const variance = approvedAmt != null ? Math.max(0, claimedAmt - approvedAmt) : 0;
                    const selectable = !isCurrentFinanceMode && isBulkEligible(claim);
                    const checked = selectable && selectedClaimIds.has(claimId);

                    return (
                      <tr key={claimId} className={`hover:bg-surface-muted/30 transition ${checked ? "bg-primary/5" : ""}`}>
                        {!isCurrentFinanceMode && (
                          <td className="px-3 py-3 w-9">
                            {selectable ? (
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => {
                                  setSelectedClaimIds((prev) => {
                                    const next = new Set(prev);
                                    if (next.has(claimId)) next.delete(claimId);
                                    else next.add(claimId);
                                    return next;
                                  });
                                }}
                                className="h-3.5 w-3.5 rounded border-border text-primary focus:ring-primary cursor-pointer"
                                aria-label={`Select claim ${claim.category}`}
                              />
                            ) : null}
                          </td>
                        )}
                        <td className="px-4 py-3 whitespace-nowrap font-medium text-foreground">
                          {formatPlanDate(claim.expense_date)}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span className="font-semibold text-foreground block">{claim.category}</span>
                          {claim.sub_category && (
                            <span className="text-[10px] text-muted block">{claim.sub_category}</span>
                          )}
                        </td>
                        <td className="px-4 py-3 max-w-xs text-foreground font-medium truncate">
                          {claim.description || "—"}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {claim.receipt_attachment ? (
                            <button
                              type="button"
                              onClick={() => {
                                const rawAtt = claim.receipt_attachment;
                                const url = typeof rawAtt === "string" ? rawAtt : rawAtt?.url || rawAtt?._id || rawAtt?.attachment_id;
                                const mime = typeof rawAtt === "string" ? undefined : rawAtt?.mime_type;
                                openPreview({
                                  name: `Receipt-${claim.category || "Expense"}`,
                                  url: resolvePublicAssetUrl(url, sessionToken),
                                  mime,
                                });
                              }}
                              className="inline-flex items-center gap-1 rounded bg-surface-muted border border-border px-2 py-1 text-[11px] text-foreground hover:border-primary/40 transition cursor-pointer"
                            >
                              <Eye className="h-3 w-3 text-primary" />
                              <span>View Receipt</span>
                            </button>
                          ) : (
                            <span className="text-muted text-[11px]">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-medium text-foreground whitespace-nowrap">
                          {formatCurrency(claimedAmt)}
                        </td>
                        <td className="px-4 py-3 text-right font-bold whitespace-nowrap">
                          {authorizedAmt != null ? (
                            <span className="text-indigo-600 dark:text-indigo-400">
                              {formatCurrency(authorizedAmt)}
                            </span>
                          ) : claim.status === "rejected" ? (
                            <span className="text-muted line-through">₹0.00</span>
                          ) : (
                            <span className="text-muted italic text-[11px]">Pending</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-bold whitespace-nowrap">
                          {approvedAmt != null ? (
                            <span className="text-emerald-600 dark:text-emerald-400">
                              {formatCurrency(approvedAmt)}
                            </span>
                          ) : claim.status === "rejected" ? (
                            <span className="text-muted line-through">₹0.00</span>
                          ) : (
                            <span className="text-muted italic text-[11px]">Pending</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          {variance > 0 ? (
                            <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-500/10 text-rose-600 border border-rose-500/20">
                              -{formatCurrency(variance)}
                            </span>
                          ) : (
                            <span className="text-muted text-[11px]">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {renderExpenseStatusBadge(claim.status, claim.is_amended, claim.is_authorization_amended)}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {claim.authorized_by ? (
                            <div>
                              <span className="font-semibold text-foreground block">
                                {typeof claim.authorized_by === "object"
                                  ? claim.authorized_by.name || claim.authorized_by.email
                                  : claim.authorized_by}
                              </span>
                              {claim.authorized_at && (
                                <span className="text-[10px] text-muted block">
                                  {formatPlanDate(claim.authorized_at)}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-muted text-[11px]">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {claim.approved_by ? (
                            <div>
                              <span className="font-semibold text-foreground block">
                                {typeof claim.approved_by === "object"
                                  ? claim.approved_by.name || claim.approved_by.email
                                  : claim.approved_by}
                              </span>
                              {claim.approved_at && (
                                <span className="text-[10px] text-muted block">
                                  {formatPlanDate(claim.approved_at)}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-muted text-[11px]">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            {canAuthorize && (
                              <button
                                type="button"
                                disabled={isAuthorizing}
                                onClick={() => handleAuthorizeClaim(claim)}
                                className="rounded bg-indigo-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-indigo-700 transition cursor-pointer"
                                title="Authorize Claim"
                              >
                                Authorize
                              </button>
                            )}
                            {canApprove && (
                              <button
                                type="button"
                                disabled={isApproving}
                                onClick={() => handleApproveClaim(claim)}
                                className="rounded bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700 transition cursor-pointer"
                                title="Approve Claim"
                              >
                                Approve
                              </button>
                            )}
                            {canReject && (
                              <button
                                type="button"
                                disabled={isRejecting}
                                onClick={() => handleRejectClaim(claim)}
                                className="rounded bg-rose-500/10 px-2.5 py-1 text-[11px] font-bold text-rose-500 hover:bg-rose-500/20 transition cursor-pointer"
                                title="Reject Claim"
                              >
                                Reject
                              </button>
                            )}
                            {canRevert && (
                              <button
                                type="button"
                                disabled={isReverting}
                                onClick={() =>
                                  setRevertExpenseTarget({
                                    planId: claim.work_plan?._id || claim.work_plan || "standalone",
                                    expense: claim,
                                  })
                                }
                                className="rounded border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-bold text-amber-700 dark:text-amber-400 hover:bg-amber-500/20 transition cursor-pointer"
                                title="Revert rejected claim back to submitted"
                              >
                                Revert
                              </button>
                            )}
                            {canAmendAuth && (
                              <button
                                type="button"
                                onClick={() => handleAmendAuthClaim(claim)}
                                className="inline-flex items-center gap-1 rounded bg-indigo-500/10 border border-indigo-500/20 px-2.5 py-1 text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/20 transition cursor-pointer"
                                title="Amend Authorization Amount or Revert to Submitted"
                              >
                                <Sliders className="h-3 w-3" />
                                <span>Amend Auth</span>
                              </button>
                            )}
                            {canAmendAppr && (
                              <button
                                type="button"
                                onClick={() =>
                                  setAmendTarget({
                                    type: "expense",
                                    planId: claim.work_plan?._id || claim.work_plan || "standalone",
                                    expense: claim,
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded bg-amber-500/10 border border-amber-500/20 px-2.5 py-1 text-[11px] font-bold text-amber-600 hover:bg-amber-500/20 transition cursor-pointer"
                                title="Amend Approval Amount or Revert"
                              >
                                <Sliders className="h-3 w-3" />
                                <span>Amend</span>
                              </button>
                            )}
                            {isApproved && claim.settlement_status === "settled" && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
                                Settled
                              </span>
                            )}
                            {!canAuthorize && !canApprove && !canReject && !canAmendAuth && !canAmendAppr && !(isApproved && claim.settlement_status === "settled") && (
                              <span className="text-muted text-[11px]">—</span>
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
          {renderTablePagination("claims", filteredClaims.length)}
        </div>
        );
      })()}

      {/* ================= TAB 3: APPROVED CLAIMS ================= */}
      {activeTab === "approved" && (
        <div className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden">
          <div className="p-4 border-b border-border bg-surface-muted/30 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-foreground">Approved Claims (Audit History)</h2>
              <p className="text-[11px] text-muted">
                Sanctioned claims that have been verified and approved by Admin.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-muted">
              <thead className="border-b border-border bg-surface-muted/60 text-[11px] font-semibold uppercase text-foreground">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Description</th>
                  <th className="px-4 py-3">Receipt</th>
                  <th className="px-4 py-3 text-right">Claimed</th>
                  <th className="px-4 py-3 text-right">Authorized</th>
                  <th className="px-4 py-3 text-right">Approved Amount</th>
                  <th className="px-4 py-3 text-right">Deduction / Cut</th>
                  <th className="px-4 py-3 text-right">Settled Amount</th>
                  <th className="px-4 py-3 text-right">Unsettled Balance</th>
                  <th className="px-4 py-3">Authorized By</th>
                  <th className="px-4 py-3">Approved By</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {approvedClaims.length === 0 ? (
                  <tr>
                    <td colSpan={13} className="py-10 text-center text-muted">
                      No approved claims pending for this employee for the selected period.
                    </td>
                  </tr>
                ) : (
                  getPaginatedSlice(approvedClaims, "approved").map((rawClaim: any) => {
                    const claim = {
                      ...rawClaim,
                      sales_user: rawClaim.sales_user || user || userId,
                    };
                    const claimId = claim._id || claim.id;
                    const canAmendAppr = canAmendApprovalRecord(authUser, claim);
                    const canAmendAuth = canAmendAuthorizationRecord(authUser, claim);
                    const canAmend = canAmendAppr || canAmendAuth;
                    const effectiveApproved = claim.approved_amount != null ? Number(claim.approved_amount) : Number(claim.amount || 0);
                    const effectiveAuthorized = claim.authorized_amount != null ? Number(claim.authorized_amount) : Number(claim.amount || 0);
                    const claimedAmt = Number(claim.amount || 0);
                    const deduction = Math.max(0, claimedAmt - effectiveApproved);
                    const unsettledAmt = Math.max(0, effectiveApproved - Number(claim.settled_amount || 0));

                    return (
                      <tr key={claimId} className="hover:bg-surface-muted/30 transition">
                        <td className="px-4 py-3 whitespace-nowrap font-medium text-foreground">
                          {formatPlanDate(claim.expense_date)}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap font-semibold text-foreground">
                          {claim.category}
                        </td>
                        <td className="px-4 py-3 max-w-xs text-foreground font-medium truncate">
                          {claim.description || "—"}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {claim.receipt_attachment ? (
                            <button
                              type="button"
                              onClick={() => {
                                const rawAtt = claim.receipt_attachment;
                                const url = typeof rawAtt === "string" ? rawAtt : rawAtt?.url || rawAtt?._id || rawAtt?.attachment_id;
                                const mime = typeof rawAtt === "string" ? undefined : rawAtt?.mime_type;
                                openPreview({
                                  name: `Receipt-${claim.category || "Expense"}`,
                                  url: resolvePublicAssetUrl(url, sessionToken),
                                  mime,
                                });
                              }}
                              className="inline-flex items-center gap-1 rounded bg-surface-muted border border-border px-2 py-1 text-[11px] text-foreground hover:border-primary/40 transition cursor-pointer"
                            >
                              <Eye className="h-3 w-3 text-primary" />
                              <span>Receipt</span>
                            </button>
                          ) : (
                            <span className="text-muted text-[11px]">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-medium text-muted-foreground whitespace-nowrap">
                          {formatCurrency(claimedAmt)}
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-indigo-600 dark:text-indigo-400 whitespace-nowrap">
                          {formatCurrency(effectiveAuthorized)}
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                          {formatCurrency(effectiveApproved)}
                          {claim.is_amended && (
                            <span className="ml-1.5 inline-block px-1.5 py-0.2 rounded text-[9px] font-bold bg-amber-500/10 text-amber-600 border border-amber-500/20">
                              Amended
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          {deduction > 0 ? (
                            <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-500/10 text-rose-600 border border-rose-500/20">
                              -{formatCurrency(deduction)}
                            </span>
                          ) : (
                            <span className="text-muted text-[11px]">₹0.00</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-medium text-muted whitespace-nowrap">
                          {formatCurrency(claim.settled_amount || 0)}
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-amber-600 dark:text-amber-400 whitespace-nowrap">
                          {formatCurrency(unsettledAmt)}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {claim.authorized_by ? (
                            <div>
                              <span className="font-semibold text-foreground block">
                                {typeof claim.authorized_by === "object"
                                  ? claim.authorized_by.name || claim.authorized_by.email
                                  : claim.authorized_by}
                              </span>
                              {claim.authorized_at && (
                                <span className="text-[10px] text-muted block">
                                  {formatPlanDate(claim.authorized_at)}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-muted text-[11px]">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span className="font-semibold text-foreground block">
                            {typeof claim.approved_by === "object"
                              ? claim.approved_by.name || claim.approved_by.email
                              : claim.approved_by || "Admin"}
                          </span>
                          {claim.approved_at && (
                            <span className="text-[10px] text-muted block">
                              {formatPlanDate(claim.approved_at)}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          {canAmend ? (
                            <button
                              type="button"
                              onClick={() =>
                                setAmendTarget({
                                  type: "expense",
                                  planId: claim.work_plan?._id || claim.work_plan || "standalone",
                                  expense: claim,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded bg-amber-500/10 border border-amber-500/20 px-2.5 py-1 text-[11px] font-bold text-amber-600 hover:bg-amber-500/20 transition cursor-pointer"
                              title={canAmendAuth && !canAmendAppr ? "Amend Authorized Amount (Revokes Admin Approval)" : "Amend Sanctioned Amount"}
                            >
                              <Sliders className="h-3 w-3" />
                              <span>Amend</span>
                            </button>
                          ) : claim.settlement_status === "settled" ? (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
                              Settled
                            </span>
                          ) : (
                            <span className="text-muted text-[11px]">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          {renderTablePagination("approved", approvedClaims.length)}
        </div>
      )}

      {/* ================= TAB 4: RECEIVED ADVANCES ================= */}
      {activeTab === "advances" && (
        <div className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden">
          <div className="p-4 border-b border-border bg-surface-muted/30 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-foreground">Tour &amp; Cash Advances</h2>
              <p className="text-[11px] text-muted">
                Advances sanctioned by Admin and disbursed by Finance for this employee.
              </p>
            </div>
            {isCurrentAdminMode && (
              <button
                type="button"
                onClick={() => setAdvanceModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-1.5 text-xs font-bold text-primary-foreground hover:bg-primary-hover transition cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>Sanction Advance</span>
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-muted">
              <thead className="border-b border-border bg-surface-muted/60 text-[11px] font-semibold uppercase text-foreground">
                <tr>
                  <th className="px-4 py-3">Adv Number</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Purpose</th>
                  <th className="px-4 py-3 text-right">Requested</th>
                  <th className="px-4 py-3 text-right">Approved</th>
                  <th className="px-4 py-3 text-right">Disbursed</th>
                  <th className="px-4 py-3 text-right">Refunded</th>
                  <th className="px-4 py-3 text-right">In Hand Balance</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Approved By</th>
                  <th className="px-4 py-3">Disbursed By</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {advances.length === 0 ? (
                  <tr>
                    <td colSpan={12} className="py-10 text-center text-muted">
                      No advances recorded for this employee for the selected period.
                    </td>
                  </tr>
                ) : (
                  getPaginatedSlice(advances, "advances").map((adv: any) => {
                    const advId = adv._id || adv.id;
                    const canDisburse = isCurrentFinanceMode && adv.status === "approved";
                    const inHand = adv.remaining_balance != null ? adv.remaining_balance : adv.disbursed_amount || 0;
                    const canRefund = isCurrentFinanceMode && (adv.status === "disbursed" || adv.status === "recovered") && inHand > 0;
                    const reqAmt = Number(adv.amount || 0);
                    const isApprovedOrBeyond = !["pending", "rejected"].includes(adv.status);
                    const appAmt = adv.approved_amount != null ? Number(adv.approved_amount) : (isApprovedOrBeyond ? reqAmt : null);

                    return (
                      <tr key={advId} className="hover:bg-surface-muted/30 transition">
                        <td className="px-4 py-3 font-mono font-bold text-foreground whitespace-nowrap">
                          {adv.advance_number}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap font-medium text-foreground">
                          {formatPlanDate(adv.request_date)}
                        </td>
                        <td className="px-4 py-3 max-w-xs text-foreground font-medium truncate">
                          {adv.purpose || "Tour Advance"}
                        </td>
                        <td className="px-4 py-3 text-right font-medium text-muted-foreground whitespace-nowrap">
                          {formatCurrency(reqAmt)}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          {appAmt != null ? (
                            <div>
                              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                                {formatCurrency(appAmt)}
                              </span>
                              {adv.is_amended && (
                                <span className="ml-1 inline-block px-1.5 py-0.2 rounded text-[9px] font-bold bg-amber-500/10 text-amber-600 border border-amber-500/20">
                                  Amended
                                </span>
                              )}
                              {appAmt !== reqAmt && (
                                <span className="block text-[10px] font-semibold text-rose-500">
                                  {appAmt < reqAmt ? `-${formatCurrency(reqAmt - appAmt)}` : `+${formatCurrency(appAmt - reqAmt)}`}
                                </span>
                              )}
                            </div>
                          ) : adv.status === "rejected" ? (
                            <span className="text-[11px] font-semibold text-rose-500">Rejected</span>
                          ) : (
                            <span className="text-[11px] text-muted italic">Pending Review</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-purple-600 dark:text-purple-400 whitespace-nowrap">
                          {adv.disbursed_amount ? formatCurrency(adv.disbursed_amount) : "—"}
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-teal-600 dark:text-teal-400 whitespace-nowrap">
                          {adv.refunded_amount ? formatCurrency(adv.refunded_amount) : "—"}
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-amber-600 dark:text-amber-400 whitespace-nowrap">
                          {adv.status === "disbursed" ? formatCurrency(inHand) : "—"}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span
                            className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${adv.status === "disbursed"
                              ? "bg-purple-500/10 text-purple-700 dark:text-purple-300"
                              : adv.status === "approved"
                                ? "bg-sky-500/10 text-sky-700 dark:text-sky-300"
                                : adv.status === "refunded"
                                  ? "bg-teal-500/10 text-teal-700 dark:text-teal-300"
                                  : adv.status === "settled"
                                    ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                                    : "bg-amber-500/10 text-amber-700 dark:text-amber-300"
                              }`}
                          >
                            {adv.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {adv.approved_by ? (
                            <span className="font-semibold text-foreground">
                              {typeof adv.approved_by === "object"
                                ? adv.approved_by.name || adv.approved_by.email
                                : adv.approved_by}
                            </span>
                          ) : (
                            <span className="text-muted text-[11px]">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {adv.disbursed_by ? (
                            <span className="font-semibold text-foreground">
                              {typeof adv.disbursed_by === "object"
                                ? adv.disbursed_by.name || adv.disbursed_by.email
                                : adv.disbursed_by}
                            </span>
                          ) : (
                            <span className="text-muted text-[11px]">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            {canDisburse && (
                              <button
                                type="button"
                                onClick={() => setDisburseTarget(adv)}
                                className="rounded bg-purple-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-purple-700 transition cursor-pointer"
                              >
                                Disburse
                              </button>
                            )}
                            {canRefund && (
                              <button
                                type="button"
                                onClick={() => setRefundTarget(adv)}
                                className="rounded bg-teal-600/10 border border-teal-600/20 px-2.5 py-1 text-[11px] font-bold text-teal-700 dark:text-teal-300 hover:bg-teal-600/20 transition cursor-pointer"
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
          {renderTablePagination("advances", advances.length)}
        </div>
      )}

      {/* ================= TAB 5: SETTLEMENTS & PAYOUTS ================= */}
      {activeTab === "settlements" && (
        <div className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden">
          <div className="p-4 border-b border-border bg-surface-muted/30 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-foreground">Settlement Vouchers &amp; Direct Payouts</h2>
              <p className="text-[11px] text-muted">
                Official Treasury vouchers executed for advance adjustments and reimbursements.
              </p>
            </div>
            {isCurrentFinanceMode && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-700 transition cursor-pointer"
                >
                  <CreditCard className="h-4 w-4" />
                  <span>+ Payment Entry</span>
                </button>
              </div>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-muted">
              <thead className="border-b border-border bg-surface-muted/60 text-[11px] font-semibold uppercase text-foreground">
                <tr>
                  <th className="px-4 py-3">Voucher #</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Mode</th>
                  <th className="px-4 py-3 text-right">Claim Settle Total</th>
                  <th className="px-4 py-3 text-right">Advance Offset</th>
                  <th className="px-4 py-3 text-right">Treasury Payment</th>
                  <th className="px-4 py-3">Method / Ref</th>
                  <th className="px-4 py-3">Settled By</th>
                  <th className="px-4 py-3 text-right">Voucher</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {settlements.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-10 text-center text-muted">
                      No settlements or payments processed for this employee for the selected period.
                    </td>
                  </tr>
                ) : (
                  getPaginatedSlice(settlements, "settlements").map((set: any) => {
                    const setId = set._id || set.id;

                    return (
                      <tr key={setId} className="hover:bg-surface-muted/30 transition">
                        <td className="px-4 py-3 font-mono font-bold text-foreground whitespace-nowrap">
                          {set.settlement_number}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap font-medium text-foreground">
                          {formatPlanDate(set.settlement_date)}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap capitalize">
                          <span
                            className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${set.settlement_mode === "payment_entry"
                              ? "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-500/20"
                              : "bg-surface-muted border border-border"
                              }`}
                          >
                            {set.settlement_mode === "payment_entry"
                              ? "Payment Entry"
                              : set.settlement_mode?.replace(/_/g, " ") || "Settlement"}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-foreground whitespace-nowrap">
                          {set.settlement_mode === "payment_entry"
                            ? "—"
                            : formatCurrency(set.total_claim_amount || 0)}
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-purple-600 dark:text-purple-400 whitespace-nowrap">
                          {set.advance_deduction_amount ? formatCurrency(set.advance_deduction_amount) : "—"}
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                          {set.direct_payment_amount ? formatCurrency(set.direct_payment_amount) : "—"}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span className="font-semibold text-foreground block">
                            {set.payment_method || "—"}
                          </span>
                          {set.transaction_reference && (
                            <span className="text-[10px] text-muted font-mono block">
                              {set.transaction_reference}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap font-semibold text-foreground">
                          {typeof set.settled_by === "object"
                            ? set.settled_by.name || set.settled_by.email
                            : set.settled_by || "Finance"}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setVoucherModalId(setId)}
                            className="inline-flex items-center gap-1 rounded bg-surface-muted border border-border px-2.5 py-1 text-[11px] font-bold text-foreground hover:border-primary/40 transition cursor-pointer"
                          >
                            <FileText className="h-3.5 w-3.5 text-primary" />
                            <span>Voucher</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          {renderTablePagination("settlements", settlements.length)}
        </div>
      )}

      {/* ================= MODALS ================= */}

      {/* 1. Direct Payment Entry Modal */}
      {paymentModalOpen && salesUserObj && (
        <PaymentEntryModal
          open={paymentModalOpen}
          onClose={() => setPaymentModalOpen(false)}
          user={salesUserObj}
          userOptions={userOptionsObj}
          onSuccess={() => refetch()}
        />
      )}

      {/* 2. Sanction / Direct Advance Modal */}
      {advanceModalOpen && salesUserObj && (
        <AdvanceFormModal
          open={advanceModalOpen}
          initialMode="direct_issue"
          isAdmin={true}
          isElevated={true}
          preselectedUserId={salesUserObj._id}
          executiveOptions={userOptionsObj}
          sessionToken={sessionToken}
          currentUserId={session?.user?._id || session?.user?.id}
          currentUserName={session?.user?.name}
          onClose={() => setAdvanceModalOpen(false)}
          onSuccess={() => {
            refetch();
            setAdvanceModalOpen(false);
          }}
        />
      )}

      {/* 3. Advance Disburse Modal */}
      {disburseTarget && (
        <AdvanceDisburseModal
          open={!!disburseTarget}
          advance={disburseTarget}
          onClose={() => setDisburseTarget(null)}
          onSuccess={() => {
            refetch();
            setDisburseTarget(null);
          }}
        />
      )}

      {/* 4. Advance Refund Modal */}
      {refundTarget && (
        <AdvanceRefundModal
          open={!!refundTarget}
          advance={refundTarget}
          sessionToken={sessionToken}
          onClose={() => setRefundTarget(null)}
          onSuccess={() => {
            refetch();
            setRefundTarget(null);
          }}
        />
      )}

      {/* 5. Settlement Voucher Modal */}
      {voucherModalId && (
        <SettlementVoucherModal
          open={!!voucherModalId}
          settlementId={voucherModalId}
          onClose={() => setVoucherModalId(null)}
        />
      )}

      {/* 6. File Preview Modal */}
      {previewDoc && (
        <FilePreviewModal
          doc={previewDoc}
          blobUrl={previewBlobUrl}
          loading={previewLoading}
          onClose={closePreview}
          onDownload={downloadFile}
        />
      )}

      {/* 6.5. Authorize Expense Modal */}
      {authorizeExpenseTarget && (
        <AuthorizeExpenseModal
          open={!!authorizeExpenseTarget}
          expense={authorizeExpenseTarget}
          isLoading={isAuthorizing}
          onConfirm={handleAuthorizeExpenseConfirm}
          onClose={() => setAuthorizeExpenseTarget(null)}
        />
      )}

      {/* 7. Approve Expense Modal */}
      {approveExpenseTarget && (
        <ApproveExpenseModal
          open={!!approveExpenseTarget}
          expense={approveExpenseTarget}
          isLoading={isApproving}
          onConfirm={handleApproveExpenseConfirm}
          onClose={() => setApproveExpenseTarget(null)}
        />
      )}

      {/* 8. Amend Expense Approval Modal */}
      {amendTarget && amendTarget.type === "expense" && (
        <AmendApprovalModal
          open={!!amendTarget}
          target={amendTarget}
          isLoading={isAmendingExpense}
          onConfirm={handleAmendConfirm}
          onClose={() => setAmendTarget(null)}
        />
      )}

      {/* 9. Reject Expense Modal */}
      {rejectExpenseTarget && (
        <RejectExpenseModal
          open={!!rejectExpenseTarget}
          isRejecting={isRejecting}
          onClose={() => setRejectExpenseTarget(null)}
          onConfirm={handleRejectExpenseConfirm}
        />
      )}

      {/* 10. Revert Rejected Expense Modal */}
      {revertExpenseTarget && (
        <RevertRejectedExpenseModal
          open={!!revertExpenseTarget}
          expense={revertExpenseTarget.expense}
          isReverting={isReverting}
          onClose={() => setRevertExpenseTarget(null)}
          onConfirm={handleRevertExpenseConfirm}
        />
      )}

      {/* 11. Bulk Expense Action Modal */}
      {bulkExpenseTarget && (
        <BulkExpenseActionModal
          open={!!bulkExpenseTarget}
          target={bulkExpenseTarget}
          isLoading={isBulkActionLoading}
          onClose={() => setBulkExpenseTarget(null)}
          onConfirm={handleBulkExpenseConfirm}
        />
      )}

      {/* 12. Direct Add Expense Claim Modal */}
      <ExpenseFormModal
        open={addClaimModalOpen}
        isSaving={isCreatingExpense}
        directMode={true}
        salesUserId={userId}
        onClose={() => setAddClaimModalOpen(false)}
        onConfirm={async (payload: ExpenseFormPayload) => {
          try {
            await createExpense({
              ...(payload as any),
              sales_user: userId,
            }).unwrap();
            toast.success(payload.status === "draft" ? "Saved claim as draft" : "Direct expense claim submitted");
            setAddClaimModalOpen(false);
            refetch();
          } catch (err: any) {
            toast.error(err?.data?.message || "Failed to create expense claim");
          }
        }}
      />
    </div>
  );
}
