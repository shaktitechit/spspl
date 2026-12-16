"use client";

import React, { useState, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  X,
  TrendingUp,
  CheckCircle2,
  Loader2,
  PackageCheck,
  Building2,
  Users,
  MapPin,
  FileText,
  ShoppingCart,
  Copy,
} from "lucide-react";
import { toast } from "sonner";
import {
  useCreateSaleFromQuotationMutation,
  useGetLeadQuotationQuery,
  type LeadQuotationRecord,
  type SaleRecord,
} from "@/store/api";
import { formatCurrencyINR } from "@/components/quotations/quotationUtils";
import { LargeModalPortal } from "@/components/portal/shared/LargeModalPortal";

export interface SendToSalesModalProps {
  quotation: LeadQuotationRecord;
  open: boolean;
  onClose: () => void;
  onSuccess?: (sale: SaleRecord) => void;
  portalHome?: string;
}

interface EditableItem {
  product?: string | null;
  product_name: string;
  description: string;
  hsn_code: string;
  quantity: number;
  unit: string;
  mrp: number;
  rate: number;
  discount_percent: number;
  gst_enabled: boolean;
  gst_rate: number;
  gst_text: string;
}

function round2(n: number) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

export function SendToSalesModal({
  quotation,
  open,
  onClose,
  onSuccess,
  portalHome = "/dashboard",
}: SendToSalesModalProps) {
  const router = useRouter();
  const [createSale, { isLoading }] = useCreateSaleFromQuotationMutation();

  const { data: fullQuoteData, isFetching: isFetchingFull } = useGetLeadQuotationQuery(
    quotation._id,
    { skip: !open || !quotation?._id }
  );

  const q: LeadQuotationRecord = useMemo(() => {
    const raw = (fullQuoteData as any)?.data || fullQuoteData;
    return raw && raw._id ? raw : quotation;
  }, [fullQuoteData, quotation]);

  const todayStr = new Date().toISOString().slice(0, 10);

  // Booking & PO
  const [saleDate, setSaleDate] = useState(todayStr);
  const [poNumber, setPoNumber] = useState("");
  const [poDate, setPoDate] = useState("");
  const [refNo, setRefNo] = useState("");
  const [customerRef, setCustomerRef] = useState("");
  const [subject, setSubject] = useState("");

  // Payment
  const [paymentTerms, setPaymentTerms] = useState("Advance");
  const [advanceAmount, setAdvanceAmount] = useState("0");
  const [paymentMode, setPaymentMode] = useState("Bank Transfer");
  const [paymentRef, setPaymentRef] = useState("");

  // Customer & Contact
  const [customerName, setCustomerName] = useState("");
  const [kindAttn, setKindAttn] = useState("");
  const [phone, setPhone] = useState("");
  const [cell, setCell] = useState("");
  const [email, setEmail] = useState("");
  const [gstin, setGstin] = useState("");

  // Addresses
  const [billingAddr, setBillingAddr] = useState({
    address_line_1: "",
    city: "",
    district: "",
    state: "",
    pincode: "",
    country: "India",
  });
  const [shippingAddr, setShippingAddr] = useState({
    address_line_1: "",
    city: "",
    district: "",
    state: "",
    pincode: "",
    country: "India",
  });

  // Items & Fulfillment
  const [items, setItems] = useState<EditableItem[]>([]);
  const [roundOff, setRoundOff] = useState("0");
  const [createOpmsOrder, setCreateOpmsOrder] = useState(false);

  useEffect(() => {
    if (!open || !q) return;
    setSaleDate(todayStr);
    setPoNumber(q.customer_po_number || "");
    setPoDate(q.customer_po_date ? String(q.customer_po_date).slice(0, 10) : "");
    setRefNo(q.ref_no || "");
    setCustomerRef(q.customer_ref || "");
    setSubject(q.subject || "");

    setPaymentTerms("Advance");
    setAdvanceAmount(String(q.advance_amount ?? 0));
    setPaymentMode(q.payment_mode || "Bank Transfer");
    setPaymentRef(q.payment_reference || "");

    setCustomerName(q.customer_name || "");
    setKindAttn(q.kind_attn || "");
    setPhone(q.phone || "");
    setCell(q.cell || "");
    setEmail(q.email || "");
    setGstin(q.gstin || "");

    const addr = {
      address_line_1: q.address?.address_line_1 || "",
      city: q.address?.city || "",
      district: q.address?.district || "",
      state: q.address?.state || "",
      pincode: q.address?.pincode || "",
      country: q.address?.country || "India",
    };
    setBillingAddr(addr);
    setShippingAddr(addr);

    setItems(
      (q.items || []).map((it: any) => ({
        product: typeof it.product === "object" ? it.product?._id : it.product || null,
        product_name: it.product_name || "Item",
        description: it.description || "",
        hsn_code: it.hsn_code || "",
        quantity: Number(it.quantity || 1),
        unit: it.unit || "Nos",
        mrp: Number(it.mrp || 0),
        rate: Number(it.rate || 0),
        discount_percent: Number(it.discount_percent || 0),
        gst_enabled: it.gst_enabled !== false,
        gst_rate: Number(it.gst_rate || 0),
        gst_text: it.gst_text || "",
      }))
    );
    setRoundOff(String(q.round_off ?? 0));
    setCreateOpmsOrder(false);
  }, [open, q, todayStr]);

  const computed = useMemo(() => {
    let subtotal = 0;
    let totalDiscount = 0;
    let totalGst = 0;
    let grand = 0;

    const computedItems = items.map((it) => {
      const gross = round2(it.quantity * it.rate);
      const discAmt = round2((gross * (it.discount_percent || 0)) / 100);
      const taxable = round2(Math.max(0, gross - discAmt));
      const gstAmt = it.gst_enabled ? round2((taxable * (it.gst_rate || 0)) / 100) : 0;
      const lineTotal = round2(taxable + gstAmt);

      subtotal = round2(subtotal + gross);
      totalDiscount = round2(totalDiscount + discAmt);
      totalGst = round2(totalGst + gstAmt);
      grand = round2(grand + lineTotal);

      return {
        ...it,
        discount_amount: discAmt,
        taxable_amount: taxable,
        total_gst_amount: gstAmt,
        line_total: lineTotal,
      };
    });

    const rOff = round2(Number(roundOff) || 0);
    const grandTotal = round2(grand + rOff);
    return { items: computedItems, subtotal, totalDiscount, totalGst, roundOff: rOff, grandTotal };
  }, [items, roundOff]);

  if (!open) return null;

  const quotedVal = Number(q.grand_total || 0);
  const variance = round2(computed.grandTotal - quotedVal);

  const primaryRepName =
    typeof q.sales_person_user === "object"
      ? q.sales_person_user?.name || q.sales_person_name || "—"
      : q.sales_person_name || "—";

  const secondaryReps = Array.isArray(q.secondary_sales_persons) ? q.secondary_sales_persons : [];

  const updateItem = (idx: number, patch: Partial<EditableItem>) => {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (computed.items.length === 0) {
      toast.error("At least one line item is required");
      return;
    }

    try {
      const res = await createSale({
        quotationId: q._id,
        body: {
          sale_date: saleDate || undefined,
          customer_po_number: poNumber.trim() || undefined,
          customer_po_date: poDate || undefined,
          ref_no: refNo.trim(),
          customer_ref: customerRef.trim(),
          subject: subject.trim(),
          customer_name: customerName.trim(),
          kind_attn: kindAttn.trim(),
          phone: phone.trim(),
          cell: cell.trim(),
          email: email.trim(),
          gstin: gstin.trim().toUpperCase(),
          billing_address: billingAddr,
          shipping_address: shippingAddr,
          items: computed.items,
          round_off: computed.roundOff,
          grand_total: computed.grandTotal,
          payment_terms: paymentTerms.trim() || "Advance",
          advance_amount: Number(advanceAmount) || 0,
          payment_mode: paymentMode,
          payment_reference: paymentRef.trim() || undefined,
          create_opms_order: createOpmsOrder,
        },
      }).unwrap();

      const createdSale = res.data;
      toast.success(`Sale ${createdSale.sale_no} booked successfully!`);
      onClose();
      if (onSuccess) {
        onSuccess(createdSale);
      } else {
        router.push(`${portalHome}/sales/${createdSale._id}`);
      }
    } catch (err: any) {
      toast.error(err?.data?.message || "Failed to send quotation to Sales");
    }
  };

  return (
    <LargeModalPortal>
      <div className="fixed inset-0 z-[100] flex flex-col bg-background text-foreground">
        {/* Sticky Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-card px-6 py-4 shadow-2xs shrink-0">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <TrendingUp className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-bold text-foreground">
                Send Quotation to Sales
              </h2>
              <span className="rounded-full bg-indigo-500/10 px-2.5 py-0.5 text-xs font-bold text-indigo-600 dark:text-indigo-400">
                {q.quotation_no}
              </span>
              {isFetchingFull && (
                <span className="inline-flex items-center gap-1 text-xs text-muted">
                  <Loader2 className="h-3 w-3 animate-spin" /> Loading full details...
                </span>
              )}
            </div>
            <p className="text-xs text-muted">
              Review &amp; confirm complete commercial, customer, sales team, and line-item details from the accepted quotation.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-xs font-semibold text-muted hover:bg-surface-muted hover:text-foreground transition-colors cursor-pointer"
        >
          <X className="h-4 w-4" />
          <span>Close</span>
        </button>
      </div>

      {/* Scrollable Full-Screen Form Body */}
      <form id="send-to-sales-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6 bg-surface-muted/40">
        <div className="mx-auto max-w-7xl space-y-6">
          {/* Section 1: Sale Booking, PO & Commercial References */}
          <div className="rounded-2xl border border-border bg-card p-5 shadow-2xs space-y-4">
            <div className="flex items-center gap-2 border-b border-border pb-2.5">
              <FileText className="h-4 w-4 text-primary" />
              <h3 className="text-sm font-bold text-foreground">1. Sale Booking, Customer PO &amp; Payment Terms</h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
              <div>
                <label className="block font-semibold text-foreground mb-1">Sale Booking Date</label>
                <input
                  type="date"
                  value={saleDate}
                  onChange={(e) => setSaleDate(e.target.value)}
                  required
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                />
              </div>
              <div>
                <label className="block font-semibold text-foreground mb-1">Customer PO Number</label>
                <input
                  type="text"
                  placeholder="e.g. PO-2026-0042"
                  value={poNumber}
                  onChange={(e) => setPoNumber(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                />
              </div>
              <div>
                <label className="block font-semibold text-foreground mb-1">Customer PO Date</label>
                <input
                  type="date"
                  value={poDate}
                  onChange={(e) => setPoDate(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                />
              </div>
              <div>
                <label className="block font-semibold text-foreground mb-1">Payment Terms</label>
                <select
                  value={paymentTerms}
                  onChange={(e) => setPaymentTerms(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                >
                  <option value="Advance">100% Advance</option>
                  <option value="50% Advance, 50% On Delivery">50% Advance, 50% On Delivery</option>
                  <option value="On Delivery">On Delivery</option>
                  <option value="15 Days Credit">15 Days Credit</option>
                  <option value="30 Days Credit">30 Days Credit</option>
                  <option value="45 Days Credit">45 Days Credit</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-foreground mb-1">Advance Received (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={advanceAmount}
                  onChange={(e) => setAdvanceAmount(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs font-semibold text-foreground"
                />
              </div>
              <div>
                <label className="block font-semibold text-foreground mb-1">Payment Mode</label>
                <select
                  value={paymentMode}
                  onChange={(e) => setPaymentMode(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                >
                  <option value="Bank Transfer">Bank Transfer (NEFT/RTGS/IMPS)</option>
                  <option value="UPI">UPI</option>
                  <option value="Cheque">Cheque</option>
                  <option value="Cash">Cash</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-foreground mb-1">Payment Reference / UTR</label>
                <input
                  type="text"
                  placeholder="UTR / Cheque No."
                  value={paymentRef}
                  onChange={(e) => setPaymentRef(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                />
              </div>
              <div>
                <label className="block font-semibold text-foreground mb-1">Quotation Ref / Customer Ref</label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    placeholder="Ref No."
                    value={refNo}
                    onChange={(e) => setRefNo(e.target.value)}
                    className="w-full rounded-xl border border-border bg-background px-2.5 py-2 text-xs text-foreground"
                  />
                  <input
                    type="text"
                    placeholder="Cust. Ref"
                    value={customerRef}
                    onChange={(e) => setCustomerRef(e.target.value)}
                    className="w-full rounded-xl border border-border bg-background px-2.5 py-2 text-xs text-foreground"
                  />
                </div>
              </div>
              <div className="sm:col-span-2 lg:col-span-4">
                <label className="block font-semibold text-foreground mb-1">Subject</label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Customer, Contact & Addresses */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-border bg-card p-5 shadow-2xs space-y-4">
              <div className="flex items-center gap-2 border-b border-border pb-2.5">
                <Building2 className="h-4 w-4 text-primary" />
                <h3 className="text-sm font-bold text-foreground">2. Customer &amp; Contact Information</h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                <div>
                  <label className="block font-semibold text-foreground mb-1">Customer / Company Name</label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-foreground mb-1">Kind Attn / Contact Person</label>
                  <input
                    type="text"
                    value={kindAttn}
                    onChange={(e) => setKindAttn(e.target.value)}
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-foreground mb-1">Phone</label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-foreground mb-1">Mobile / Cell</label>
                  <input
                    type="text"
                    value={cell}
                    onChange={(e) => setCell(e.target.value)}
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-foreground mb-1">Email</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-foreground mb-1">GSTIN</label>
                  <input
                    type="text"
                    value={gstin}
                    onChange={(e) => setGstin(e.target.value.toUpperCase())}
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs uppercase text-foreground"
                  />
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card p-5 shadow-2xs space-y-4">
              <div className="flex items-center justify-between border-b border-border pb-2.5">
                <div className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-primary" />
                  <h3 className="text-sm font-bold text-foreground">3. Billing &amp; Shipping Addresses</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShippingAddr({ ...billingAddr })}
                  className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-[11px] font-semibold text-foreground hover:bg-surface-muted cursor-pointer"
                >
                  <Copy className="h-3 w-3" /> Copy Billing to Shipping
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="space-y-2">
                  <div className="font-bold text-muted uppercase text-[10px]">Billing Address</div>
                  <input
                    type="text"
                    placeholder="Address Line 1"
                    value={billingAddr.address_line_1}
                    onChange={(e) => setBillingAddr((p) => ({ ...p, address_line_1: e.target.value }))}
                    className="w-full rounded-xl border border-border bg-background px-3 py-1.5 text-xs"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      placeholder="City"
                      value={billingAddr.city}
                      onChange={(e) => setBillingAddr((p) => ({ ...p, city: e.target.value }))}
                      className="w-full rounded-xl border border-border bg-background px-3 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      placeholder="State"
                      value={billingAddr.state}
                      onChange={(e) => setBillingAddr((p) => ({ ...p, state: e.target.value }))}
                      className="w-full rounded-xl border border-border bg-background px-3 py-1.5 text-xs"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      placeholder="Pincode"
                      value={billingAddr.pincode}
                      onChange={(e) => setBillingAddr((p) => ({ ...p, pincode: e.target.value }))}
                      className="w-full rounded-xl border border-border bg-background px-3 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Country"
                      value={billingAddr.country}
                      onChange={(e) => setBillingAddr((p) => ({ ...p, country: e.target.value }))}
                      className="w-full rounded-xl border border-border bg-background px-3 py-1.5 text-xs"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="font-bold text-muted uppercase text-[10px]">Shipping Address</div>
                  <input
                    type="text"
                    placeholder="Address Line 1"
                    value={shippingAddr.address_line_1}
                    onChange={(e) => setShippingAddr((p) => ({ ...p, address_line_1: e.target.value }))}
                    className="w-full rounded-xl border border-border bg-background px-3 py-1.5 text-xs"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      placeholder="City"
                      value={shippingAddr.city}
                      onChange={(e) => setShippingAddr((p) => ({ ...p, city: e.target.value }))}
                      className="w-full rounded-xl border border-border bg-background px-3 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      placeholder="State"
                      value={shippingAddr.state}
                      onChange={(e) => setShippingAddr((p) => ({ ...p, state: e.target.value }))}
                      className="w-full rounded-xl border border-border bg-background px-3 py-1.5 text-xs"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      placeholder="Pincode"
                      value={shippingAddr.pincode}
                      onChange={(e) => setShippingAddr((p) => ({ ...p, pincode: e.target.value }))}
                      className="w-full rounded-xl border border-border bg-background px-3 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Country"
                      value={shippingAddr.country}
                      onChange={(e) => setShippingAddr((p) => ({ ...p, country: e.target.value }))}
                      className="w-full rounded-xl border border-border bg-background px-3 py-1.5 text-xs"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Section 4: Sales Team, Department & Branch Snapshot */}
          <div className="rounded-2xl border border-border bg-card p-5 shadow-2xs space-y-4">
            <div className="flex items-center gap-2 border-b border-border pb-2.5">
              <Users className="h-4 w-4 text-primary" />
              <h3 className="text-sm font-bold text-foreground">4. Sales Team, Department &amp; Signatory Snapshot</h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="rounded-xl border border-border bg-surface-muted/20 p-3.5 space-y-1">
                <div className="text-[10px] font-bold uppercase text-muted">Primary Sales Rep</div>
                <div className="font-bold text-foreground text-sm">{primaryRepName}</div>
                <div className="text-muted">{q.sales_person_designation || "Sales Executive"}</div>
                <div className="text-muted">{q.sales_person_email || ""}</div>
              </div>

              <div className="rounded-xl border border-border bg-surface-muted/20 p-3.5 space-y-1.5">
                <div className="text-[10px] font-bold uppercase text-muted">
                  Secondary Sales Reps ({secondaryReps.length})
                </div>
                {secondaryReps.length === 0 ? (
                  <div className="text-muted">None assigned</div>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {secondaryReps.map((sr: any, idx: number) => {
                      const srName =
                        (typeof sr.user === "object" ? sr.user?.name : null) || sr.name || "Rep";
                      return (
                        <span
                          key={sr._id || idx}
                          className="inline-flex items-center rounded-full border border-border bg-background px-2.5 py-0.5 text-[11px] font-semibold text-foreground"
                        >
                          {srName}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-border bg-surface-muted/20 p-3.5 space-y-1">
                <div className="text-[10px] font-bold uppercase text-muted">Branch, Dept &amp; Signatory</div>
                <div className="font-semibold text-foreground">
                  {q.company_branch_name || q.company_name || "Default Branch"} • {q.department || "—"}
                </div>
                <div className="text-muted">Signatory: {q.signatory_name || "—"}</div>
                {q.bank_name && <div className="text-muted">Bank: {q.bank_name}</div>}
              </div>
            </div>
          </div>

          {/* Section 5: Line Items & Commercial Totals */}
          <div className="rounded-2xl border border-border bg-card shadow-2xs overflow-hidden">
            <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
              <div className="flex items-center gap-2">
                <ShoppingCart className="h-4 w-4 text-primary" />
                <h3 className="text-sm font-bold text-foreground">5. Line Items &amp; Final Pricing ({computed.items.length})</h3>
              </div>
              <span className="text-xs text-muted">Adjust final negotiated quantities, rates, or discounts if needed</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-surface-muted/40 text-[11px] font-semibold uppercase text-muted">
                  <tr>
                    <th className="px-4 py-2.5">Product</th>
                    <th className="px-3 py-2.5">HSN</th>
                    <th className="px-3 py-2.5 w-24 text-right">Qty</th>
                    <th className="px-3 py-2.5 w-28 text-right">Rate (₹)</th>
                    <th className="px-3 py-2.5 w-24 text-right">Disc %</th>
                    <th className="px-3 py-2.5 w-24 text-right">GST %</th>
                    <th className="px-4 py-2.5 text-right">Line Total (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {computed.items.map((it, idx) => (
                    <tr key={idx}>
                      <td className="px-4 py-2.5 font-semibold text-foreground">{it.product_name}</td>
                      <td className="px-3 py-2.5 text-muted">{it.hsn_code || "—"}</td>
                      <td className="px-3 py-2.5 text-right">
                        <input
                          type="number"
                          min="0.01"
                          step="any"
                          value={it.quantity}
                          onChange={(e) => updateItem(idx, { quantity: Number(e.target.value) || 0 })}
                          className="w-20 rounded-lg border border-border bg-background px-2 py-1 text-right text-xs"
                        />
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={it.rate}
                          onChange={(e) => updateItem(idx, { rate: Number(e.target.value) || 0 })}
                          className="w-24 rounded-lg border border-border bg-background px-2 py-1 text-right text-xs"
                        />
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <input
                          type="number"
                          min="0"
                          max="100"
                          step="0.01"
                          value={it.discount_percent}
                          onChange={(e) => updateItem(idx, { discount_percent: Number(e.target.value) || 0 })}
                          className="w-16 rounded-lg border border-border bg-background px-2 py-1 text-right text-xs"
                        />
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <input
                          type="number"
                          min="0"
                          max="100"
                          step="0.01"
                          value={it.gst_rate}
                          onChange={(e) => updateItem(idx, { gst_rate: Number(e.target.value) || 0 })}
                          className="w-16 rounded-lg border border-border bg-background px-2 py-1 text-right text-xs"
                        />
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold text-foreground">
                        {formatCurrencyINR(it.line_total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-6 border-t border-border bg-surface-muted/20 px-5 py-3 text-xs">
              <div>Subtotal: <span className="font-semibold">{formatCurrencyINR(computed.subtotal)}</span></div>
              <div>Discount: <span className="font-semibold text-rose-600">-{formatCurrencyINR(computed.totalDiscount)}</span></div>
              <div>Total GST: <span className="font-semibold">{formatCurrencyINR(computed.totalGst)}</span></div>
              <div className="flex items-center gap-1.5">
                <span>Round Off:</span>
                <input
                  type="number"
                  step="0.01"
                  value={roundOff}
                  onChange={(e) => setRoundOff(e.target.value)}
                  className="w-20 rounded-lg border border-border bg-background px-2 py-1 text-right text-xs"
                />
              </div>
              <div className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
                Final Sale Total: {formatCurrencyINR(computed.grandTotal)}
              </div>
            </div>
          </div>

          {/* Section 6: Fulfillment */}
          <div className="rounded-2xl border border-border bg-card p-5 shadow-2xs">
            <label className="flex items-start gap-3 rounded-xl border border-border bg-surface-muted/30 p-3.5 cursor-pointer hover:bg-surface-muted/50 transition-colors">
              <input
                type="checkbox"
                checked={createOpmsOrder}
                onChange={(e) => setCreateOpmsOrder(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-border text-primary focus:ring-primary"
              />
              <div className="text-xs">
                <div className="font-semibold text-foreground flex items-center gap-1.5">
                  <PackageCheck className="h-3.5 w-3.5 text-primary" />
                  Also create OPMS Order for fulfillment
                </div>
                <p className="text-muted mt-0.5">
                  Pushes this sale to OPMS Order Management for dispatch &amp; billing immediately.
                </p>
              </div>
            </label>
          </div>
        </div>
      </form>

      {/* Sticky Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-card px-6 py-4 shrink-0">
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <div>
            <span className="text-muted">Quoted Total: </span>
            <span className="font-semibold text-foreground">{formatCurrencyINR(quotedVal)}</span>
          </div>
          <div>
            <span className="text-muted">Booked Sale Total: </span>
            <span className="font-bold text-sm text-emerald-600 dark:text-emerald-400">
              {formatCurrencyINR(computed.grandTotal)}
            </span>
          </div>
          {Math.abs(variance) > 0.01 && (
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                variance >= 0
                  ? "bg-emerald-500/10 text-emerald-600"
                  : "bg-amber-500/10 text-amber-600"
              }`}
            >
              {variance >= 0 ? "+" : ""}
              {formatCurrencyINR(variance)} variance
            </span>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={isLoading}
            className="rounded-xl border border-border px-4 py-2 text-xs font-semibold text-foreground hover:bg-surface-muted transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="send-to-sales-form"
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50 transition-colors cursor-pointer"
          >
            {isLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
            <span>{isLoading ? "Booking Sale..." : "Confirm & Book Sale"}</span>
          </button>
        </div>
      </div>
    </div>
    </LargeModalPortal>
  );
}
