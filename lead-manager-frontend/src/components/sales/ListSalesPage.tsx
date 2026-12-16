"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Receipt,
  Search,
  CheckCircle2,
  Clock,
  Wallet,
  AlertCircle,
  ChevronRight,
  ExternalLink,
  FileText,
  Users,
  PackageCheck,
} from "lucide-react";
import {
  useListSalesQuery,
  useGetSaleDashboardStatsQuery,
  type SaleRecord,
  type SaleStatus,
  type SalePaymentStatus,
} from "@/store/api";
import { formatCurrencyINR } from "@/components/quotations/quotationUtils";
import { TablePaginationBar } from "@/components/portal/shared/pagination/TablePaginationBar";
import { TableScrollContainer } from "@/components/portal/shared/TableScrollContainer";

const STATUS_BADGES: Record<string, { label: string; className: string }> = {
  active: { label: "Active", className: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300" },
  cancelled: { label: "Cancelled", className: "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300" },
};

const PAYMENT_BADGES: Record<SalePaymentStatus, { label: string; className: string }> = {
  paid: { label: "Paid", className: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300" },
  partial: { label: "Partial", className: "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300" },
  unpaid: { label: "Unpaid", className: "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300" },
};

export function ListSalesPage({ portalHome = "/dashboard" }: { portalHome?: string }) {
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [paymentFilter, setPaymentFilter] = useState("all");

  const { data: statsRes } = useGetSaleDashboardStatsQuery();
  const stats = statsRes?.data;

  const { data: salesRes, isLoading } = useListSalesQuery({
    page,
    limit,
    status: statusFilter,
    payment_status: paymentFilter,
    search: search.trim() || undefined,
  });

  const sales: SaleRecord[] = salesRes?.data || [];
  const pagination = salesRes?.pagination;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4 shadow-2xs">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-emerald-500/20 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <Receipt className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-foreground tracking-tight">Sales Orders &amp; Revenue</h1>
            <p className="text-xs text-muted">
              Track actual closed sales converted from accepted quotations, POs, and payment collections.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href={`${portalHome}/sales/pending`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-teal-500/30 bg-teal-500/10 px-3.5 py-2 text-xs font-semibold text-teal-700 dark:text-teal-300 hover:bg-teal-500/20 transition-colors"
          >
            <Clock className="h-3.5 w-3.5" />
            <span>Ready for Sales ({stats?.pending_accepted_quotes_count ?? 0})</span>
          </Link>
          <Link
            href={`${portalHome}/sales/reports`}
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground shadow-xs hover:bg-primary/90 transition-colors"
          >
            <span>Sales Reports</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-border bg-card p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-medium text-muted">
            <span>Total Booked Sales</span>
            <Receipt className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-2 text-xl font-bold text-foreground">
            {formatCurrencyINR(stats?.total_sales_value ?? 0)}
          </div>
          <div className="mt-1 text-[11px] text-muted">
            {stats?.total_sales_count ?? 0} active sales orders
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-medium text-muted">
            <span>Collected Revenue</span>
            <CheckCircle2 className="h-4 w-4 text-sky-500" />
          </div>
          <div className="mt-2 text-xl font-bold text-emerald-600 dark:text-emerald-400">
            {formatCurrencyINR(stats?.total_collected ?? 0)}
          </div>
          <div className="mt-1 text-[11px] text-muted">
            {stats?.paid_count ?? 0} paid • {stats?.partial_count ?? 0} partial
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-medium text-muted">
            <span>Receivable Balance</span>
            <Wallet className="h-4 w-4 text-amber-500" />
          </div>
          <div className="mt-2 text-xl font-bold text-amber-600 dark:text-amber-400">
            {formatCurrencyINR(stats?.total_balance ?? 0)}
          </div>
          <div className="mt-1 text-[11px] text-muted">
            {stats?.unpaid_count ?? 0} unpaid orders
          </div>
        </div>

        <Link
          href={`${portalHome}/sales/pending`}
          className="rounded-2xl border border-teal-500/20 bg-teal-500/5 p-4 shadow-2xs hover:bg-teal-500/10 transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-medium text-teal-700 dark:text-teal-300">
            <span>Accepted Quotes Pending</span>
            <AlertCircle className="h-4 w-4 text-teal-600" />
          </div>
          <div className="mt-2 text-xl font-bold text-teal-800 dark:text-teal-200">
            {formatCurrencyINR(stats?.pending_accepted_quotes_value ?? 0)}
          </div>
          <div className="mt-1 text-[11px] text-teal-700/80 dark:text-teal-300/80">
            {stats?.pending_accepted_quotes_count ?? 0} quotes ready to book →
          </div>
        </Link>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-3.5 shadow-2xs">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted" />
          <input
            type="text"
            placeholder="Search by Sale #, Customer, PO #, or Sales Rep..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-xl border border-border bg-background pl-9 pr-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="cancelled">Cancelled</option>
          </select>

          <select
            value={paymentFilter}
            onChange={(e) => {
              setPaymentFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
          >
            <option value="all">All Payments</option>
            <option value="paid">Paid</option>
            <option value="partial">Partial</option>
            <option value="unpaid">Unpaid</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden">
        {pagination && (
          <div className="border-b border-border">
            <TablePaginationBar
              startEntry={pagination.total === 0 ? 0 : (page - 1) * limit + 1}
              endEntry={Math.min(page * limit, pagination.total)}
              totalEntries={pagination.total}
              itemsPerPage={limit}
              onItemsPerPageChange={(val) => {
                setLimit(val);
                setPage(1);
              }}
              currentPage={page}
              totalPages={pagination.pages}
              onPageChange={(p) => setPage(p)}
            />
          </div>
        )}
        <TableScrollContainer>
          <table className="w-full text-left text-xs text-foreground">
            <thead className="border-b border-border bg-surface-muted/40 text-[11px] font-semibold uppercase tracking-wider text-muted">
              <tr>
                <th className="px-4 py-3">Sale # / Date</th>
                <th className="px-4 py-3">Customer / PO</th>
                <th className="px-4 py-3">Source Quote &amp; Lead</th>
                <th className="px-4 py-3">Primary Sales Rep</th>
                <th className="px-4 py-3">Secondary Sales Reps</th>
                <th className="px-4 py-3 text-right">Sale Value</th>
                <th className="px-4 py-3 text-right">Paid / Balance</th>
                <th className="px-4 py-3">Payment</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                <tr>
                  <td colSpan={10} className="px-4 py-10 text-center text-muted">
                    Loading sales orders...
                  </td>
                </tr>
              ) : sales.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-10 text-center text-muted">
                    No sales orders found. Accept a quotation and click &ldquo;Send to Sales&rdquo; to book your first sale.
                  </td>
                </tr>
              ) : (
                sales.map((sale) => {
                  const st = STATUS_BADGES[sale.status] || STATUS_BADGES.active;
                  const pay = PAYMENT_BADGES[sale.payment_status] || PAYMENT_BADGES.unpaid;
                  const quoteObj = typeof sale.quotation === "object" ? sale.quotation : null;
                  const leadObj = typeof sale.lead === "object" ? sale.lead : null;
                  const orderObj = typeof sale.order_id === "object" ? sale.order_id : null;

                  return (
                    <tr key={sale._id} className="hover:bg-surface-muted/30 transition-colors">
                      <td className="px-4 py-3">
                        <Link
                          href={`${portalHome}/sales/${sale._id}`}
                          className="font-bold text-primary hover:underline"
                        >
                          {sale.sale_no}
                        </Link>
                        <div className="text-[11px] text-muted mt-0.5">
                          {sale.sale_date ? new Date(sale.sale_date).toLocaleDateString("en-IN") : "—"}
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        <div className="font-semibold text-foreground">{sale.customer_name || "Customer"}</div>
                        {sale.customer_po_number && (
                          <div className="text-[11px] text-muted">PO: {sale.customer_po_number}</div>
                        )}
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-1">
                          {quoteObj && (
                            <Link
                              href={`${portalHome}/quotations/${quoteObj._id}`}
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                            >
                              <FileText className="h-3 w-3" />
                              {quoteObj.quotation_no}
                            </Link>
                          )}
                          {leadObj && (
                            <Link
                              href={`${portalHome}/leads/${leadObj._id}`}
                              className="inline-flex items-center gap-1 text-[11px] text-muted hover:text-foreground"
                            >
                              <Users className="h-3 w-3" />
                              {leadObj.lead_no || leadObj.name}
                            </Link>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        <div className="font-medium text-foreground">
                          {typeof sale.sales_person_user === "object"
                            ? sale.sales_person_user?.name || sale.sales_person_name || "—"
                            : sale.sales_person_name || "—"}
                        </div>
                        <div className="text-[11px] text-muted">{sale.department || ""}</div>
                      </td>

                      <td className="px-4 py-3">
                        {Array.isArray(sale.secondary_sales_persons) && sale.secondary_sales_persons.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {sale.secondary_sales_persons.map((sr, idx) => {
                              const srName =
                                (typeof sr.user === "object" ? sr.user?.name : null) || sr.name || "Rep";
                              return (
                                <span
                                  key={sr._id || idx}
                                  className="inline-flex rounded-full border border-border bg-surface-muted/50 px-2 py-0.5 text-[10px] font-medium text-foreground"
                                >
                                  {srName}
                                </span>
                              );
                            })}
                          </div>
                        ) : (
                          <span className="text-muted">—</span>
                        )}
                      </td>

                      <td className="px-4 py-3 text-right font-bold text-foreground">
                        {formatCurrencyINR(sale.grand_total)}
                      </td>

                      <td className="px-4 py-3 text-right">
                        <div className="font-semibold text-emerald-600 dark:text-emerald-400">
                          {formatCurrencyINR(sale.paid_amount)}
                        </div>
                        {sale.balance_amount > 0 && (
                          <div className="text-[11px] text-muted">
                            Bal: {formatCurrencyINR(sale.balance_amount)}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3">
                        <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold ${pay.className}`}>
                          {pay.label}
                        </span>
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-1 items-start">
                          <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold ${st.className}`}>
                            {st.label}
                          </span>
                          {orderObj && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-muted">
                              <PackageCheck className="h-3 w-3 text-emerald-500" />
                              {orderObj.order_no}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3 text-right">
                        <Link
                          href={`${portalHome}/sales/${sale._id}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-[11px] font-semibold text-foreground hover:bg-surface-muted transition-colors"
                        >
                          <span>View</span>
                          <ExternalLink className="h-3 w-3" />
                        </Link>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </TableScrollContainer>

        {pagination && (
          <div className="border-t border-border">
            <TablePaginationBar
              startEntry={pagination.total === 0 ? 0 : (page - 1) * limit + 1}
              endEntry={Math.min(page * limit, pagination.total)}
              totalEntries={pagination.total}
              itemsPerPage={limit}
              onItemsPerPageChange={(val) => {
                setLimit(val);
                setPage(1);
              }}
              currentPage={page}
              totalPages={pagination.pages}
              onPageChange={(p) => setPage(p)}
            />
          </div>
        )}
      </div>
    </div>
  );
}
