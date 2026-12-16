/**
 * @fileoverview RTK Query API slice for Lead Quotations.
 * @module store/api/slices/leadQuotationsApi
 */
import { medicaApi } from "../baseApi";
import { unwrapEnvelope, type ApiEnvelope } from "../unwrap";
import type { FollowUpActionRecord } from "./leadsApi";
import type { CatalogDocumentRecord } from "./catalogsApi";

export type QuotationStatus = "draft" | "pending_approval" | "approved" | "sent" | "in_negotiation" | "accepted" | "rejected" | "expired" | "on_hold" | "converted";
export type QuotationApprovalStatus = "pending_approval" | "approved" | "rejected";

export type LeadQuotationItem = {
  _id?: string;
  product?: string;
  product_name: string;
  description?: string;
  hsn_code?: string;
  quantity: number;
  unit?: string;
  mrp?: number;
  rate: number;
  discount_percent?: number;
  discount_amount?: number;
  taxable_amount: number;
  gst_enabled?: boolean;
  gst_text?: string;
  gst_rate: number;
  cgst_rate?: number;
  cgst_amount?: number;
  sgst_rate?: number;
  sgst_amount?: number;
  igst_rate?: number;
  igst_amount?: number;
  total_gst_amount: number;
  line_total: number;
};

export type QuotationRevisionSnapshot = {
  _id?: string;
  version: number;
  quotation_no?: string;
  ref_no?: string;
  customer_ref?: string;
  quotation_date?: string;
  valid_until?: string;
  validity_days?: number;
  subject?: string;
  message?: string;
  quotation_message?: string;
  customer_name?: string;
  kind_attn?: string;
  phone?: string;
  cell?: string;
  email?: string;
  gstin?: string;
  show_kind_attn?: boolean;
  show_customer_ref?: boolean;
  show_cell?: boolean;
  show_phone?: boolean;
  show_email?: boolean;
  show_gstin?: boolean;
  show_mrp?: boolean;
  address?: {
    address_line_1?: string;
    city?: string;
    district?: string;
    state?: string;
    pincode?: string;
    country?: string;
    country_id?: string;
    state_id?: string;
    district_id?: string;
    city_id?: string;
  };
  items?: LeadQuotationItem[];
  subtotal?: number;
  total_discount?: number;
  gst_enabled?: boolean;
  gst_text?: string;
  total_gst?: number;
  round_off?: number;
  grand_total?: number;
  amount_in_words?: string;
  terms_and_conditions?: string[];
  catalogs?: Array<CatalogDocumentRecord | string>;
  branch_id?: string;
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
  signatory_user?: { _id: string; name?: string; email?: string; department?: string; phone?: string; designation?: string } | null;
  sales_person_name?: string;
  sales_person_phone?: string;
  sales_person_email?: string;
  sales_person_designation?: string;
  sales_person_user?: { _id: string; name?: string; email?: string; department?: string; phone?: string; designation?: string } | null;
  secondary_sales_persons?: SecondarySalesPersonRecord[];
  status?: string;
  approval_status?: string;
  approved_by?: { _id: string; name?: string; email?: string } | null;
  approved_at?: string | null;
  saved_by?: { _id: string; name?: string; email?: string } | null;
  saved_at?: string;
  change_summary?: string;
  department?: string;
  departments?: string[];
};

export type QuotationVersionComparison = {
  from_version: number;
  to_version: number;
  from_saved_at?: string;
  to_saved_at?: string;
  from_saved_by?: { _id: string; name?: string; email?: string } | null;
  to_saved_by?: { _id: string; name?: string; email?: string } | null;
  financial_comparison: {
    subtotal_from: number;
    subtotal_to: number;
    subtotal_delta: number;
    discount_from: number;
    discount_to: number;
    discount_delta: number;
    gst_from: number;
    gst_to: number;
    gst_delta: number;
    grand_total_from: number;
    grand_total_to: number;
    grand_total_delta: number;
  };
  items_comparison: Array<{
    status: 'added' | 'removed' | 'modified' | 'unchanged';
    product_name: string;
    from: LeadQuotationItem | null;
    to: LeadQuotationItem | null;
    diff?: {
      quantity_delta: number;
      rate_delta: number;
      discount_delta: number;
      line_total_delta: number;
    };
  }>;
  terms_from: string[];
  terms_to: string[];
};

export type SecondarySalesPersonRecord = {
  user?: string | { _id: string; name?: string; email?: string; department?: string; phone?: string; designation?: string } | null;
  name?: string;
  phone?: string;
  email?: string;
  designation?: string;
};

