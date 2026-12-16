import { baseApi } from "../baseApi";
import type { LeadQuotationRecord } from "./leadQuotationsApi";

export type SaleStatus = "active" | "cancelled";

export type SalePaymentStatus = "unpaid" | "partial" | "paid";

export interface SaleSecondaryRep {
  _id?: string;
  user?: string | { _id: string; name?: string; email?: string; phone?: string; department?: string; designation?: string } | null;
  name?: string;
  phone?: string;
  email?: string;
  designation?: string;
}

export interface SaleItem {
  _id?: string;
  product?: string | null;
  product_name: string;
  description?: string;
  hsn_code?: string;
  quantity: number;
  unit?: string;
  mrp?: number;
  rate: number;
  discount_percent?: number;
  discount_amount?: number;
  taxable_amount?: number;
  gst_enabled?: boolean;
  gst_text?: string;
  gst_rate?: number;
  cgst_rate?: number;
  cgst_amount?: number;
  sgst_rate?: number;
  sgst_amount?: number;
  igst_rate?: number;
  igst_amount?: number;
  total_gst_amount?: number;
  line_total: number;
}

export interface SalePayment {
  _id?: string;
  amount: number;
  payment_date: string;
  payment_mode: string;
  reference_no?: string;
  remarks?: string;
  recorded_by?: { _id: string; name?: string; email?: string } | string;
  recorded_at?: string;
}

export interface SaleRecord {
  _id: string;
  sale_no: string;
  sale_date: string;
  quotation?: string | { _id: string; quotation_no?: string; quotation_date?: string; grand_total?: number; status?: string; version?: number };
  lead?: string | { _id: string; lead_no?: string; name?: string; company_name?: string; phone?: string; email?: string; status?: string };
  party_id?: string | { _id: string; party_name?: string; gst_no?: string; mobile?: string; email?: string; billing_address?: any; shipping_address?: any };
  order_id?: string | { _id: string; order_no?: string; status?: string; workflow_stage?: string; dispatch_status?: string; delivery_status?: string; grand_total?: number };
  customer_name: string;
  kind_attn?: string;
  phone?: string;
  cell?: string;
  email?: string;
  gstin?: string;
  ref_no?: string;
  customer_ref?: string;
  subject?: string;
  message?: string;
  quotation_message?: string;
  billing_address?: {
    address_line_1?: string;
    city?: string;
    district?: string;
    state?: string;
    pincode?: string;
    country?: string;
  };
  shipping_address?: {
    address_line_1?: string;
    city?: string;
    district?: string;
    state?: string;
    pincode?: string;
    country?: string;
  };
  items: SaleItem[];
  quoted_total: number;
  subtotal: number;
  total_discount: number;
  gst_enabled?: boolean;
  gst_text?: string;
  total_gst: number;
  round_off: number;
  grand_total: number;
  amount_in_words?: string;
  terms_and_conditions?: string[];
  catalogs?: any[];
  branch_code?: string;
  company_branch_name?: string;
  company_name?: string;
  company_regd_address?: string;
  company_phone?: string;
  company_email?: string;
  company_gstin?: string;
  bank_name?: string;
  account_name?: string;
  account_number?: string;
  ifsc_code?: string;
  branch_name?: string;
  account_type?: string;
  signatory_name?: string;
  signatory_phone?: string;
  signatory_email?: string;
  signatory_designation?: string;
  signatory_user?: string | { _id: string; name?: string; email?: string; phone?: string; department?: string; designation?: string };
  customer_po_number?: string;
  customer_po_date?: string | null;
  payment_terms?: string;
  payment_status: SalePaymentStatus;
  paid_amount: number;
  balance_amount: number;
  payments: SalePayment[];
  sales_person_user?: string | { _id: string; name?: string; email?: string; phone?: string; department?: string; designation?: string };
  sales_person_name?: string;
  sales_person_phone?: string;
  sales_person_email?: string;
  sales_person_designation?: string;
  secondary_sales_persons?: SaleSecondaryRep[];
  department?: string;
  departments?: string[];
  status: SaleStatus;
  cancellation_reason?: string;
  cancelled_at?: string | null;
  notes?: string;
  created_by?: string | { _id: string; name?: string; email?: string };
  createdAt?: string;
  updatedAt?: string;
}

export interface SaleDashboardStats {
  total_sales_count: number;
  total_sales_value: number;
  total_collected: number;
  total_balance: number;
  paid_count: number;
  partial_count: number;
  unpaid_count: number;
  pending_accepted_quotes_count: number;
  pending_accepted_quotes_value: number;
}

export interface SalesSummaryReport {
  leads_count: number;
  total_quotes: number;
  total_quoted_value: number;
  accepted_quotes_count: number;
  accepted_quotes_value: number;
  total_sales_count: number;
  total_sales_value: number;
  total_collected: number;
  total_balance: number;
  avg_deal_size: number;
  lead_to_sale_rate: number;
  quote_to_sale_rate: number;
  collection_rate: number;
}

export interface CreateSaleFromQuotationPayload {
  quotationId: string;
  body: Record<string, any>;
}

