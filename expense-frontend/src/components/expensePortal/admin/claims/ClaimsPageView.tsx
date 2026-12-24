"use client";

import React, { useState } from "react";
import { FileSpreadsheet } from "lucide-react";
import { useExpensePageShell } from "@/components/expensePortal/shared/useExpensePageShell";
import { ExpenseClaimsTab } from "./ExpenseClaimsTab";
import { AuthorizeExpenseModal } from "@/components/expensePortal/admin/claims/AuthorizeExpenseModal";
import { ApproveExpenseModal } from "@/components/expensePortal/admin/claims/ApproveExpenseModal";
import { AmendApprovalModal } from "@/components/expensePortal/shared/AmendApprovalModal";
import { RejectExpenseModal } from "@/components/expensePortal/admin/claims/RejectExpenseModal";
import { RevertRejectedExpenseModal } from "@/components/expensePortal/admin/claims/RevertRejectedExpenseModal";
import { BulkExpenseActionModal } from "@/components/expensePortal/admin/claims/BulkExpenseActionModal";
import { SeniorRemarksModal } from "@/components/expensePortal/admin/claims/SeniorRemarksModal";
import { ClaimDirectiveThreadModal } from "@/components/expensePortal/admin/claims/ClaimDirectiveThreadModal";
import { FilePreviewModal } from "@/components/expensePortal/shared/FilePreviewModal";
import { DownloadExpensesModal } from "@/components/expensePortal/finance/reports/DownloadExpensesModal";