export type LeadQuotationRecord = {
  _id: string;
  quotation_no: string;
  ref_no?: string;
  customer_ref?: string;
  lead: string | {
    _id: string;
    lead_no?: string;
    organization_name?: string;
    status?: string;
    first_name?: string;
    last_name?: string;
  };
  party_id?: string;
  quotation_date: string;
  valid_until?: string;
  validity_days?: number;
  subject?: string;
  customer_name?: string;
  kind_attn?: string;
  phone?: string;
  cell?: string;
  email?: string;
  gstin?: string;
  show_kind_attn?: boolean;
  show_customer_ref?: boolean;
  show_cell?: boolean;
  show_phone?: boolean;
  show_email?: boolean;
  show_gstin?: boolean;
  show_mrp?: boolean;
  address?: {
    address_line_1?: string;
    city?: string;
    district?: string;
    state?: string;
    pincode?: string;
    country?: string;
    country_id?: string;
    state_id?: string;
    district_id?: string;
    city_id?: string;
  };
  items: LeadQuotationItem[];
  total_discount?: number;
  subtotal: number;
  gst_enabled?: boolean;
  gst_text?: string;
  total_gst: number;
  round_off?: number;
  grand_total: number;
  amount_in_words?: string;
  payment_terms?: string;
  message?: string;
  quotation_message?: string;
  terms_and_conditions?: string[];
  catalogs?: CatalogDocumentRecord[];
  company_branch_id?: string;
  branch_id?: string;
  company_branch_code?: string;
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
  signatory_user?: string | { _id: string; name?: string; email?: string; department?: string; phone?: string; designation?: string };
  sales_person_name?: string;
  sales_person_phone?: string;
  sales_person_email?: string;
  sales_person_designation?: string;
  sales_person_user?: string | { _id: string; name?: string; email?: string; department?: string; phone?: string; designation?: string };
  secondary_sales_persons?: SecondarySalesPersonRecord[];
  approval_status?: QuotationApprovalStatus;
  approved_at?: string;
  approved_by?: string | { _id: string; name?: string };
  rejection_reason?: string;
  status: QuotationStatus;
  version?: number;
  revision_of?: string | LeadQuotationRecord;
  is_historical_snapshot?: boolean;
  revision_history?: QuotationRevisionSnapshot[];
  lost_reason?: string;
  customer_po_number?: string;
  customer_po_date?: string;
  advance_amount?: number;
  payment_mode?: string;
  payment_reference?: string;
  conversion?: {
    converted_at?: string;
    converted_by?: string | { _id: string; name?: string; email?: string; department?: string };
    party_id?: string | { _id: string; party_name?: string };
    order_id?: string | { _id: string; order_no?: string; status?: string; grand_total?: number };
    sale_id?: string | { _id: string; sale_no?: string; status?: string; payment_status?: string; grand_total?: number };
    customer_po_number?: string;
    customer_po_date?: string;
    advance_amount?: number;
    payment_mode?: string;
    payment_reference?: string;
    notes?: string;
  };
  department?: string;
  departments?: string[];
  next_follow_up_at?: string;
  last_follow_up_at?: string;
  expiry_alert_sent_at?: string;
  validity_extension_history?: Array<{
    _id?: string;
    extended_at: string;
    extended_by?: string | { _id: string; name?: string; email?: string; department?: string };
    previous_valid_until?: string;
    new_valid_until?: string;
    reason?: string;
  }>;
  created_by?: {
    _id: string;
    name?: string;
    email?: string;
    department?: string;
  };
  updated_by?: {
    _id: string;
    name?: string;
    email?: string;
    department?: string;
  } | string | null;
  createdAt: string;
  updatedAt: string;
};

export type LeadQuotationFollowUp = {
  _id: string;
  quotation?: string | LeadQuotationRecord;
  lead?: string | { _id: string; lead_no?: string; organization_name?: string };
  follow_up_date: string;
  follow_up_time?: string;
  type: "call" | "meeting" | "email" | "whatsapp" | "visit" | "demo" | "note" | "other";
  notes?: string;
  outcome?: string;
  status: "pending" | "completed" | "cancelled" | "rescheduled";
  next_follow_up_date?: string;
  completed_at?: string;
  completed_by?: { _id: string; name?: string; email?: string; department?: string };
  created_by: { _id: string; name?: string; email?: string; department?: string };
  actions?: FollowUpActionRecord[];
  createdAt: string;
  updatedAt: string;
};

export type ScheduleQuotationFollowUpPayload = {
  follow_up_date?: string;
  follow_up_time?: string;
  type?: "call" | "meeting" | "email" | "whatsapp" | "visit" | "demo" | "note" | "other";
  notes?: string;
};

export type CompleteQuotationFollowUpPayload = {
  outcome: string;
  next_follow_up_date?: string;
  next_follow_up_time?: string;
  next_type?: "call" | "meeting" | "email" | "whatsapp" | "visit" | "demo" | "other";
  next_notes?: string;
};

