"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  Banknote,
  RotateCcw,
  Globe,
  Users,
} from "lucide-react";
import { useExpensePageShell } from "@/components/expensePortal/shared/useExpensePageShell";
import { ExpenseBalancesTab } from "@/components/expensePortal/admin/governance/ExpenseBalancesTab";
import { ExecutiveLedgerDrawer } from "@/components/expensePortal/admin/governance/ExecutiveLedgerDrawer";
import { AdvanceRefundModal } from "@/components/expensePortal/finance/disbursements/AdvanceRefundModal";
import { PaymentEntryModal } from "@/components/expensePortal/finance/settlements/PaymentEntryModal";

export function LedgersPageView() {
  const shell = useExpensePageShell();
  const {
    isCurrentAdminMode,
    isCurrentFinanceMode,
    isCurrentManagerMode,
    isCurrentCoordinatorMode,
  } = shell.roleCtx;

  // Admin and Finance desks see Global Portal Users.
  // Manager and Coordinator desks see Elevated Users and can view their running ledgers.
  const isGlobalDesk = isCurrentAdminMode || isCurrentFinanceMode;
  const elevatedOnly = !isGlobalDesk;

  const [paymentEntryModalOpen, setPaymentEntryModalOpen] = useState<boolean>(false);
  const [refundModalOpen, setRefundModalOpen] = useState<boolean>(false);
  const [selectedUserForModal, setSelectedUserForModal] = useState<{
    _id: string;
    name: string;
    email?: string;
  } | null>(null);

  return (
    <div className="space-y-4 font-sans w-full max-w-full">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-card p-4 rounded-2xl border border-border shadow-2xs">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-lg sm:text-xl font-bold text-foreground">
              {isGlobalDesk
                ? "Global Portal Users & Passbooks"
                : "My Team Running Balances & Passbooks"}
            </h1>

            {/* Desk Mode Badge */}
            <span
              className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full border ${isCurrentFinanceMode
                ? "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-400 dark:border-indigo-800"
                : isCurrentAdminMode
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-400 dark:border-emerald-800"
                  : "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/50 dark:text-purple-400 dark:border-purple-800"
                }`}
            >
              {isCurrentFinanceMode
                ? "Finance Global Treasury"
                : isCurrentAdminMode
                  ? "Admin Global Governance"
                  : isCurrentManagerMode
                    ? "Manager Reporting Team"
                    : "Coordinator Reporting Team"}
            </span>

            {/* Scope Badge (Admin/Finance see Global Portal Users; Manager/Coordinator see Reporting Team) */}
            {isGlobalDesk ? (
              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border border-indigo-500/30">
                <Globe className="h-3 w-3" />
                <span>Global Portal Users</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border border-indigo-500/30">
                <Users className="h-3 w-3" />
                <span>My Reporting Team</span>
              </span>
            )}
          </div>

          <p className="text-[11px] sm:text-xs text-muted mt-0.5">
            {isGlobalDesk
              ? "Enterprise-wide running debit & credit passbooks across all active portal users. Click any user to view their complete passbook, issue advances, or record payments & refunds."
              : "Running debit & credit ledger accounts for all team members reporting to your profile. Click any member to view their complete passbook, inspect advances, or review claim settlements."}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Finance Action: Record Payment Entry */}
          {isCurrentFinanceMode && shell.perms.canSettleClaims && (
            <button
              type="button"
              onClick={() => {
                const exec = shell.executiveOptions.find((e) => e.id === shell.selectedExecutive);
                setSelectedUserForModal(exec ? { _id: exec.id, name: exec.name } : null);
                setPaymentEntryModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-3.5 py-2 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/20 active:scale-95 transition cursor-pointer"
            >
              <Banknote className="h-4 w-4" />
              <span>+ Record Payment</span>
            </button>
          )}

          {/* Finance Action: Record Refund */}
          {isCurrentFinanceMode && shell.perms.canSettleClaims && (
            <button
              type="button"
              onClick={() => {
                const exec = shell.executiveOptions.find((e) => e.id === shell.selectedExecutive);
                setSelectedUserForModal(exec ? { _id: exec.id, name: exec.name } : null);
                setRefundModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-purple-500/30 bg-purple-500/10 px-3.5 py-2 text-xs font-semibold text-purple-600 dark:text-purple-400 hover:bg-purple-500/20 active:scale-95 transition cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              <span>+ Record Refund</span>
            </button>
          )}

          {/* Quick open self passbook */}
          {shell.currentUser?._id && (
            <Link
              href={`/dashboard/ledgers/${shell.currentUser._id}/passbook-ledger`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-3.5 py-2 text-xs font-semibold text-foreground hover:bg-surface-muted active:scale-95 transition cursor-pointer"
            >
              <BookOpen className="h-4 w-4" />
              <span>My Passbook</span>
            </Link>
          )}
        </div>
      </div>

      {/* Balances Tab Content - loads automatically without requiring date/data filter */}
      <ExpenseBalancesTab
        currentUser={shell.currentUser}
        ownershipScope={shell.ownershipScope}
        selectedExecutive={shell.selectedExecutive}
        setSelectedExecutive={shell.setSelectedExecutive}
        executiveOptions={shell.executiveOptions}
        elevatedOnly={elevatedOnly}
        onOpenLedger={(userId, userName) => shell.setLedgerTarget({ userId, userName })}
        onOpenPaymentModal={
          isCurrentFinanceMode
            ? (user) => {
              setSelectedUserForModal(user);
              setPaymentEntryModalOpen(true);
            }
            : undefined
        }
        onOpenRefundModal={
          isCurrentFinanceMode
            ? (user) => {
              setSelectedUserForModal(user);
              setRefundModalOpen(true);
            }
            : undefined
        }
      />

      {/* Ledger Drawer */}
      {shell.ledgerTarget && (
        <ExecutiveLedgerDrawer
          open={!!shell.ledgerTarget}
          userId={shell.ledgerTarget.userId}
          userName={shell.ledgerTarget.userName}
          executiveOptions={shell.executiveOptions}
          sessionToken={shell.sessionToken}
          isFinanceMode={isCurrentFinanceMode}
          onClose={() => shell.setLedgerTarget(null)}
        />
      )}

      {/* Direct Payment Entry Modal */}
      {paymentEntryModalOpen && (
        <PaymentEntryModal
          open={paymentEntryModalOpen}
          user={selectedUserForModal}
          userOptions={shell.executiveOptions}
          onClose={() => {
            setPaymentEntryModalOpen(false);
            setSelectedUserForModal(null);
            shell.refetchKpis();
          }}
          onSuccess={() => {
            setPaymentEntryModalOpen(false);
            setSelectedUserForModal(null);
            shell.refetchKpis();
          }}
        />
      )}

      {/* Record Advance Refund Modal */}
      {refundModalOpen && (
        <AdvanceRefundModal
          open={refundModalOpen}
          user={selectedUserForModal}
          userOptions={shell.executiveOptions}
          sessionToken={shell.sessionToken}
          onClose={() => {
            setRefundModalOpen(false);
            setSelectedUserForModal(null);
            shell.refetchKpis();
          }}
          onSuccess={() => {
            setRefundModalOpen(false);
            setSelectedUserForModal(null);
            shell.refetchKpis();
          }}
        />
      )}
    </div>
  );
}