export const salesApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    listSales: build.query<
      { data: SaleRecord[]; pagination: { page: number; limit: number; total: number; pages: number } },
      { page?: number; limit?: number; status?: string; payment_status?: string; sales_person?: string; department?: string; from?: string; to?: string; search?: string } | void
    >({
      query: (params) => ({
        url: "/sales",
        params: params || undefined,
      }),
      providesTags: ["Sales"],
    }),

    listPendingSaleQuotations: build.query<
      { data: LeadQuotationRecord[]; pagination: { page: number; limit: number; total: number; pages: number } },
      { page?: number; limit?: number; search?: string } | void
    >({
      query: (params) => ({
        url: "/sales/pending-quotations",
        params: params || undefined,
      }),
      providesTags: ["Sales", "Quotation", "LeadQuotation"],
    }),

    getSaleDashboardStats: build.query<{ data: SaleDashboardStats }, { sales_person?: string; from?: string; to?: string } | void>({
      query: (params) => ({
        url: "/sales/dashboard-stats",
        params: params || undefined,
      }),
      providesTags: ["Sales"],
    }),

    getSaleById: build.query<{ data: SaleRecord }, string>({
      query: (id) => `/sales/${id}`,
      providesTags: (_result, _err, id) => [{ type: "Sale", id }],
    }),

    createSaleFromQuotation: build.mutation<{ data: SaleRecord; message?: string }, CreateSaleFromQuotationPayload>({
      query: ({ quotationId, body }) => ({
        url: `/sales/from-quotation/${quotationId}`,
        method: "POST",
        body,
      }),
      invalidatesTags: (_res, _err, { quotationId }) => [
        "Sales",
        "Sale",
        "Quotation",
        { type: "Quotation", id: quotationId },
        "LeadQuotation",
        { type: "LeadQuotation", id: quotationId },
        "Lead",
        "Orders",
      ],
    }),

    updateSale: build.mutation<{ data: SaleRecord }, { id: string; body: Partial<SaleRecord> }>({
      query: ({ id, body }) => ({
        url: `/sales/${id}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: (_r, _e, { id }) => [{ type: "Sale", id }, "Sales"],
    }),

    updateSaleStatus: build.mutation<{ data: SaleRecord }, { id: string; status: SaleStatus; reason?: string }>({
      query: ({ id, status, reason }) => ({
        url: `/sales/${id}/status`,
        method: "PATCH",
        body: { status, reason },
      }),
      invalidatesTags: (_r, _e, { id }) => [{ type: "Sale", id }, "Sales"],
    }),

    recordSalePayment: build.mutation<
      { data: SaleRecord },
      { id: string; amount: number; payment_date?: string; payment_mode?: string; reference_no?: string; remarks?: string }
    >({
      query: ({ id, ...body }) => ({
        url: `/sales/${id}/payments`,
        method: "POST",
        body,
      }),
      invalidatesTags: (_r, _e, { id }) => [{ type: "Sale", id }, "Sales"],
    }),

    createOrderFromSale: build.mutation<{ data: SaleRecord }, { id: string; remarks?: string }>({
      query: ({ id, remarks }) => ({
        url: `/sales/${id}/create-order`,
        method: "POST",
        body: { remarks },
      }),
      invalidatesTags: (_r, _e, { id }) => [{ type: "Sale", id }, "Sales", "Orders"],
    }),

    deleteSale: build.mutation<{ success: boolean }, string>({
      query: (id) => ({
        url: `/sales/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: ["Sales"],
    }),

    getSalesSummaryReport: build.query<{ data: SalesSummaryReport }, { period?: string; from?: string; to?: string; sales_person?: string } | void>({
      query: (params) => ({
        url: "/sales/reports/summary",
        params: params || undefined,
      }),
      providesTags: ["Sales"],
    }),

    getSalesPerformanceReport: build.query<{ data: any[] }, { period?: string; from?: string; to?: string } | void>({
      query: (params) => ({
        url: "/sales/reports/sales-performance",
        params: params || undefined,
      }),
      providesTags: ["Sales"],
    }),

    getSalesMonthlyTrends: build.query<{ data: any[] }, { period?: string; from?: string; to?: string } | void>({
      query: (params) => ({
        url: "/sales/reports/monthly-trends",
        params: params || undefined,
      }),
      providesTags: ["Sales"],
    }),

    getSalesProductBreakdown: build.query<{ data: any[] }, { period?: string; from?: string; to?: string } | void>({
      query: (params) => ({
        url: "/sales/reports/product-breakdown",
        params: params || undefined,
      }),
      providesTags: ["Sales"],
    }),
  }),
});

export const {
  useListSalesQuery,
  useListPendingSaleQuotationsQuery,
  useGetSaleDashboardStatsQuery,
  useGetSaleByIdQuery,
  useCreateSaleFromQuotationMutation,
  useUpdateSaleMutation,
  useUpdateSaleStatusMutation,
  useRecordSalePaymentMutation,
  useCreateOrderFromSaleMutation,
  useDeleteSaleMutation,
  useGetSalesSummaryReportQuery,
  useGetSalesPerformanceReportQuery,
  useGetSalesMonthlyTrendsQuery,
  useGetSalesProductBreakdownQuery,
} = salesApi;