export type CreateQuotationPayload = {
  lead?: string;
  quotation_no?: string;
  ref_no?: string;
  customer_ref?: string;
  party_id?: string;
  gst_enabled?: boolean;
  gst_text?: string;
  quotation_date?: string;
  valid_until?: string;
  validity_days?: number;
  subject?: string;
  customer_name?: string;
  kind_attn?: string;
  phone?: string;
  cell?: string;
  email?: string;
  gstin?: string;
  show_kind_attn?: boolean;
  show_customer_ref?: boolean;
  show_cell?: boolean;
  show_phone?: boolean;
  show_email?: boolean;
  show_gstin?: boolean;
  show_mrp?: boolean;
  address?: {
    address_line_1?: string;
    city?: string;
    district?: string;
    state?: string;
    pincode?: string;
    country?: string;
    country_id?: string;
    state_id?: string;
    district_id?: string;
    city_id?: string;
  };
  items: Array<{
    product?: string;
    product_name: string;
    description?: string;
    hsn_code?: string;
    quantity: number;
    unit?: string;
    mrp?: number;
    rate: number;
    gst_enabled?: boolean;
    gst_text?: string;
    gst_rate: number;
    igst_rate?: number;
  }>;
  terms_and_conditions?: string[];
  catalogs?: string[];
  message?: string;
  quotation_message?: string;
  company_branch_id?: string;
  branch_id?: string;
  company_branch_code?: string;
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
  signatory_user?: string;
  sales_person_name?: string;
  sales_person_phone?: string;
  sales_person_email?: string;
  sales_person_designation?: string;
  sales_person_user?: string;
  secondary_sales_persons?: Array<{
    user?: string;
    name?: string;
    phone?: string;
    email?: string;
    designation?: string;
  }>;
  department?: string;
  departments?: string[];
  approval_status?: QuotationApprovalStatus;
  status?: QuotationStatus;
  discount_type?: "percentage" | "fixed";
  discount_value?: number;
  amount_in_words?: string;
  notes?: string;
};

export type UpdateQuotationPayload = Partial<CreateQuotationPayload> & {
  change_summary?: string;
  lost_reason?: string;
};

export type ConvertQuotationPayload = {
  conversion_type?: "new_customer" | "existing_customer";
  party_id?: string;
  party_name?: string;
  gst_no?: string;
  drug_license_no?: string;
  payment_terms?: string;
  customer_po_number?: string;
  customer_po_date?: string;
  advance_amount?: number;
  payment_mode?: string;
  payment_reference?: string;
  billing_address?: {
    label?: string;
    recipient_name?: string;
    phone?: string;
    gst_no?: string;
    address_line_1?: string;
    address_line_2?: string;
    city?: string;
    district?: string;
    state?: string;
    pincode?: string;
    country?: string;
    country_id?: string;
    state_id?: string;
    city_id?: string;
  } | null;
  shipping_address?: {
    label?: string;
    recipient_name?: string;
    phone?: string;
    gst_no?: string;
    address_line_1?: string;
    address_line_2?: string;
    city?: string;
    district?: string;
    state?: string;
    pincode?: string;
    country?: string;
    country_id?: string;
    state_id?: string;
    city_id?: string;
  } | null;
  save_shipping_to_party?: boolean;
  party_data?: Record<string, any>;
  order_data?: {
    order_date?: string;
    delivery_date?: string;
    expected_delivery_date?: string;
    customer_po_number?: string;
    customer_po_date?: string;
    advance_amount?: number;
    payment_mode?: string;
    payment_reference?: string;
    remarks?: string;
    assigned_sales_user?: string;
  };
  assigned_sales_user?: string;
  order_items?: Array<{
    product?: string;
    productId?: string;
    product_name?: string;
    sku?: string;
    hsn_code?: string;
    brand?: string;
    manufacturer?: string;
    product_group?: string;
    unit?: string;
    quantity?: number;
    ordered_quantity?: number;
    free_quantity?: number;
    unit_price: number;
    applied_rate_type?: "SR" | "SRA" | "CR" | "MANUAL";
    pricing_reference?: string;
    pricing_validity_start?: string;
    pricing_validity_end?: string;
    manual_price_override?: boolean;
    kit_parent_product?: string;
    approval_required?: boolean;
    approval_reason?: string;
    discount_percent?: number;
    discount_amount?: number;
    gst_percent?: number;
    remarks?: string;
  }>;
  performa?: Record<string, any>;
  email_options?: {
    send_email?: boolean;
    send_to_party?: boolean;
    recipients?: string[];
  };
  notes?: string;
};

export type ExtendQuotationValidityPayload = {
  validity_days?: number;
  valid_until?: string;
  reason?: string;
  restore_status?: QuotationStatus;
};

