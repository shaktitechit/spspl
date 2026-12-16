"use client";

import React, { useState } from "react";
import Link from "next/link";
import { CheckSquare, Search, ChevronRight, FileText, ArrowRight } from "lucide-react";
import {
  useListPendingSaleQuotationsQuery,
  type LeadQuotationRecord,
} from "@/store/api";
import { formatCurrencyINR } from "@/components/quotations/quotationUtils";
import { SendToSalesModal } from "./modals/SendToSalesModal";
import { TablePaginationBar } from "@/components/portal/shared/pagination/TablePaginationBar";
import { TableScrollContainer } from "@/components/portal/shared/TableScrollContainer";

export function PendingSalesQueuePage({ portalHome = "/dashboard" }: { portalHome?: string }) {
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [search, setSearch] = useState("");
  const [selectedQuote, setSelectedQuote] = useState<LeadQuotationRecord | null>(null);

  const { data, isLoading, refetch } = useListPendingSaleQuotationsQuery({
    page,
    limit,
    search: search.trim() || undefined,
  });

  const quotations: LeadQuotationRecord[] = data?.data || [];
  const pagination = data?.pagination;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4 shadow-2xs">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-teal-500/20 bg-teal-500/10 text-teal-600 dark:text-teal-400">
            <CheckSquare className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-foreground tracking-tight">Ready for Sales</h1>
            <p className="text-xs text-muted">
              Client-accepted quotations waiting to be booked as Sales Orders.
            </p>
          </div>
        </div>

        <Link
          href={`${portalHome}/sales`}
          className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface-muted/40 px-3.5 py-2 text-xs font-semibold text-foreground hover:bg-surface-muted transition-colors"
        >
          <span>View Booked Sales</span>
          <ChevronRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="rounded-2xl border border-border bg-card p-3.5 shadow-2xs">
        <div className="relative max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted" />
          <input
            type="text"
            placeholder="Search accepted quotations by Quote #, Customer, or Sales Rep..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-xl border border-border bg-background pl-9 pr-3 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
          />
        </div>
      </div>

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
                <th className="px-4 py-3">Quotation #</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Primary Sales Rep</th>
                <th className="px-4 py-3">Secondary Sales Reps</th>
                <th className="px-4 py-3 text-right">Quoted Value</th>
                <th className="px-4 py-3">Accepted On</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-muted">
                    Loading accepted quotations...
                  </td>
                </tr>
              ) : quotations.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-muted">
                    All accepted quotations have been sent to Sales!
                  </td>
                </tr>
              ) : (
                quotations.map((q) => (
                  <tr key={q._id} className="hover:bg-surface-muted/30 transition-colors">
                    <td className="px-4 py-3">
                      <Link
                        href={`${portalHome}/quotations/${q._id}`}
                        className="inline-flex items-center gap-1.5 font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        {q.quotation_no}
                      </Link>
                    </td>
                    <td className="px-4 py-3 font-semibold text-foreground">{q.customer_name || "Customer"}</td>
                    <td className="px-4 py-3 text-foreground font-medium">
                      {typeof q.sales_person_user === "object"
                        ? q.sales_person_user?.name || q.sales_person_name || "—"
                        : q.sales_person_name || "—"}
                    </td>
                    <td className="px-4 py-3">
                      {Array.isArray(q.secondary_sales_persons) && q.secondary_sales_persons.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {q.secondary_sales_persons.map((sr: any, idx: number) => {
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
                      {formatCurrencyINR(q.grand_total)}
                    </td>
                    <td className="px-4 py-3 text-muted">
                      {q.updatedAt ? new Date(q.updatedAt).toLocaleDateString("en-IN") : "—"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedQuote(q)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3 py-1.5 text-[11px] font-bold text-white shadow-2xs hover:bg-teal-700 transition-colors cursor-pointer"
                      >
                        <span>Send to Sales</span>
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    </td>
                  </tr>
                ))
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

      {selectedQuote && (
        <SendToSalesModal
          quotation={selectedQuote}
          open={Boolean(selectedQuote)}
          onClose={() => setSelectedQuote(null)}
          portalHome={portalHome}
          onSuccess={() => {
            setSelectedQuote(null);
            refetch();
          }}
        />
      )}
    </div>
  );
}
