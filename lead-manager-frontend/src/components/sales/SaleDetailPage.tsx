"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Receipt,
  ArrowLeft,
  FileText,
  Users,
  PackageCheck,
  Wallet,
  Plus,
  Loader2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  useGetSaleByIdQuery,
  useRecordSalePaymentMutation,
  useCreateOrderFromSaleMutation,
} from "@/store/api";
import { formatCurrencyINR } from "@/components/quotations/quotationUtils";
import { LargeModalPortal } from "@/components/portal/shared/LargeModalPortal";

export function SaleDetailPage({ id, portalHome = "/dashboard" }: { id: string; portalHome?: string }) {
  const { data: res, isLoading, refetch } = useGetSaleByIdQuery(id);
  const [recordPayment, { isLoading: isRecordingPayment }] = useRecordSalePaymentMutation();
  const [createOrder, { isLoading: isCreatingOrder }] = useCreateOrderFromSaleMutation();

  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [payAmount, setPayAmount] = useState("");
  const [payMode, setPayMode] = useState("Bank Transfer");
  const [payRef, setPayRef] = useState("");
  const [payDate, setPayDate] = useState(new Date().toISOString().slice(0, 10));
  const [payRemarks, setPayRemarks] = useState("");

  const sale = res?.data;

  if (isLoading) {
    return (
      <div className="rounded-2xl border border-border bg-card p-10 text-center text-sm text-muted">
        Loading sale details...
      </div>
    );
  }

  if (!sale) {
    return (
      <div className="rounded-2xl border border-border bg-card p-10 text-center text-sm text-muted">
        Sale record not found.
      </div>
    );
  }

  const quoteObj = typeof sale.quotation === "object" ? sale.quotation : null;
  const leadObj = typeof sale.lead === "object" ? sale.lead : null;
  const orderObj = typeof sale.order_id === "object" ? sale.order_id : null;

  const handleCreateOrder = async () => {
    try {
      await createOrder({ id: sale._id }).unwrap();
      toast.success("OPMS Order created and linked!");
      refetch();
    } catch (err: any) {
      toast.error(err?.data?.message || "Failed to create OPMS Order");
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(payAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      toast.error("Enter a valid payment amount");
      return;
    }
    try {
      await recordPayment({
        id: sale._id,
        amount: amt,
        payment_date: payDate,
        payment_mode: payMode,
        reference_no: payRef.trim() || undefined,
        remarks: payRemarks.trim() || undefined,
      }).unwrap();
      toast.success("Payment recorded!");
      setPaymentModalOpen(false);
      setPayAmount("");
      setPayRef("");
      setPayRemarks("");
      refetch();
    } catch (err: any) {
      toast.error(err?.data?.message || "Failed to record payment");
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4 shadow-2xs">
        <div className="flex items-center gap-3">
          <Link
            href={`${portalHome}/sales`}
            className="rounded-xl border border-border p-2 text-muted hover:bg-surface-muted hover:text-foreground transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-emerald-500/20 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <Receipt className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-lg font-bold text-foreground">{sale.sale_no}</h1>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                  sale.status === "cancelled"
                    ? "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
                    : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                }`}
              >
                {sale.status === "cancelled" ? "Cancelled" : "Active"}
              </span>
            </div>
            <p className="text-xs text-muted">
              {sale.customer_name} • Booked on{" "}
              {sale.sale_date ? new Date(sale.sale_date).toLocaleDateString("en-IN") : "—"}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {sale.status !== "cancelled" && sale.balance_amount > 0 && (
            <button
              type="button"
              onClick={() => {
                setPayAmount(String(sale.balance_amount));
                setPaymentModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Record Payment</span>
            </button>
          )}

          {!orderObj && sale.status !== "cancelled" && (
            <button
              type="button"
              onClick={handleCreateOrder}
              disabled={isCreatingOrder}
              className="inline-flex items-center gap-1.5 rounded-xl border border-primary/30 bg-primary/10 px-3.5 py-2 text-xs font-semibold text-primary hover:bg-primary/20 disabled:opacity-50 transition-colors cursor-pointer"
            >
              {isCreatingOrder ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <PackageCheck className="h-3.5 w-3.5" />}
              <span>Push to OPMS Order</span>
            </button>
          )}
        </div>
      </div>

      {/* Summary & Traceability Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-border bg-card p-4 shadow-2xs space-y-2.5 text-xs">
          <h3 className="font-bold text-foreground uppercase tracking-wider text-[11px] text-muted">
            Commercial &amp; PO Info
          </h3>
          <div className="flex justify-between">
            <span className="text-muted">Customer PO #</span>
            <span className="font-semibold text-foreground">{sale.customer_po_number || "—"}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted">PO Date</span>
            <span className="font-semibold text-foreground">
              {sale.customer_po_date ? new Date(sale.customer_po_date).toLocaleDateString("en-IN") : "—"}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted">Payment Terms</span>
            <span className="font-semibold text-foreground">{sale.payment_terms || "—"}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted">Primary Sales Rep</span>
            <span className="font-semibold text-foreground">
              {typeof sale.sales_person_user === "object"
                ? sale.sales_person_user?.name || sale.sales_person_name || "—"
                : sale.sales_person_name || "—"}
            </span>
          </div>
          <div className="flex justify-between items-start gap-2">
            <span className="text-muted shrink-0">Secondary Reps</span>
            <span className="font-medium text-foreground text-right">
              {Array.isArray(sale.secondary_sales_persons) && sale.secondary_sales_persons.length > 0
                ? sale.secondary_sales_persons
                    .map((sr) => (typeof sr.user === "object" ? sr.user?.name : null) || sr.name || "Rep")
                    .join(", ")
                : "—"}
            </span>
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4 shadow-2xs space-y-2.5 text-xs">
          <h3 className="font-bold text-foreground uppercase tracking-wider text-[11px] text-muted">
            Pipeline &amp; Fulfillment Links
          </h3>
          <div className="flex justify-between items-center">
            <span className="text-muted">Source Quotation</span>
            {quoteObj ? (
              <Link
                href={`${portalHome}/quotations/${quoteObj._id}`}
                className="inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                <FileText className="h-3.5 w-3.5" />
                {quoteObj.quotation_no}
              </Link>
            ) : (
              <span>—</span>
            )}
          </div>
          <div className="flex justify-between items-center">
            <span className="text-muted">Source Lead</span>
            {leadObj ? (
              <Link
                href={`${portalHome}/leads/${leadObj._id}`}
                className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
              >
                <Users className="h-3.5 w-3.5" />
                {leadObj.lead_no || leadObj.name}
              </Link>
            ) : (
              <span>—</span>
            )}
          </div>
          <div className="flex justify-between items-center">
            <span className="text-muted">OPMS Order</span>
            {orderObj ? (
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
                <PackageCheck className="h-3.5 w-3.5" />
                {orderObj.order_no} ({orderObj.status})
              </span>
            ) : (
              <span className="text-muted">Not pushed yet</span>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4 shadow-2xs space-y-2.5 text-xs">
          <h3 className="font-bold text-foreground uppercase tracking-wider text-[11px] text-muted">
            Revenue &amp; Collection
          </h3>
          <div className="flex justify-between">
            <span className="text-muted">Quoted Value</span>
            <span className="font-medium text-foreground">{formatCurrencyINR(sale.quoted_total)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted">Booked Sale Value</span>
            <span className="font-bold text-foreground text-sm">{formatCurrencyINR(sale.grand_total)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted">Paid Amount</span>
            <span className="font-bold text-emerald-600 dark:text-emerald-400">
              {formatCurrencyINR(sale.paid_amount)}
            </span>
          </div>
          <div className="flex justify-between border-t border-border pt-2">
            <span className="font-semibold text-foreground">Balance Due</span>
            <span className="font-bold text-amber-600 dark:text-amber-400">
              {formatCurrencyINR(sale.balance_amount)}
            </span>
          </div>
        </div>
      </div>

      {/* Line Items */}
      <div className="rounded-2xl border border-border bg-card shadow-2xs overflow-hidden">
        <div className="border-b border-border px-4 py-3">
          <h3 className="text-sm font-bold text-foreground">Line Items ({sale.items?.length || 0})</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-surface-muted/40 text-[11px] font-semibold uppercase text-muted">
              <tr>
                <th className="px-4 py-2.5">Product / Description</th>
                <th className="px-4 py-2.5 text-right">Qty</th>
                <th className="px-4 py-2.5 text-right">Rate</th>
                <th className="px-4 py-2.5 text-right">Discount</th>
                <th className="px-4 py-2.5 text-right">GST</th>
                <th className="px-4 py-2.5 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {(sale.items || []).map((item, idx) => (
                <tr key={item._id || idx}>
                  <td className="px-4 py-2.5">
                    <div className="font-semibold text-foreground">{item.product_name}</div>
                    {item.hsn_code && <div className="text-[11px] text-muted">HSN: {item.hsn_code}</div>}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    {item.quantity} {item.unit || "Nos"}
                  </td>
                  <td className="px-4 py-2.5 text-right">{formatCurrencyINR(item.rate)}</td>
                  <td className="px-4 py-2.5 text-right">{formatCurrencyINR(item.discount_amount || 0)}</td>
                  <td className="px-4 py-2.5 text-right">
                    {formatCurrencyINR(item.total_gst_amount || 0)} ({item.gst_rate || 0}%)
                  </td>
                  <td className="px-4 py-2.5 text-right font-bold text-foreground">
                    {formatCurrencyINR(item.line_total)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Payment Ledger */}
      <div className="rounded-2xl border border-border bg-card shadow-2xs overflow-hidden">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <Wallet className="h-4 w-4 text-emerald-500" />
            <h3 className="text-sm font-bold text-foreground">Payment Ledger ({sale.payments?.length || 0})</h3>
          </div>
          {sale.status !== "cancelled" && sale.balance_amount > 0 && (
            <button
              type="button"
              onClick={() => {
                setPayAmount(String(sale.balance_amount));
                setPaymentModalOpen(true);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-xs font-semibold text-foreground hover:bg-surface-muted cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Payment</span>
            </button>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-surface-muted/40 text-[11px] font-semibold uppercase text-muted">
              <tr>
                <th className="px-4 py-2.5">Date</th>
                <th className="px-4 py-2.5">Mode</th>
                <th className="px-4 py-2.5">Reference</th>
                <th className="px-4 py-2.5">Remarks</th>
                <th className="px-4 py-2.5 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {!sale.payments || sale.payments.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-muted">
                    No payments recorded yet.
                  </td>
                </tr>
              ) : (
                sale.payments.map((p, idx) => (
                  <tr key={p._id || idx}>
                    <td className="px-4 py-2.5">
                      {p.payment_date ? new Date(p.payment_date).toLocaleDateString("en-IN") : "—"}
                    </td>
                    <td className="px-4 py-2.5 font-medium">{p.payment_mode}</td>
                    <td className="px-4 py-2.5 text-muted">{p.reference_no || "—"}</td>
                    <td className="px-4 py-2.5 text-muted">{p.remarks || "—"}</td>
                    <td className="px-4 py-2.5 text-right font-bold text-emerald-600 dark:text-emerald-400">
                      {formatCurrencyINR(p.amount)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Record Payment Modal */}
      {paymentModalOpen && (
        <LargeModalPortal>
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <h3 className="text-sm font-bold text-foreground">Record Payment Receipt</h3>
              <button
                type="button"
                onClick={() => setPaymentModalOpen(false)}
                className="rounded-lg p-1 text-muted hover:bg-surface-muted"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleRecordPayment} className="p-5 space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-foreground mb-1">Amount (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm font-semibold text-foreground"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-foreground mb-1">Payment Date</label>
                  <input
                    type="date"
                    required
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-foreground mb-1">Mode</label>
                  <select
                    value={payMode}
                    onChange={(e) => setPayMode(e.target.value)}
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                  >
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="UPI">UPI</option>
                    <option value="Cheque">Cheque</option>
                    <option value="Cash">Cash</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-foreground mb-1">Reference / UTR</label>
                <input
                  type="text"
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                  placeholder="UTR / Cheque No."
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                />
              </div>
              <div>
                <label className="block font-semibold text-foreground mb-1">Remarks</label>
                <input
                  type="text"
                  value={payRemarks}
                  onChange={(e) => setPayRemarks(e.target.value)}
                  placeholder="Optional note..."
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setPaymentModalOpen(false)}
                  className="rounded-xl border border-border px-4 py-2 font-semibold text-foreground hover:bg-surface-muted"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isRecordingPayment}
                  className="rounded-xl bg-emerald-600 px-4 py-2 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {isRecordingPayment ? "Saving..." : "Save Payment"}
                </button>
              </div>
            </form>
          </div>
        </div>
        </LargeModalPortal>
      )}
    </div>
  );
}