export const leadQuotationsApi = medicaApi.injectEndpoints({
  endpoints: (build) => ({
    listLeadQuotations: build.query<LeadQuotationRecord[], string>({
      query: (leadId) => ({
        url: `/quotations/lead/${leadId}`,
        method: "GET",
      }),
      transformResponse: (raw: any): LeadQuotationRecord[] => {
        const unwrapped = unwrapEnvelope(raw);
        if (Array.isArray(unwrapped)) return unwrapped;
        if (unwrapped && Array.isArray((unwrapped as any).quotations)) return (unwrapped as any).quotations;
        if (unwrapped && Array.isArray((unwrapped as any).data)) return (unwrapped as any).data;
        return [];
      },
      providesTags: (_res, _err, leadId) => [
        { type: "LeadQuotation", id: `LEAD_${leadId}` },
      ],
    }),

    getLeadQuotation: build.query<LeadQuotationRecord, string>({
      query: (quotationId) => ({
        url: `/quotations/${quotationId}`,
        method: "GET",
      }),
      transformResponse: (raw: ApiEnvelope<LeadQuotationRecord>) =>
        unwrapEnvelope(raw) as LeadQuotationRecord,
      providesTags: (_res, _err, id) => [{ type: "LeadQuotation", id }],
    }),

    createLeadQuotation: build.mutation<
      LeadQuotationRecord,
      { leadId?: string; body: CreateQuotationPayload }
    >({
      query: ({ leadId, body }) => {
        const effLeadId = leadId || body.lead;
        return effLeadId
          ? {
              url: `/quotations/lead/${effLeadId}`,
              method: "POST",
              body: { ...body, lead: effLeadId },
            }
          : {
              // Standalone / direct quotation (no lead)
              url: "/quotations",
              method: "POST",
              body,
            };
      },
      transformResponse: (raw: ApiEnvelope<LeadQuotationRecord>) =>
        unwrapEnvelope(raw) as LeadQuotationRecord,
      invalidatesTags: (res, _err, { leadId, body }) => {
        const resLeadId =
          res?.lead && typeof res.lead === "object"
            ? (res.lead as any)._id
            : typeof res?.lead === "string"
              ? res.lead
              : undefined;
        const effLeadId = leadId || body?.lead || resLeadId;
        return [
          { type: "Quotation", id: "LIST" },
          { type: "Quotation", id: "EXPIRY_MANAGEMENT" },
          { type: "Quotation", id: "APPROVALS_MANAGEMENT" },
          ...(effLeadId
            ? [
                { type: "LeadQuotation" as const, id: `LEAD_${effLeadId}` },
                { type: "Lead" as const, id: effLeadId },
                { type: "Lead" as const, id: "LIST" },
              ]
            : []),
          "Activity",
        ];
      },
    }),

    updateLeadQuotation: build.mutation<
      LeadQuotationRecord,
      { quotationId: string; leadId?: string; body: UpdateQuotationPayload }
    >({
      query: ({ quotationId, body }) => ({
        url: `/quotations/${quotationId}`,
        method: "PATCH",
        body,
      }),
      transformResponse: (raw: ApiEnvelope<LeadQuotationRecord>) =>
        unwrapEnvelope(raw) as LeadQuotationRecord,
      invalidatesTags: (res, _err, { quotationId, leadId, body }) => {
        const resLeadId =
          res?.lead && typeof res.lead === "object"
            ? (res.lead as any)._id
            : typeof res?.lead === "string"
              ? res.lead
              : undefined;
        const effLeadId = leadId || (body as any)?.lead || resLeadId;
        return [
          { type: "Quotation", id: quotationId },
          { type: "Quotation", id: "LIST" },
          { type: "Quotation", id: "EXPIRY_MANAGEMENT" },
          { type: "Quotation", id: "APPROVALS_MANAGEMENT" },
          { type: "LeadQuotation", id: quotationId },
          ...(effLeadId
            ? [
                { type: "LeadQuotation" as const, id: `LEAD_${effLeadId}` },
                { type: "Lead" as const, id: effLeadId },
                { type: "Lead" as const, id: "LIST" },
              ]
            : []),
          "Activity",
        ];
      },
    }),

    submitLeadQuotationForApproval: build.mutation<
      LeadQuotationRecord,
      { quotationId: string; leadId?: string }
    >({
      query: ({ quotationId }) => ({
        url: `/quotations/${quotationId}/submit-for-approval`,
        method: "POST",
      }),
      transformResponse: (raw: ApiEnvelope<LeadQuotationRecord>) =>
        unwrapEnvelope(raw) as LeadQuotationRecord,
      invalidatesTags: (_res, _err, { quotationId, leadId }) => [
        { type: "LeadQuotation", id: quotationId },
        { type: "Quotation", id: quotationId },
        { type: "Quotation", id: "LIST" },
        { type: "Quotation", id: "EXPIRY_MANAGEMENT" },
        { type: "Quotation", id: "APPROVALS_MANAGEMENT" },
        ...(leadId
          ? [
              { type: "LeadQuotation" as const, id: `LEAD_${leadId}` },
              { type: "Lead" as const, id: leadId },
              { type: "Lead" as const, id: "LIST" },
            ]
          : []),
        "Activity",
      ],
    }),

    approveLeadQuotation: build.mutation<
      LeadQuotationRecord,
      { quotationId: string; leadId?: string }
    >({
      query: ({ quotationId }) => ({
        url: `/quotations/${quotationId}/approve`,
        method: "POST",
      }),
      transformResponse: (raw: ApiEnvelope<LeadQuotationRecord>) =>
        unwrapEnvelope(raw) as LeadQuotationRecord,
      invalidatesTags: (_res, _err, { quotationId, leadId }) => [
        { type: "LeadQuotation", id: quotationId },
        { type: "Quotation", id: quotationId },
        { type: "Quotation", id: "LIST" },
        { type: "Quotation", id: "EXPIRY_MANAGEMENT" },
        { type: "Quotation", id: "APPROVALS_MANAGEMENT" },
        ...(leadId
          ? [
              { type: "LeadQuotation" as const, id: `LEAD_${leadId}` },
              { type: "Lead" as const, id: leadId },
              { type: "Lead" as const, id: "LIST" },
            ]
          : []),
        "Activity",
      ],
    }),

    rejectLeadQuotation: build.mutation<
      LeadQuotationRecord,
      { quotationId: string; leadId?: string; reason?: string; rejection_reason?: string }
    >({
      query: ({ quotationId, reason, rejection_reason }) => ({
        url: `/quotations/${quotationId}/reject`,
        method: "POST",
        body: { reason: reason || rejection_reason },
      }),
      transformResponse: (raw: ApiEnvelope<LeadQuotationRecord>) =>
        unwrapEnvelope(raw) as LeadQuotationRecord,
      invalidatesTags: (_res, _err, { quotationId, leadId }) => [
        { type: "LeadQuotation", id: quotationId },
        { type: "Quotation", id: quotationId },
        { type: "Quotation", id: "LIST" },
        { type: "Quotation", id: "EXPIRY_MANAGEMENT" },
        { type: "Quotation", id: "APPROVALS_MANAGEMENT" },
        ...(leadId
          ? [
              { type: "LeadQuotation" as const, id: `LEAD_${leadId}` },
              { type: "Lead" as const, id: leadId },
              { type: "Lead" as const, id: "LIST" },
            ]
          : []),
        "Activity",
      ],
    }),

    extendQuotationValidity: build.mutation<
      LeadQuotationRecord,
      { quotationId: string; leadId?: string; body: ExtendQuotationValidityPayload }
    >({
      query: ({ quotationId, body }) => ({
        url: `/quotations/${quotationId}/extend-validity`,
        method: "POST",
        body,
      }),
      transformResponse: (raw: ApiEnvelope<LeadQuotationRecord>) =>
        unwrapEnvelope(raw) as LeadQuotationRecord,
      invalidatesTags: (_res, _err, { quotationId, leadId }) => [
        { type: "LeadQuotation", id: quotationId },
        { type: "Quotation", id: quotationId },
        { type: "Quotation", id: "LIST" },
        { type: "Quotation", id: "EXPIRY_MANAGEMENT" },
        { type: "Quotation", id: "APPROVALS_MANAGEMENT" },
        { type: "Quotation", id: "DASHBOARD_STATS" },
        ...(leadId ? [{ type: "LeadQuotation" as const, id: `LEAD_${leadId}` }] : []),
        ...(leadId ? [{ type: "Lead" as const, id: leadId }] : []),
        "Activity",
      ],
    }),

    convertQuotation: build.mutation<
      { quotation: LeadQuotationRecord; order?: any; party_id?: string },
      { quotationId: string; leadId?: string; body: ConvertQuotationPayload }
    >({
      query: ({ quotationId, body }) => ({
        url: `/quotations/${quotationId}/convert`,
        method: "POST",
        body,
      }),
      transformResponse: (raw: ApiEnvelope<{ quotation: LeadQuotationRecord; order?: any; party_id?: string }>) =>
        unwrapEnvelope(raw) as { quotation: LeadQuotationRecord; order?: any; party_id?: string },
      invalidatesTags: (_res, _err, { quotationId, leadId }) => [
        { type: "LeadQuotation", id: quotationId },
        { type: "Quotation", id: quotationId },
        { type: "Quotation", id: "LIST" },
        "Orders",
        "Parties",
        ...(leadId
          ? [
              { type: "LeadQuotation" as const, id: `LEAD_${leadId}` },
              { type: "Lead" as const, id: leadId },
              { type: "Lead" as const, id: "LIST" },
            ]
          : []),
        "Activity",
      ],
    }),

    getDefaultQuotationTerms: build.query<string[], void>({
      query: () => ({
        url: "/quotations/default-terms",
        method: "GET",
      }),
      transformResponse: (raw: ApiEnvelope<string[]>) =>
        (unwrapEnvelope(raw) as string[]) || [],
      providesTags: ["CompanyInfo"],
    }),

    deleteLeadQuotation: build.mutation<
      { success: boolean },
      { quotationId: string; leadId: string }
    >({
      query: ({ quotationId }) => ({
        url: `/quotations/${quotationId}`,
        method: "DELETE",
      }),
      transformResponse: (raw: ApiEnvelope<{ success: boolean }>) =>
        unwrapEnvelope(raw) as { success: boolean },
      invalidatesTags: (_res, _err, { quotationId, leadId }) => [
        { type: "LeadQuotation", id: quotationId },
        { type: "LeadQuotation", id: `LEAD_${leadId}` },
        { type: "Lead", id: leadId },
        "Activity",
      ],
    }),

    linkQuotationToLead: build.mutation<
      { quotation: LeadQuotationRecord; lead: any },
      { quotationId: string; leadId: string }
    >({
      query: ({ quotationId, leadId }) => ({
        url: `/quotations/${quotationId}/link-lead`,
        method: "POST",
        body: { lead_id: leadId },
      }),
      transformResponse: (raw: ApiEnvelope<{ quotation: LeadQuotationRecord; lead: any }>) =>
        unwrapEnvelope(raw),
      invalidatesTags: (_res, _err, { quotationId, leadId }) => [
        { type: "Quotation", id: quotationId },
        { type: "Quotation", id: "LIST" },
        { type: "LeadQuotation", id: quotationId },
        { type: "LeadQuotation", id: `LEAD_${leadId}` },
        { type: "Lead", id: leadId },
        { type: "Lead", id: "LIST" },
        "Activity",
      ],
    }),

    unlinkQuotationFromLead: build.mutation<
      { quotation: LeadQuotationRecord },
      { quotationId: string; leadId?: string }
    >({
      query: ({ quotationId }) => ({
        url: `/quotations/${quotationId}/unlink-lead`,
        method: "POST",
      }),
      transformResponse: (raw: ApiEnvelope<{ quotation: LeadQuotationRecord }>) =>
        unwrapEnvelope(raw),
      invalidatesTags: (_res, _err, { quotationId, leadId }) => [
        { type: "Quotation", id: quotationId },
        { type: "Quotation", id: "LIST" },
        { type: "LeadQuotation", id: quotationId },
        ...(leadId ? [{ type: "LeadQuotation" as const, id: `LEAD_${leadId}` }] : []),
        ...(leadId ? [{ type: "Lead" as const, id: leadId }] : []),
        { type: "Lead", id: "LIST" },
        "Activity",
      ],
    }),

    listQuotationFollowUps: build.query<LeadQuotationFollowUp[], string>({
      query: (quotationId) => ({
        url: `/quotations/${quotationId}/follow-ups`,
        method: "GET",
      }),
      transformResponse: (raw: ApiEnvelope<LeadQuotationFollowUp[]>) =>
        unwrapEnvelope(raw) ?? [],
      providesTags: (_res, _err, id) => [
        { type: "LeadQuotation", id: `FOLLOWUPS_${id}` },
        { type: "LeadQuotation", id },
      ],
    }),

    scheduleQuotationFollowUp: build.mutation<
      LeadQuotationFollowUp,
      { quotationId: string; leadId?: string; data: ScheduleQuotationFollowUpPayload }
    >({
      query: ({ quotationId, data }) => ({
        url: `/quotations/${quotationId}/follow-ups`,
        method: "POST",
        body: data,
      }),
      transformResponse: (raw: ApiEnvelope<LeadQuotationFollowUp>) =>
        unwrapEnvelope(raw) as LeadQuotationFollowUp,
      invalidatesTags: (_res, _err, { quotationId, leadId }) => [
        { type: "LeadQuotation", id: `FOLLOWUPS_${quotationId}` },
        { type: "LeadQuotation", id: quotationId },
        { type: "Quotation", id: quotationId },
        { type: "Quotation", id: "LIST" },
        ...(leadId ? [{ type: "LeadQuotation" as const, id: `LEAD_${leadId}` }] : []),
        ...(leadId ? [{ type: "Lead" as const, id: leadId }] : []),
        "Activity",
      ],
    }),

    completeQuotationFollowUp: build.mutation<
      { completed: LeadQuotationFollowUp; next?: LeadQuotationFollowUp },
      { followUpId: string; quotationId: string; leadId?: string; data: CompleteQuotationFollowUpPayload }
    >({
      query: ({ followUpId, data }) => ({
        url: `/quotations/follow-ups/${followUpId}/complete`,
        method: "PATCH",
        body: data,
      }),
      transformResponse: (raw: ApiEnvelope<{ completed: LeadQuotationFollowUp; next?: LeadQuotationFollowUp }>) =>
        unwrapEnvelope(raw) as { completed: LeadQuotationFollowUp; next?: LeadQuotationFollowUp },
      invalidatesTags: (_res, _err, { quotationId, leadId }) => [
        { type: "LeadQuotation", id: `FOLLOWUPS_${quotationId}` },
        { type: "LeadQuotation", id: quotationId },
        { type: "Quotation", id: quotationId },
        { type: "Quotation", id: "LIST" },
        ...(leadId ? [{ type: "LeadQuotation" as const, id: `LEAD_${leadId}` }] : []),
        ...(leadId ? [{ type: "Lead" as const, id: leadId }] : []),
        "Activity",
      ],
    }),

    addQuotationFollowUpAction: build.mutation<
      LeadQuotationFollowUp,
      {
        followUpId: string;
        quotationId: string;
        leadId?: string;
        message: string;
        action_type?: string;
        metadata?: Record<string, unknown>;
      }
    >({
      query: ({ followUpId, message, action_type, metadata }) => ({
        url: `/quotations/follow-ups/${followUpId}/actions`,
        method: "POST",
        body: { message, action_type, metadata },
      }),
      transformResponse: (raw: ApiEnvelope<LeadQuotationFollowUp>) =>
        unwrapEnvelope(raw) as LeadQuotationFollowUp,
      invalidatesTags: (_res, _err, { quotationId, leadId }) => [
        { type: "LeadQuotation", id: `FOLLOWUPS_${quotationId}` },
        { type: "LeadQuotation", id: quotationId },
        ...(leadId ? [{ type: "LeadFollowUp" as const, id: `LEAD_${leadId}` }] : []),
      ],
    }),

    reviseQuotation: build.mutation<
      LeadQuotationRecord,
      { quotationId: string; leadId?: string }
    >({
      query: ({ quotationId }) => ({
        url: `/quotations/${quotationId}/revise`,
        method: "POST",
      }),
      transformResponse: (raw: ApiEnvelope<LeadQuotationRecord>) =>
        unwrapEnvelope(raw) as LeadQuotationRecord,
      invalidatesTags: (_res, _err, { leadId }) => [
        { type: "Quotation", id: "LIST" },
        ...(leadId
          ? [
              { type: "LeadQuotation" as const, id: `LEAD_${leadId}` },
              { type: "Lead" as const, id: leadId },
            ]
          : []),
        "Activity",
      ],
    }),

    getQuotationVersion: build.query<
      LeadQuotationRecord,
      { quotationId: string; version: number }
    >({
      query: ({ quotationId, version }) => ({
        url: `/quotations/${quotationId}/versions/${version}`,
      }),
      transformResponse: (raw: ApiEnvelope<LeadQuotationRecord>) =>
        unwrapEnvelope(raw) as LeadQuotationRecord,
      providesTags: (_res, _err, { quotationId, version }) => [
        { type: "LeadQuotation", id: `${quotationId}_v${version}` },
      ],
    }),

    compareQuotationVersions: build.query<
      QuotationVersionComparison,
      { quotationId: string; fromVersion: number; toVersion: number }
    >({
      query: ({ quotationId, fromVersion, toVersion }) => ({
        url: `/quotations/${quotationId}/compare?from=${fromVersion}&to=${toVersion}`,
      }),
      transformResponse: (raw: ApiEnvelope<QuotationVersionComparison>) =>
        unwrapEnvelope(raw) as QuotationVersionComparison,
    }),

    getQuotationDashboardStats: build.query<
      {
        total_quotations: number;
        draft_count: number;
        pending_approval_count: number;
        approved_count: number;
        sent_count: number;
        in_negotiation_count: number;
        active_pipeline_count?: number;
        active_pipeline_value?: number;
        accepted_count: number;
        rejected_count: number;
        expired_count?: number;
        total_quoted_value: number;
        total_won_value: number;
        total_discount_value: number;
        total_expired_value?: number;
        avg_discount_percent: number;
        win_rate: number;
      },
      { from?: string; to?: string; startDate?: string; endDate?: string } | void
    >({
      query: (params) => ({
        url: "/quotations/dashboard-stats",
        method: "GET",
        params: params || undefined,
      }),
      transformResponse: (raw: ApiEnvelope<any>) => unwrapEnvelope(raw),
      providesTags: [
        { type: "Quotation" as const, id: "DASHBOARD_STATS" },
        { type: "Quotation" as const, id: "LIST" },
      ],
    }),

    // Quotation Analytics & Reports Endpoints
    getQuotationReportSummary: build.query<QuotationReportSummary, QuotationReportQueryParams | void>({
      query: (params) => ({
        url: "/quotations/reports/summary",
        method: "GET",
        params: params || undefined,
      }),
      transformResponse: (raw: ApiEnvelope<QuotationReportSummary>) => unwrapEnvelope(raw),
      providesTags: [{ type: "Quotation" as const, id: "REPORTS_SUMMARY" }],
    }),

    getQuotationReportSalesPerformance: build.query<QuotationSalesPerformanceRep[], QuotationReportQueryParams | void>({
      query: (params) => ({
        url: "/quotations/reports/sales-performance",
        method: "GET",
        params: params || undefined,
      }),
      transformResponse: (raw: ApiEnvelope<QuotationSalesPerformanceRep[]>) =>
        (unwrapEnvelope(raw) as QuotationSalesPerformanceRep[]) || [],
      providesTags: [{ type: "Quotation" as const, id: "REPORTS_PERFORMANCE" }],
    }),

    getQuotationReportMonthlyTrends: build.query<QuotationMonthlyTrend[], QuotationReportQueryParams | void>({
      query: (params) => ({
        url: "/quotations/reports/monthly-trends",
        method: "GET",
        params: params || undefined,
      }),
      transformResponse: (raw: ApiEnvelope<QuotationMonthlyTrend[]>) =>
        (unwrapEnvelope(raw) as QuotationMonthlyTrend[]) || [],
      providesTags: [{ type: "Quotation" as const, id: "REPORTS_TRENDS" }],
    }),

    getQuotationReportProductBreakdown: build.query<QuotationProductPerformance[], QuotationReportQueryParams | void>({
      query: (params) => ({
        url: "/quotations/reports/product-breakdown",
        method: "GET",
        params: params || undefined,
      }),
      transformResponse: (raw: ApiEnvelope<QuotationProductPerformance[]>) =>
        (unwrapEnvelope(raw) as QuotationProductPerformance[]) || [],
      providesTags: [{ type: "Quotation" as const, id: "REPORTS_PRODUCTS" }],
    }),

    getQuotationReportFunnel: build.query<QuotationConversionFunnel, QuotationReportQueryParams | void>({
      query: (params) => ({
        url: "/quotations/reports/funnel",
        method: "GET",
        params: params || undefined,
      }),
      transformResponse: (raw: ApiEnvelope<QuotationConversionFunnel>) => unwrapEnvelope(raw),
      providesTags: [{ type: "Quotation" as const, id: "REPORTS_FUNNEL" }],
    }),

    listOrders: build.query<unknown, Record<string, string | undefined> | void>({
      query: (params) => ({
        url: "/quotations/party-orders",
        method: "GET",
        params: params ?? {},
      }),
      transformResponse: (raw: ApiEnvelope<unknown>) => unwrapEnvelope(raw),
      providesTags: ["Orders"],
    }),

    updateOrderPerforma: build.mutation<
      unknown,
      { orderId: string; data: Record<string, any> }
    >({
      query: ({ orderId, data }) => ({
        url: `/quotations/orders/${orderId}/performa`,
        method: "PUT",
        body: data,
      }),
      transformResponse: (raw: ApiEnvelope<unknown>) => unwrapEnvelope(raw),
      invalidatesTags: ["Orders"],
    }),
  }),
});

