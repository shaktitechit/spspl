"use client";

import React, { useState } from "react";
import { TrendingUp, BarChart3, Users, Package, Wallet, ArrowRight } from "lucide-react";
import {
  useGetSalesSummaryReportQuery,
  useGetSalesPerformanceReportQuery,
  useGetSalesMonthlyTrendsQuery,
  useGetSalesProductBreakdownQuery,
} from "@/store/api";
import { formatCurrencyINR } from "@/components/quotations/quotationUtils";

export function SalesReportsDashboard() {
  const [period, setPeriod] = useState("this_year");

  const { data: summaryRes, isLoading } = useGetSalesSummaryReportQuery({ period });
  const { data: perfRes } = useGetSalesPerformanceReportQuery({ period });
  const { data: trendsRes } = useGetSalesMonthlyTrendsQuery({ period });
  const { data: productRes } = useGetSalesProductBreakdownQuery({ period });

  const s = summaryRes?.data;
  const repRows = perfRes?.data || [];
  const trends = trendsRes?.data || [];
  const products = productRes?.data || [];

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4 shadow-2xs">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-emerald-500/20 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <TrendingUp className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-foreground tracking-tight">
              Sales &amp; Pipeline-to-Revenue Reports
            </h1>
            <p className="text-xs text-muted">
              End-to-end conversion yield from Leads (Pipeline) → Quotations (Commercial) → Actual Booked Sales.
            </p>
          </div>
        </div>

        <select
          value={period}
          onChange={(e) => setPeriod(e.target.value)}
          className="rounded-xl border border-border bg-background px-3.5 py-2 text-xs font-semibold text-foreground focus:border-primary focus:outline-none"
        >
          <option value="this_month">This Month</option>
          <option value="last_month">Last Month</option>
          <option value="this_quarter">This Quarter</option>
          <option value="this_year">This Financial Year</option>
          <option value="all_time">All Time</option>
        </select>
      </div>

      {/* Funnel Strip */}
      <div className="rounded-2xl border border-border bg-card p-4 shadow-2xs">
        <h2 className="text-xs font-bold uppercase tracking-wider text-muted mb-3">
          Pipeline → Commercial → Sales Funnel
        </h2>
        {isLoading ? (
          <div className="py-6 text-center text-xs text-muted">Loading funnel metrics...</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-stretch">
            <div className="rounded-xl border border-border bg-surface-muted/30 p-3.5">
              <div className="text-[11px] font-semibold text-muted flex items-center justify-between">
                <span>1. Pipeline Leads</span>
                <Users className="h-3.5 w-3.5 text-primary" />
              </div>
              <div className="mt-2 text-xl font-bold text-foreground">{s?.leads_count ?? 0}</div>
              <div className="mt-1 text-[11px] text-muted">
                Lead → Sale: <span className="font-semibold text-foreground">{s?.lead_to_sale_rate ?? 0}%</span>
              </div>
            </div>

            <div className="rounded-xl border border-border bg-surface-muted/30 p-3.5">
              <div className="text-[11px] font-semibold text-muted flex items-center justify-between">
                <span>2. Quoted Commercials</span>
                <BarChart3 className="h-3.5 w-3.5 text-indigo-500" />
              </div>
              <div className="mt-2 text-xl font-bold text-foreground">
                {formatCurrencyINR(s?.total_quoted_value ?? 0)}
              </div>
              <div className="mt-1 text-[11px] text-muted">
                {s?.total_quotes ?? 0} quotes • Quote → Sale: <span className="font-semibold text-foreground">{s?.quote_to_sale_rate ?? 0}%</span>
              </div>
            </div>

            <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3.5">
              <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 flex items-center justify-between">
                <span>3. Actual Booked Sales</span>
                <ArrowRight className="h-3.5 w-3.5 text-emerald-600" />
              </div>
              <div className="mt-2 text-xl font-bold text-emerald-700 dark:text-emerald-300">
                {formatCurrencyINR(s?.total_sales_value ?? 0)}
              </div>
              <div className="mt-1 text-[11px] text-emerald-700/80 dark:text-emerald-300/80">
                {s?.total_sales_count ?? 0} sales • Avg {formatCurrencyINR(s?.avg_deal_size ?? 0)}
              </div>
            </div>

            <div className="rounded-xl border border-sky-500/20 bg-sky-500/5 p-3.5">
              <div className="text-[11px] font-semibold text-sky-700 dark:text-sky-300 flex items-center justify-between">
                <span>4. Collected Revenue</span>
                <Wallet className="h-3.5 w-3.5 text-sky-600" />
              </div>
              <div className="mt-2 text-xl font-bold text-sky-700 dark:text-sky-300">
                {formatCurrencyINR(s?.total_collected ?? 0)}
              </div>
              <div className="mt-1 text-[11px] text-sky-700/80 dark:text-sky-300/80">
                Collection Rate: <span className="font-bold">{s?.collection_rate ?? 0}%</span>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Sales Rep Scorecard */}
        <div className="rounded-2xl border border-border bg-card shadow-2xs overflow-hidden">
          <div className="border-b border-border px-4 py-3 flex items-center gap-2">
            <Users className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-bold text-foreground">Sales Representative Actuals</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-surface-muted/40 text-[11px] font-semibold uppercase text-muted">
                <tr>
                  <th className="px-4 py-2.5">Sales Rep</th>
                  <th className="px-4 py-2.5 text-right">Sales</th>
                  <th className="px-4 py-2.5 text-right">Booked Value</th>
                  <th className="px-4 py-2.5 text-right">Collected</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {repRows.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-muted">
                      No sales data for this period.
                    </td>
                  </tr>
                ) : (
                  repRows.map((r: any, idx: number) => (
                    <tr key={r._id || idx}>
                      <td className="px-4 py-2.5 font-semibold text-foreground">{r.name}</td>
                      <td className="px-4 py-2.5 text-right">{r.sales_count}</td>
                      <td className="px-4 py-2.5 text-right font-bold">{formatCurrencyINR(r.booked_value)}</td>
                      <td className="px-4 py-2.5 text-right text-emerald-600 dark:text-emerald-400 font-semibold">
                        {formatCurrencyINR(r.collected_amount)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Monthly Trends */}
        <div className="rounded-2xl border border-border bg-card shadow-2xs overflow-hidden">
          <div className="border-b border-border px-4 py-3 flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-indigo-500" />
            <h3 className="text-sm font-bold text-foreground">Monthly Quoted vs. Booked Sales</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-surface-muted/40 text-[11px] font-semibold uppercase text-muted">
                <tr>
                  <th className="px-4 py-2.5">Month</th>
                  <th className="px-4 py-2.5 text-right">Quoted Value</th>
                  <th className="px-4 py-2.5 text-right">Booked Sales</th>
                  <th className="px-4 py-2.5 text-right">Collected</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {trends.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-muted">
                      No monthly trend data available.
                    </td>
                  </tr>
                ) : (
                  trends.map((t: any) => (
                    <tr key={t.month}>
                      <td className="px-4 py-2.5 font-semibold text-foreground">{t.month}</td>
                      <td className="px-4 py-2.5 text-right text-muted">
                        {formatCurrencyINR(t.quoted_value)} ({t.quotes_count})
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold text-emerald-600 dark:text-emerald-400">
                        {formatCurrencyINR(t.booked_value)} ({t.sales_count})
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold">
                        {formatCurrencyINR(t.collected_amount)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Product Breakdown */}
      <div className="rounded-2xl border border-border bg-card shadow-2xs overflow-hidden">
        <div className="border-b border-border px-4 py-3 flex items-center gap-2">
          <Package className="h-4 w-4 text-amber-500" />
          <h3 className="text-sm font-bold text-foreground">Top Products by Actual Sales Revenue</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-surface-muted/40 text-[11px] font-semibold uppercase text-muted">
              <tr>
                <th className="px-4 py-2.5">Product</th>
                <th className="px-4 py-2.5 text-right">Orders</th>
                <th className="px-4 py-2.5 text-right">Qty Sold</th>
                <th className="px-4 py-2.5 text-right">Avg Rate</th>
                <th className="px-4 py-2.5 text-right">Total Revenue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {products.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-muted">
                    No product sales recorded in this period.
                  </td>
                </tr>
              ) : (
                products.map((p: any, idx: number) => (
                  <tr key={idx}>
                    <td className="px-4 py-2.5 font-semibold text-foreground">{p.product_name}</td>
                    <td className="px-4 py-2.5 text-right">{p.sales_count}</td>
                    <td className="px-4 py-2.5 text-right">{p.total_quantity}</td>
                    <td className="px-4 py-2.5 text-right">{formatCurrencyINR(p.avg_rate)}</td>
                    <td className="px-4 py-2.5 text-right font-bold text-foreground">
                      {formatCurrencyINR(p.total_revenue)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