export function ClaimsPageView() {
  const shell = useExpensePageShell({ defaultCurrentMonth: true });
  const { isCurrentAdminMode, isCurrentFinanceMode, isCurrentElevatedMode, activeDesk } = shell.roleCtx;

  const [seniorRemarksTarget, setSeniorRemarksTarget] = useState<{
    planId: string;
    expenseId: string;
    title: string;
    currentStatus: string;
    assigneeName: string;
    remarks: string;
    history: any[];
  } | null>(null);

  const [selectedThreadItem, setSelectedThreadItem] = useState<any | null>(null);

  const deskTitle = isCurrentAdminMode
    ? "Expense Claims Sanction & Final Approval"
    : activeDesk === "manager"
    ? "Manager Claims Authorization Desk"
    : activeDesk === "coordinator"
    ? "Coordinator Claims Authorization Desk"
    : "Approved Claims & Audit";

  const deskBadge = isCurrentAdminMode
    ? "Admin Governance"
    : activeDesk === "manager"
    ? "Manager Desk"
    : activeDesk === "coordinator"
    ? "Coordinator Desk"
    : "Finance Settlement Queue";

  const deskDescription = isCurrentAdminMode
    ? "Inspect field staff daily visit receipts, review line manager authorizations, sanction approved claims, add audit directives, or reject with feedback."
    : isCurrentElevatedMode
    ? "Review submitted claims from your reporting team, adjust authorized amounts, add manager instructions, and forward authorized claims to Admin."
    : "Review claims audited by managers and admin. Process direct reimbursement payouts or advance offset settlements.";

  return (
    <div className="space-y-4 font-sans w-full max-w-full">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-card p-4 rounded-2xl border border-border shadow-2xs">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-lg sm:text-xl font-bold text-foreground">
              {deskTitle}
            </h1>
            <span
              className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full border ${isCurrentAdminMode
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-400 dark:border-emerald-800"
                  : isCurrentElevatedMode
                  ? "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-400 dark:border-indigo-800"
                  : "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-400 dark:border-amber-800"
                }`}
            >
              {deskBadge}
            </span>
          </div>
          <p className="text-[11px] sm:text-xs text-muted mt-0.5">
            {deskDescription}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => shell.setDownloadOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground hover:bg-surface-muted active:scale-95 transition cursor-pointer"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <span>Export Claims</span>
          </button>
        </div>
      </div>

      {/* Claims Tab Content */}
      <ExpenseClaimsTab
        currentUser={shell.currentUser}
        ownershipScope={shell.ownershipScope}
        selectedExecutive={shell.selectedExecutive}
        setSelectedExecutive={shell.setSelectedExecutive}
        executiveOptions={shell.executiveOptions}
        dateFrom={shell.dateFrom}
        setDateFrom={shell.setDateFrom}
        dateTo={shell.dateTo}
        setDateTo={shell.setDateTo}
        onOpenPreview={shell.openPreview}
        onOpenSeniorRemarks={!shell.roleCtx.isCurrentFinanceMode ? (target) => setSeniorRemarksTarget(target) : undefined}
        onOpenThread={!shell.roleCtx.isCurrentFinanceMode ? (item) => setSelectedThreadItem(item) : undefined}
        onOpenAuthorizeModal={shell.setAuthorizeExpenseTarget}
        onOpenApproveModal={shell.setApproveExpenseTarget}
        onOpenAmendModal={(target) => shell.setAmendTarget({ type: "expense", planId: target.planId, expense: target.expense })}
        onOpenRejectModal={shell.setRejectExpenseTarget}
        onOpenRevertModal={shell.setRevertExpenseTarget}
        onOpenBulkModal={shell.setBulkExpenseTarget}
        sessionToken={shell.sessionToken}
        isFinanceMode={shell.roleCtx.isCurrentFinanceMode}
      />

      {/* Modals */}
      {shell.authorizeExpenseTarget && (
        <AuthorizeExpenseModal
          open={!!shell.authorizeExpenseTarget}
          expense={shell.authorizeExpenseTarget}
          isLoading={shell.isAuthorizingExpense}
          onConfirm={shell.handleAuthorizeExpenseConfirm}
          onClose={() => shell.setAuthorizeExpenseTarget(null)}
        />
      )}

      {shell.approveExpenseTarget && (
        <ApproveExpenseModal
          open={!!shell.approveExpenseTarget}
          expense={shell.approveExpenseTarget}
          isLoading={shell.isApprovingExpense}
          onConfirm={shell.handleApproveExpenseConfirm}
          onClose={() => shell.setApproveExpenseTarget(null)}
        />
      )}

      {shell.amendTarget && shell.amendTarget.type === "expense" && (
        <AmendApprovalModal
          open={!!shell.amendTarget}
          target={shell.amendTarget}
          isLoading={shell.isAmendingExpense}
          onConfirm={shell.handleAmendConfirm}
          onClose={() => shell.setAmendTarget(null)}
        />
      )}

      {shell.rejectExpenseTarget && (
        <RejectExpenseModal
          open={!!shell.rejectExpenseTarget}
          isRejecting={shell.isRejectingExpense}
          onConfirm={shell.handleRejectExpenseConfirm}
          onClose={() => shell.setRejectExpenseTarget(null)}
        />
      )}

      {shell.revertExpenseTarget && (
        <RevertRejectedExpenseModal
          open={!!shell.revertExpenseTarget}
          expense={shell.revertExpenseTarget.expense}
          isReverting={shell.isRevertingExpense}
          onConfirm={shell.handleRevertExpenseConfirm}
          onClose={() => shell.setRevertExpenseTarget(null)}
        />
      )}

      {shell.bulkExpenseTarget && (
        <BulkExpenseActionModal
          open={!!shell.bulkExpenseTarget}
          target={shell.bulkExpenseTarget}
          isLoading={shell.isBulkExpenseLoading}
          onConfirm={shell.handleBulkExpenseConfirm}
          onClose={() => shell.setBulkExpenseTarget(null)}
        />
      )}

      {/* Senior Authority Remarks / Directive Modal (Admin only, not in finance queue) */}
      {!shell.roleCtx.isCurrentFinanceMode && seniorRemarksTarget && (
        <SeniorRemarksModal
          open={Boolean(seniorRemarksTarget)}
          title={seniorRemarksTarget.title}
          planId={seniorRemarksTarget.planId}
          itemId={seniorRemarksTarget.expenseId}
          currentStatus={seniorRemarksTarget.currentStatus}
          assigneeName={seniorRemarksTarget.assigneeName}
          initialRemarks={seniorRemarksTarget.remarks}
          authorityRemarksHistory={seniorRemarksTarget.history}
          onClose={() => setSeniorRemarksTarget(null)}
          onSuccess={() => {
            shell.refetchKpis();
          }}
        />
      )}

      {/* Senior Directive & Follow-up Thread Modal (Admin only, not in finance queue) */}
      {!shell.roleCtx.isCurrentFinanceMode && selectedThreadItem && (
        <ClaimDirectiveThreadModal
          open={Boolean(selectedThreadItem)}
          item={selectedThreadItem}
          onClose={() => setSelectedThreadItem(null)}
          onSuccess={() => {
            shell.refetchKpis();
          }}
        />
      )}

      {shell.downloadOpen && (
        <DownloadExpensesModal
          open={shell.downloadOpen}
          onClose={() => shell.setDownloadOpen(false)}
        />
      )}

      {shell.previewDoc && (
        <FilePreviewModal
          doc={shell.previewDoc}
          blobUrl={shell.previewBlobUrl}
          loading={shell.previewLoading}
          onClose={shell.closePreview}
          onDownload={shell.downloadFile}
        />
      )}
    </div>
  );
}