export type QuotationReportSummary = {
  total_quotations: number;
  total_gross_value: number;
  total_discount_value: number;
  total_net_value: number;
  avg_discount_percent: number;
  avg_deal_size: number;
  avg_won_deal_size: number;
  won_deals: {
    count: number;
    value: number;
    win_rate: number;
  };
  converted_orders: {
    count: number;
    value: number;
    conversion_rate: number;
    overall_conversion_rate: number;
  };
  active_negotiations: {
    count: number;
    value: number;
  };
  status_breakdown: Record<string, { count: number; value: number }>;
};

export type QuotationSalesPerformanceRep = {
  user_id?: string | null;
  name: string;
  email: string;
  department: string;
  total_quotations: number;
  total_quoted_value: number;
  total_discount_value: number;
  total_gross_value: number;
  won_count: number;
  won_value: number;
  converted_count: number;
  converted_value: number;
  expired_count: number;
  expired_value: number;
  rejected_count: number;
  rejected_value: number;
  pending_count: number;
  in_negotiation_count: number;
  pipeline_value?: number;
  win_rate: number;
  avg_discount_percent: number;
};

export type QuotationMonthlyTrend = {
  period_key: string;
  period_label: string;
  total_quotations: number;
  total_quoted_value: number;
  won_count: number;
  won_value: number;
  converted_count: number;
  converted_value: number;
  expired_count: number;
  expired_value: number;
  rejected_count: number;
};

export type QuotationProductPerformance = {
  product_name: string;
  hsn_code?: string;
  unit?: string;
  times_quoted: number;
  total_quantity: number;
  total_quoted_value: number;
  total_discount_value: number;
  won_quantity: number;
  won_value: number;
  converted_quantity: number;
  converted_value: number;
  avg_unit_price: number;
};

export type QuotationConversionFunnel = {
  funnel: Array<{
    stage: string;
    key: string;
    count: number;
    value: number;
    percentage: number;
    description: string;
  }>;
  drop_offs: {
    expired: { count: number; value: number };
    rejected: { count: number; value: number };
    on_hold: { count: number; value: number };
  };
};

export type QuotationReportQueryParams = {
  from?: string;
  to?: string;
  startDate?: string;
  endDate?: string;
  period?: "today" | "this_week" | "this_month" | "last_month" | "this_quarter" | "this_year" | "all_time" | string;
  sales_person?: string;
  status?: string;
};

export const {
  useListLeadQuotationsQuery,
  useGetLeadQuotationQuery,
  useGetDefaultQuotationTermsQuery,
  useCreateLeadQuotationMutation,
  useUpdateLeadQuotationMutation,
  useSubmitLeadQuotationForApprovalMutation,
  useApproveLeadQuotationMutation,
  useRejectLeadQuotationMutation,
  useExtendQuotationValidityMutation,
  useConvertQuotationMutation,
  useDeleteLeadQuotationMutation,
  useLinkQuotationToLeadMutation,
  useUnlinkQuotationFromLeadMutation,
  useListQuotationFollowUpsQuery,
  useScheduleQuotationFollowUpMutation,
  useCompleteQuotationFollowUpMutation,
  useAddQuotationFollowUpActionMutation,
  useReviseQuotationMutation,
  useGetQuotationVersionQuery,
  useLazyGetQuotationVersionQuery,
  useCompareQuotationVersionsQuery,
  useLazyCompareQuotationVersionsQuery,
  useGetQuotationDashboardStatsQuery,
  useGetQuotationReportSummaryQuery,
  useGetQuotationReportSalesPerformanceQuery,
  useGetQuotationReportMonthlyTrendsQuery,
  useGetQuotationReportProductBreakdownQuery,
  useGetQuotationReportFunnelQuery,
  useListOrdersQuery,
  useUpdateOrderPerformaMutation,
} = leadQuotationsApi;

