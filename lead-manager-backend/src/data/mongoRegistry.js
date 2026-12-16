/**
 * @fileoverview Registers all mongoose models/schemas used by lead-manager-backend.
 * @module data/mongoRegistry
 */
const mongoose = require('mongoose');
const softDeletePlugin = require('../plugins/softDelete.plugin');

let _cached = null;

function registerModels() {
  // User schema
  if (!mongoose.models.User) {
    const userSchema = new mongoose.Schema(
      {
        company_id: { type: mongoose.Schema.Types.ObjectId, ref: 'CompanyInfo', index: true },
        name: { type: String, required: true, trim: true },
        email: { type: String, required: true, unique: true, lowercase: true, trim: true },
        phone: { type: String, trim: true },
        department: { type: String, trim: true },
        is_active: { type: Boolean, default: true },
        portals: { type: mongoose.Schema.Types.Mixed },
      },
      { timestamps: true }
    );
    mongoose.model('User', userSchema);
  }

  // Party schema
  if (!mongoose.models.Party) {
    const partySchema = new mongoose.Schema(
      {
        company_id: { type: mongoose.Schema.Types.ObjectId, ref: 'CompanyInfo', index: true },
        party_name: { type: String, required: true, trim: true },
        legal_name: { type: String, trim: true },
        party_type: { type: String, trim: true },
        city: { type: String, trim: true },
        state: { type: String, trim: true },
        assigned_users: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true }],
        deletedAt: { type: Date, default: null, index: true },
      },
      { timestamps: true, strict: false }
    );
    partySchema.plugin(softDeletePlugin);
    mongoose.model('Party', partySchema);
  }

  // Attachment schema
  if (!mongoose.models.Attachment) {
    const attachmentSchema = new mongoose.Schema(
      {
        filename: { type: String },
        original_name: { type: String },
        mime_type: { type: String },
        size: { type: Number },
        storage_path: { type: String },
        url: { type: String },
        entity_type: { type: String, default: 'lead', index: true },
        entity_id: { type: mongoose.Schema.Types.Mixed, required: true, index: true },
        category: { type: String },
        uploaded_by: { type: Object },
        remarks: { type: String },
        deletedAt: { type: Date, default: null },
      },
      { timestamps: true, strict: false }
    );
    mongoose.model('Attachment', attachmentSchema);
  }

  // Notification schema
  if (!mongoose.models.Notification) {
    const notificationSchema = new mongoose.Schema(
      {
        user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
        title: { type: String, required: true, trim: true },
        message: { type: String, required: true, trim: true },
        type: { type: String, default: 'info' },
        module: { type: String, default: 'lead_manager' },
        entity_type: String,
        entity_id: mongoose.Schema.Types.ObjectId,
        is_read: { type: Boolean, default: false, index: true },
        read_at: Date,
      },
      { timestamps: true }
    );
    mongoose.model('Notification', notificationSchema);
  }

  // ActivityLog schema
  if (!mongoose.models.ActivityLog) {
    const activityLogSchema = new mongoose.Schema(
      {
        actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
        entity_type: { type: String, required: true, index: true },
        entity_id: { type: mongoose.Schema.Types.ObjectId, index: true },
        action: { type: String, required: true },
        message: String,
        old_value: mongoose.Schema.Types.Mixed,
        new_value: mongoose.Schema.Types.Mixed,
        ip_address: String,
        user_agent: String,
      },
      { timestamps: true }
    );
    mongoose.model('ActivityLog', activityLogSchema);
  }

  // LeadSource schema
  if (!mongoose.models.LeadSource) {
    const leadSourceSchema = new mongoose.Schema(
      {
        name: { type: String, required: true, unique: true, trim: true, index: true },
        code: { type: String, trim: true, lowercase: true },
        description: { type: String, trim: true },
        is_active: { type: Boolean, default: true, index: true },
        is_system: { type: Boolean, default: false },
        created_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        updated_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        deletedAt: { type: Date, default: null, index: true },
      },
      { timestamps: true }
    );
    leadSourceSchema.plugin(softDeletePlugin);
    mongoose.model('LeadSource', leadSourceSchema);
  }

  // LeadDepartment schema
  if (!mongoose.models.LeadDepartment) {
    const leadDepartmentSchema = new mongoose.Schema(
      {
        name: { type: String, required: true, unique: true, trim: true, index: true },
        code: { type: String, trim: true, lowercase: true },
        description: { type: String, trim: true },
        sort_order: { type: Number, default: 100, index: true },
        is_active: { type: Boolean, default: true, index: true },
        is_system: { type: Boolean, default: false },
        created_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        updated_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        deletedAt: { type: Date, default: null, index: true },
      },
      { timestamps: true }
    );
    leadDepartmentSchema.plugin(softDeletePlugin);
    mongoose.model('LeadDepartment', leadDepartmentSchema);
  }

  // LeadGstRate schema
  if (!mongoose.models.LeadGstRate) {
    const leadGstRateSchema = new mongoose.Schema(
      {
        rate: { type: Number, required: true, unique: true, min: 0, max: 100, index: true },
        label: { type: String, trim: true, default: '' },
        description: { type: String, trim: true, default: '' },
        is_active: { type: Boolean, default: true, index: true },
        is_system: { type: Boolean, default: false },
        created_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        updated_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        deletedAt: { type: Date, default: null, index: true },
      },
      { timestamps: true }
    );
    leadGstRateSchema.plugin(softDeletePlugin);
    mongoose.model('LeadGstRate', leadGstRateSchema);
  }

  // LeadLostReason schema
  if (!mongoose.models.LeadLostReason) {
    const leadLostReasonSchema = new mongoose.Schema(
      {
        name: { type: String, required: true, unique: true, trim: true, index: true },
        code: { type: String, trim: true, lowercase: true },
        description: { type: String, trim: true },
        is_active: { type: Boolean, default: true, index: true },
        is_system: { type: Boolean, default: false },
        created_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        updated_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        deletedAt: { type: Date, default: null, index: true },
      },
      { timestamps: true }
    );
    leadLostReasonSchema.plugin(softDeletePlugin);
    mongoose.model('LeadLostReason', leadLostReasonSchema);
  }

  // Lead schema
  if (!mongoose.models.Lead) {
    const leadProductItemSchema = new mongoose.Schema(
      {
        product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product' },
        product_name: { type: String, required: true, trim: true },
        quantity: { type: Number, default: 1 },
        target_price: { type: Number, default: 0 },
        unit: { type: String, default: 'pcs' },
        remarks: String,
      },
      { _id: true }
    );

    const leadContactSchema = new mongoose.Schema(
      {
        name: { type: String, trim: true },
        department: { type: String, trim: true },
        designation: { type: String, trim: true },
        phone: { type: String, trim: true },
        email: { type: String, lowercase: true, trim: true },
        alternate_phone: { type: String, trim: true },
        is_primary: { type: Boolean, default: false },
      },
      { _id: true }
    );

    const leadSchema = new mongoose.Schema(
      {
        company_id: { type: mongoose.Schema.Types.ObjectId, ref: 'CompanyInfo', index: true },
        lead_no: { type: String, required: true, unique: true, index: true },
        name: { type: String, required: true, trim: true, index: true },
        company_name: { type: String, trim: true, index: true },
        email: { type: String, lowercase: true, trim: true, index: true },
        phone: { type: String, trim: true, index: true },
        alternate_phone: { type: String, trim: true },
        contacts: { type: [leadContactSchema], default: [] },

        industry: { type: String, trim: true },
        designation: { type: String, trim: true },
        gst_no: { type: String, trim: true, uppercase: true },
        billing_address: {
          address_line_1: String,
          address_line_2: String,
          city: { type: String, trim: true },
          district: { type: String, trim: true },
          state: { type: String, trim: true },
          pincode: { type: String, trim: true },
          country: { type: String, default: 'India' },
          country_id: { type: mongoose.Schema.Types.ObjectId, ref: 'PartyCountry' },
          state_id: { type: mongoose.Schema.Types.ObjectId, ref: 'PartyState' },
          district_id: { type: mongoose.Schema.Types.ObjectId, ref: 'PartyDistrict' },
          city_id: { type: mongoose.Schema.Types.ObjectId, ref: 'PartyCity' },
        },

        requirement: { type: String, trim: true },
        estimated_value: { type: Number, default: 0, index: true },
        expected_closing_date: { type: Date, index: true },

        source: { type: String, required: true, trim: true, index: true },
        source_id: { type: mongoose.Schema.Types.ObjectId, ref: 'LeadSource' },

        status: {
          type: String,
          enum: [
            'new',
            'assigned',
            'contacted',
            'qualified',
            'unqualified',
            'follow_up',
            'quotation',
            'negotiation',
            'won',
            'lost',
            'converted',
          ],
          default: 'new',
          index: true,
        },

        priority: {
          type: String,
          enum: ['low', 'medium', 'high', 'urgent'],
          default: 'medium',
          index: true,
        },

        department: { type: String, trim: true, default: 'UPS/Batteries', index: true },
        departments: [{ type: String, trim: true }],
        assigned_to: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
        assigned_users: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true }],
        assigned_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        assigned_at: Date,

        party_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Party', index: true },
        contact_person_id: { type: String, trim: true },

        products: { type: [leadProductItemSchema], default: [] },
        notes: { type: String, trim: true },
        tags: [{ type: String, trim: true, lowercase: true }],

        qualification: {
          requirement_confirmed: { type: Boolean, default: false },
          budget_available: { type: Boolean, default: false },
          decision_maker_known: { type: Boolean, default: false },
          purchase_timeline: { type: String, trim: true },
          competition: { type: String, trim: true },
          qualification_notes: { type: String, trim: true },
          qualified_at: Date,
          qualified_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        },

        lost_info: {
          lost_reason: { type: String, trim: true },
          lost_reason_id: { type: mongoose.Schema.Types.ObjectId, ref: 'LeadLostReason' },
          lost_remarks: { type: String, trim: true },
          lost_at: Date,
          lost_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        },

        conversion: {
          converted_at: Date,
          converted_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
          conversion_type: {
            type: String,
            enum: ['existing_customer', 'new_customer', 'quotation', 'order'],
            trim: true,
          },
          party_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Party' },
          order_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Order' },
          quotation_id: { type: mongoose.Schema.Types.ObjectId },
          notes: String,
        },

        last_contacted_at: Date,
        next_follow_up_at: { type: Date, index: true },
        last_activity_at: { type: Date, default: Date.now, index: true },

        indiamart_meta: {
          unique_query_id: { type: String, trim: true },
          query_type: { type: String, trim: true },
          query_time: { type: Date },
          subject: { type: String, trim: true },
          mcat_name: { type: String, trim: true },
          call_duration: { type: String, trim: true },
          receiver_mobile: { type: String, trim: true },
          raw_payload: { type: mongoose.Schema.Types.Mixed },
        },

        external_meta: {
          source_code: { type: String, trim: true, lowercase: true },
          api_key_id: { type: mongoose.Schema.Types.ObjectId, ref: 'ApiClientKey' },
          external_id: { type: String, trim: true },
          idempotency_key: { type: String, trim: true },
          channel: { type: String, trim: true },
          campaign: { type: String, trim: true },
          utm: {
            source: { type: String, trim: true },
            medium: { type: String, trim: true },
            campaign: { type: String, trim: true },
            term: { type: String, trim: true },
            content: { type: String, trim: true },
          },
          custom_fields: { type: mongoose.Schema.Types.Mixed },
          received_at: { type: Date },
          raw_payload: { type: mongoose.Schema.Types.Mixed },
        },

        created_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
        updated_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        deletedAt: { type: Date, default: null, index: true },
      },
      { timestamps: true }
    );

    leadSchema.index({ phone: 1, deletedAt: 1 });
    leadSchema.index({ email: 1, deletedAt: 1 });
    leadSchema.index({ company_name: 1, deletedAt: 1 });
    leadSchema.index({ status: 1, assigned_to: 1, deletedAt: 1 });
    leadSchema.index({ next_follow_up_at: 1, assigned_to: 1, deletedAt: 1 });
    leadSchema.index({ 'indiamart_meta.unique_query_id': 1 }, { sparse: true });
    leadSchema.index(
      { 'external_meta.source_code': 1, 'external_meta.external_id': 1 },
      {
        unique: true,
        partialFilterExpression: {
          deletedAt: null,
          'external_meta.external_id': { $type: 'string', $gt: '' },
        },
      }
    );
    leadSchema.index(
      { 'external_meta.api_key_id': 1, 'external_meta.idempotency_key': 1 },
      {
        unique: true,
        partialFilterExpression: {
          deletedAt: null,
          'external_meta.idempotency_key': { $type: 'string', $gt: '' },
        },
      }
    );
    leadSchema.plugin(softDeletePlugin);
    mongoose.model('Lead', leadSchema);
  }

  // LeadFollowUp schema
  if (!mongoose.models.LeadFollowUp) {
    const leadFollowUpSchema = new mongoose.Schema(
      {
        lead: { type: mongoose.Schema.Types.ObjectId, ref: 'Lead', default: null, index: true },
        quotation: { type: mongoose.Schema.Types.ObjectId, ref: 'LeadQuotation', default: null, index: true },
        follow_up_date: { type: Date, required: true, index: true },
        follow_up_time: { type: String, trim: true },
        type: {
          type: String,
          enum: ['call', 'meeting', 'email', 'whatsapp', 'visit', 'demo', 'note', 'other'],
          default: 'call',
          index: true,
        },
        notes: { type: String, trim: true },
        outcome: { type: String, trim: true },
        actions: [
          {
            author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
            action_type: {
              type: String,
              enum: ['comment', 'call_log', 'whatsapp_log', 'meeting_note', 'outcome', 'rescheduled', 'status_change'],
              default: 'comment',
            },
            message: { type: String, required: true, trim: true },
            metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
            created_at: { type: Date, default: Date.now },
          },
        ],
        status: {
          type: String,
          enum: ['pending', 'completed', 'cancelled', 'rescheduled'],
          default: 'pending',
          index: true,
        },
        next_follow_up_date: { type: Date },
        completed_at: { type: Date },
        completed_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        created_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
        updated_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        deletedAt: { type: Date, default: null, index: true },
      },
      { timestamps: true }
    );
    leadFollowUpSchema.plugin(softDeletePlugin);
    mongoose.model('LeadFollowUp', leadFollowUpSchema);
  }

  // Idempotency log for scheduled digests (one row per user + calendar day)
  if (!mongoose.models.FollowUpDigestLog) {
    const followUpDigestLogSchema = new mongoose.Schema(
      {
        kind: { type: String, required: true, default: 'todays_followups', index: true },
        user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
        digest_date: { type: String, required: true, index: true }, // YYYY-MM-DD in reminder TZ
        follow_up_count: { type: Number, default: 0 },
        sent_at: { type: Date, default: Date.now },
      },
      { timestamps: true }
    );
    followUpDigestLogSchema.index({ kind: 1, user: 1, digest_date: 1 }, { unique: true });
    mongoose.model('FollowUpDigestLog', followUpDigestLogSchema);
  }

  // LeadQuotation schema
  if (!mongoose.models.LeadQuotation) {
    const leadQuotationSchema = new mongoose.Schema(
      {
        quotation_no: { type: String, required: true, unique: true, index: true },
        ref_no: { type: String, trim: true, default: '' },
        customer_ref: { type: String, trim: true, default: '' },
        lead: { type: mongoose.Schema.Types.ObjectId, ref: 'Lead', default: null, index: true },
        party_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Party', default: null },
        quotation_date: { type: Date, default: Date.now },
        valid_until: { type: Date },
        validity_days: { type: Number, default: 15 },
        subject: { type: String, trim: true, default: '' },
        message: { type: String, default: '' },
        quotation_message: { type: String, default: '' },
        customer_name: { type: String, trim: true, default: '' },
        kind_attn: { type: String, trim: true, default: '' },
        phone: { type: String, trim: true, default: '' },
        cell: { type: String, trim: true, default: '' },
        email: { type: String, trim: true, default: '' },
        gstin: { type: String, trim: true, uppercase: true, default: '' },
        show_kind_attn: { type: Boolean, default: true },
        show_customer_ref: { type: Boolean, default: true },
        show_cell: { type: Boolean, default: true },
        show_phone: { type: Boolean, default: true },
        show_email: { type: Boolean, default: true },
        show_gstin: { type: Boolean, default: true },
        show_mrp: { type: Boolean, default: false },
        address: {
          address_line_1: { type: String, default: '' },
          city: { type: String, default: '' },
          district: { type: String, default: '' },
          state: { type: String, default: '' },
          pincode: { type: String, default: '' },
          country: { type: String, default: 'India' },
          country_id: { type: mongoose.Schema.Types.ObjectId, ref: 'PartyCountry' },
          state_id: { type: mongoose.Schema.Types.ObjectId, ref: 'PartyState' },
          district_id: { type: mongoose.Schema.Types.ObjectId, ref: 'PartyDistrict' },
          city_id: { type: mongoose.Schema.Types.ObjectId, ref: 'PartyCity' },
        },
        items: [
          {
            product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product' },
            product_name: { type: String, required: true },
            description: { type: String, default: '' },
            hsn_code: { type: String, default: '' },
            quantity: { type: Number, required: true, default: 1 },
            unit: { type: String, default: 'Nos' },
            mrp: { type: Number, default: 0 },
            rate: { type: Number, required: true, default: 0 },
            discount_percent: { type: Number, default: 0 },
            discount_amount: { type: Number, default: 0 },
            taxable_amount: { type: Number, required: true, default: 0 },
            gst_enabled: { type: Boolean, default: true },
            gst_text: { type: String, trim: true, default: '' },
            gst_rate: { type: Number, default: 0 },
            cgst_rate: { type: Number, default: 0 },
            cgst_amount: { type: Number, default: 0 },
            sgst_rate: { type: Number, default: 0 },
            sgst_amount: { type: Number, default: 0 },
            igst_rate: { type: Number, default: 0 },
            igst_amount: { type: Number, default: 0 },
            total_gst_amount: { type: Number, default: 0 },
            line_total: { type: Number, required: true, default: 0 },
          },
        ],
        total_discount: { type: Number, default: 0 },
        subtotal: { type: Number, default: 0 },
        gst_enabled: { type: Boolean, default: true },
        gst_text: { type: String, trim: true, default: '' },
        total_gst: { type: Number, default: 0 },
        round_off: { type: Number, default: 0 },
        grand_total: { type: Number, default: 0 },
        amount_in_words: { type: String, default: '' },
        terms_and_conditions: [{ type: String }],
        catalogs: [{ type: mongoose.Schema.Types.ObjectId, ref: 'CatalogDocument', default: [] }],
        branch_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', default: null, index: true },
        branch_code: { type: String, default: '' },
        company_branch_name: { type: String, default: '' },
        company_name: { type: String, default: '' },
        company_regd_address: { type: String, default: '' },
        company_phone: { type: String, default: '' },
        company_email: { type: String, default: '' },
        company_gstin: { type: String, default: '' },
        bank_name: { type: String, default: '' },
        account_name: { type: String, default: '' },
        account_number: { type: String, default: '' },
        ifsc_code: { type: String, default: '' },
        branch_name: { type: String, default: '' },
        account_type: { type: String, default: 'Current Account' },
        signatory_name: { type: String, default: '' },
        signatory_phone: { type: String, default: '' },
        signatory_email: { type: String, default: '' },
        signatory_designation: { type: String, default: '' },
        signatory_user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
        sales_person_name: { type: String, trim: true, default: '' },
        sales_person_phone: { type: String, trim: true, default: '' },
        sales_person_email: { type: String, trim: true, default: '' },
        sales_person_designation: { type: String, trim: true, default: 'Sales Executive' },
        sales_person_user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
        secondary_sales_persons: [
          {
            user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
            name: { type: String, trim: true, default: '' },
            phone: { type: String, trim: true, default: '' },
            email: { type: String, trim: true, default: '' },
            designation: { type: String, trim: true, default: 'Sales Executive' },
          },
        ],
        department: { type: String, trim: true, default: 'UPS/Batteries', index: true },
        departments: [{ type: String, trim: true }],
        approval_status: {
          type: String,
          enum: ['pending_approval', 'approved', 'rejected'],
          default: 'pending_approval',
          index: true,
        },
        approved_at: { type: Date, default: null },
        approved_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        rejection_reason: { type: String, default: '' },
        status: {
          type: String,
          enum: ['draft', 'pending_approval', 'approved', 'sent', 'in_negotiation', 'accepted', 'rejected', 'expired', 'on_hold', 'converted'],
          default: 'pending_approval',
          index: true,
        },
        version: { type: Number, default: 1 },
        revision_of: { type: mongoose.Schema.Types.ObjectId, ref: 'LeadQuotation', default: null, index: true },
        revision_history: [
          {
            version: { type: Number, required: true },
            quotation_no: { type: String, default: '' },
            ref_no: { type: String, default: '' },
            customer_ref: { type: String, default: '' },
            quotation_date: { type: Date, default: null },
            valid_until: { type: Date, default: null },
            validity_days: { type: Number, default: 15 },
            subject: { type: String, default: '' },
            message: { type: String, default: '' },
            quotation_message: { type: String, default: '' },
            customer_name: { type: String, default: '' },
            kind_attn: { type: String, default: '' },
            phone: { type: String, default: '' },
            cell: { type: String, default: '' },
            email: { type: String, default: '' },
            gstin: { type: String, default: '' },
            show_kind_attn: { type: Boolean, default: true },
            show_customer_ref: { type: Boolean, default: true },
            show_cell: { type: Boolean, default: true },
            show_phone: { type: Boolean, default: true },
            show_email: { type: Boolean, default: true },
            show_gstin: { type: Boolean, default: true },
            show_mrp: { type: Boolean, default: false },
            address: { type: Object, default: {} },
            items: { type: Array, default: [] },
            subtotal: { type: Number, default: 0 },
            total_discount: { type: Number, default: 0 },
            gst_enabled: { type: Boolean, default: true },
            gst_text: { type: String, trim: true, default: '' },
            total_gst: { type: Number, default: 0 },
            round_off: { type: Number, default: 0 },
            grand_total: { type: Number, default: 0 },
            amount_in_words: { type: String, default: '' },
            terms_and_conditions: { type: Array, default: [] },
            catalogs: { type: Array, default: [] },
            branch_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', default: null },
            branch_code: { type: String, default: '' },
            company_branch_name: { type: String, default: '' },
            company_name: { type: String, default: '' },
            company_regd_address: { type: String, default: '' },
            company_phone: { type: String, default: '' },
            company_email: { type: String, default: '' },
            company_gstin: { type: String, default: '' },
            bank_name: { type: String, default: '' },
            account_name: { type: String, default: '' },
            account_number: { type: String, default: '' },
            ifsc_code: { type: String, default: '' },
            branch_name: { type: String, default: '' },
            account_type: { type: String, default: '' },
            signatory_name: { type: String, default: '' },
            signatory_phone: { type: String, default: '' },
            signatory_email: { type: String, default: '' },
            signatory_designation: { type: String, default: '' },
            signatory_user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
            sales_person_name: { type: String, default: '' },
            sales_person_phone: { type: String, default: '' },
            sales_person_email: { type: String, default: '' },
            sales_person_designation: { type: String, default: '' },
            sales_person_user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
            secondary_sales_persons: { type: Array, default: [] },
            department: { type: String, default: '' },
            departments: [{ type: String }],
            status: { type: String, default: '' },
            approval_status: { type: String, default: '' },
            approved_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
            approved_at: { type: Date, default: null },
            saved_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
            saved_at: { type: Date, default: Date.now },
            change_summary: { type: String, default: '' },
          },
        ],
        lost_reason: { type: String, default: '' },
        proforma_issued_at: { type: Date, default: null },
        customer_po_number: { type: String, trim: true, default: '' },
        customer_po_date: { type: Date, default: null },
        advance_amount: { type: Number, default: 0 },
        payment_mode: { type: String, trim: true, default: '' },
        payment_reference: { type: String, trim: true, default: '' },
        proforma_details: {
          proforma_no: { type: String, trim: true, default: '' },
          invoice_date: { type: Date, default: null },
          customer_po_number: { type: String, trim: true, default: '' },
          customer_po_date: { type: Date, default: null },
          sales_person: { type: String, trim: true, default: '' },
          orc: { type: String, default: 'na' },
          dispatch_date: { type: Date, default: null },
          freight_charges: { type: String, default: 'Extra at actual' },
          payment_terms: { type: String, default: 'On Delivery' },
          transport: { type: String, default: '' },
          ship_to_address: { type: String, default: 'same as billing' },
          customer_type: { type: String, default: 'Dealer' },
          installation_required: { type: String, default: 'No' },
          gst_concession: { type: String, default: 'na' },
          margin_sheet_attached: { type: String, default: 'na' },
          kyc_status: { type: String, default: 'na' },
          remarks: { type: String, default: '' },
          message: { type: String, default: '' },
          generated_at: { type: Date, default: null },
          generated_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        },
        conversion: {
          converted_at: { type: Date, default: null },
          converted_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
          party_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Party', default: null },
          order_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', default: null },
          sale_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Sale', default: null },
          customer_po_number: { type: String, default: '' },
          customer_po_date: { type: Date, default: null },
          advance_amount: { type: Number, default: 0 },
          payment_mode: { type: String, default: '' },
          payment_reference: { type: String, default: '' },
          notes: { type: String, default: '' },
        },
        next_follow_up_at: { type: Date, default: null, index: true },
        last_follow_up_at: { type: Date, default: null },
        expiry_alert_sent_at: { type: Date, default: null },
        validity_extension_history: [
          {
            extended_at: { type: Date, default: Date.now },
            extended_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
            previous_valid_until: { type: Date },
            new_valid_until: { type: Date },
            reason: { type: String, default: '' },
          },
        ],
        created_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
        updated_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        deletedAt: { type: Date, default: null, index: true },
      },
      { timestamps: true }
    );
    leadQuotationSchema.plugin(softDeletePlugin);
    leadQuotationSchema.index({ deletedAt: 1, createdAt: -1 });
    leadQuotationSchema.index({ deletedAt: 1, created_by: 1, createdAt: -1 });
    leadQuotationSchema.index({ deletedAt: 1, sales_person_user: 1, createdAt: -1 });
    leadQuotationSchema.index({ deletedAt: 1, status: 1, createdAt: -1 });
    leadQuotationSchema.index({ deletedAt: 1, valid_until: 1, status: 1 });
    leadQuotationSchema.index({ deletedAt: 1, signatory_user: 1, status: 1, createdAt: -1 });
    mongoose.model('LeadQuotation', leadQuotationSchema);
  }

  // TermsAndConditions schema
  if (!mongoose.models.TermsAndConditions) {
    const termsAndConditionsSchema = new mongoose.Schema(
      {
        title: { type: String, required: true, trim: true, index: true },
        code: { type: String, trim: true, lowercase: true },
        type: { type: String, enum: ['quotation', 'order', 'invoice', 'general'], default: 'general', index: true },
        description: { type: String, trim: true },
        is_active: { type: Boolean, default: true, index: true },
        is_default: { type: Boolean, default: false, index: true },
        created_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        updated_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        deletedAt: { type: Date, default: null, index: true },
      },
      { timestamps: true }
    );
    mongoose.model('TermsAndConditions', termsAndConditionsSchema);
  }

  // TermsText schema
  if (!mongoose.models.TermsText) {
    const termsTextSchema = new mongoose.Schema(
      {
        terms_and_conditions_id: { type: mongoose.Schema.Types.ObjectId, ref: 'TermsAndConditions', required: true, index: true },
        section_heading: { type: String, trim: true },
        text: { type: String, required: true, trim: true },
        sequence: { type: Number, default: 1 },
        sort_order: { type: Number, default: 0 },
        is_active: { type: Boolean, default: true, index: true },
        created_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        updated_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        deletedAt: { type: Date, default: null, index: true },
      },
      { timestamps: true }
    );
    mongoose.model('TermsText', termsTextSchema);
  }

  // CatalogDocument schema
  if (!mongoose.models.CatalogDocument) {
    const catalogDocumentSchema = new mongoose.Schema(
      {
        title: { type: String, required: true, trim: true, index: true },
        code: { type: String, trim: true, uppercase: true },
        category: {
          type: String,
          enum: ['full_catalog', 'brochure', 'datasheet', 'price_list', 'certificate', 'other'],
          default: 'brochure',
          index: true,
        },
        description: { type: String, trim: true },
        tags: [{ type: String, trim: true }],

        file_id: { type: String, required: true },
        filename: { type: String, required: true },
        original_name: { type: String, required: true },
        mime_type: { type: String, required: true },
        size: { type: Number, default: 0 },
        original_size: { type: Number, default: 0 },
        compression_ratio: { type: Number, default: 0 },
        thumbnail_url: { type: String },
        url: { type: String },

        applicable_products: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Product' }],
        department: { type: mongoose.Schema.Types.ObjectId, ref: 'LeadDepartment' },

        is_active: { type: Boolean, default: true, index: true },
        is_featured: { type: Boolean, default: false, index: true },
        sort_order: { type: Number, default: 0 },
        download_count: { type: Number, default: 0 },

        created_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        updated_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        deletedAt: { type: Date, default: null, index: true },
      },
      { timestamps: true }
    );
    catalogDocumentSchema.plugin(softDeletePlugin);
    catalogDocumentSchema.index({ deletedAt: 1, category: 1, is_active: 1, createdAt: -1 });
    catalogDocumentSchema.index({ deletedAt: 1, is_featured: 1, createdAt: -1 });
    mongoose.model('CatalogDocument', catalogDocumentSchema);
  }

  // Product schema
  if (!mongoose.models.Product) {
    const productSchema = new mongoose.Schema(
      {
        company_id: { type: mongoose.Schema.Types.ObjectId, ref: 'CompanyInfo', index: true },
        product_name: { type: String, required: true, trim: true, index: true },
        generic_name: { type: String, trim: true },
        sku: { type: String, trim: true, uppercase: true, index: true },
        product_type: { type: String, default: 'individual' },
        unit: { type: String, default: 'pcs' },
        base_price: { type: Number, default: 0 },
        minimum_sale_rate: { type: Number, default: 0 },
        mrp: { type: Number, default: 0 },
        gst_percent: { type: Number, default: 18 },
        hsn_code: { type: String, trim: true },
        is_active: { type: Boolean, default: true },
        deletedAt: { type: Date, default: null, index: true },
      },
      { timestamps: true, strict: false }
    );
    productSchema.plugin(softDeletePlugin);
    mongoose.model('Product', productSchema);
  }

  // Order item schema
  const orderItemSchema = new mongoose.Schema(
    {
      product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
      product_name: { type: String, required: true, trim: true },
      sku: String,
      brand: String,
      manufacturer: String,
      product_group: String,
      unit: String,
      hsn_code: String,
      gst_percent: { type: Number, default: 18 },
      ordered_quantity: { type: Number, required: true, min: 1 },
      approved_quantity: { type: Number, default: 0 },
      dispatched_quantity: { type: Number, default: 0 },
      delivered_quantity: { type: Number, default: 0 },
      returned_quantity: { type: Number, default: 0 },
      line_status: { type: String, enum: ['active', 'fulfilled', 'cancelled'], default: 'active', index: true },
      free_quantity: { type: Number, default: 0 },
      unit_price: { type: Number, required: true, default: 0 },
      applied_rate_type: { type: String, enum: ['SR', 'SRA', 'CR', 'MANUAL'], default: 'SR' },
      discount_percent: { type: Number, default: 0 },
      discount_amount: { type: Number, default: 0 },
      taxable_amount: { type: Number, default: 0 },
      gst_amount: { type: Number, default: 0 },
      total_amount: { type: Number, default: 0 },
      kit_parent_product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', default: null },
      manual_price_override: { type: Boolean, default: false },
      remarks: String,
    },
    { _id: true, timestamps: true, strict: false }
  );

  // Order schema
  if (!mongoose.models.Order) {
    const orderSchema = new mongoose.Schema(
      {
        company_id: { type: mongoose.Schema.Types.ObjectId, ref: 'CompanyInfo', index: true },
        order_no: { type: String, required: true, unique: true, index: true },
        order_date: { type: Date, default: Date.now, index: true },
        expected_delivery_date: Date,
        priority: { type: String, enum: ['low', 'normal', 'high', 'urgent'], default: 'normal', index: true },
        party: { type: mongoose.Schema.Types.ObjectId, ref: 'Party', index: true },
        customer: { type: mongoose.Schema.Types.ObjectId, ref: 'Party', index: true },
        lead: { type: mongoose.Schema.Types.ObjectId, ref: 'Lead', index: true },
        status: { type: String, default: 'submitted', index: true },
        lifecycle_status: { type: String, default: 'draft', index: true },
        workflow_stage: { type: String, default: 'sales', index: true },
        current_action: { type: String, default: 'submitted', index: true },
        current_revision: { type: Number, default: 1 },
        is_locked: { type: Boolean, default: false },
        current_assignee: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
        assigned_sales_user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
        current_department: { type: String, default: 'sales', index: true },
        pending_with_role: { type: String, default: 'sales', index: true },
        subtotal: { type: Number, default: 0 },
        discount_amount: { type: Number, default: 0 },
        taxable_amount: { type: Number, default: 0 },
        gst_amount: { type: Number, default: 0 },
        grand_total: { type: Number, default: 0 },
        extra_charges: { type: Number, default: 0 },
        penalty_amount: { type: Number, default: 0 },
        damage_charge: { type: Number, default: 0 },
        payment_status: { type: String, default: 'unpaid', index: true },
        billing_status: { type: String, default: 'unbilled', index: true },
        order_items: { type: [orderItemSchema], default: [] },
        order_performa: { type: mongoose.Schema.Types.ObjectId, ref: 'OrderPerforma' },
        remarks: String,
        internal_notes: String,
        created_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
        updated_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        deletedAt: { type: Date, default: null, index: true },
      },
      { timestamps: true, strict: false }
    );
    orderSchema.plugin(softDeletePlugin);
    mongoose.model('Order', orderSchema);
  }

  // Sale schema (commercial sales booked from accepted quotations or directly)
  if (!mongoose.models.Sale) {
    const saleItemSchema = new mongoose.Schema(
      {
        product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', default: null },
        product_name: { type: String, required: true, trim: true },
        description: { type: String, default: '' },
        hsn_code: { type: String, default: '' },
        quantity: { type: Number, required: true, min: 0.0001, default: 1 },
        unit: { type: String, default: 'Nos' },
        mrp: { type: Number, default: 0 },
        rate: { type: Number, required: true, min: 0, default: 0 },
        discount_percent: { type: Number, default: 0 },
        discount_amount: { type: Number, default: 0 },
        taxable_amount: { type: Number, default: 0 },
        gst_enabled: { type: Boolean, default: true },
        gst_text: { type: String, trim: true, default: '' },
        gst_rate: { type: Number, default: 0 },
        cgst_rate: { type: Number, default: 0 },
        cgst_amount: { type: Number, default: 0 },
        sgst_rate: { type: Number, default: 0 },
        sgst_amount: { type: Number, default: 0 },
        igst_rate: { type: Number, default: 0 },
        igst_amount: { type: Number, default: 0 },
        total_gst_amount: { type: Number, default: 0 },
        line_total: { type: Number, required: true, default: 0 },
      },
      { _id: true }
    );

    const salePaymentSchema = new mongoose.Schema(
      {
        amount: { type: Number, required: true, min: 0 },
        payment_date: { type: Date, default: Date.now },
        payment_mode: { type: String, trim: true, default: 'Bank Transfer' },
        reference_no: { type: String, trim: true, default: '' },
        remarks: { type: String, trim: true, default: '' },
        recorded_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        recorded_at: { type: Date, default: Date.now },
      },
      { _id: true }
    );

    const saleSchema = new mongoose.Schema(
      {
        company_id: { type: mongoose.Schema.Types.ObjectId, ref: 'CompanyInfo', index: true },
        sale_no: { type: String, required: true, unique: true, index: true },
        sale_date: { type: Date, default: Date.now, index: true },
        quotation: { type: mongoose.Schema.Types.ObjectId, ref: 'LeadQuotation', default: null, index: true },
        lead: { type: mongoose.Schema.Types.ObjectId, ref: 'Lead', default: null, index: true },
        party_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Party', default: null, index: true },
        order_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', default: null, index: true },
        customer_name: { type: String, trim: true, default: '' },
        kind_attn: { type: String, trim: true, default: '' },
        phone: { type: String, trim: true, default: '' },
        cell: { type: String, trim: true, default: '' },
        email: { type: String, trim: true, default: '' },
        gstin: { type: String, trim: true, uppercase: true, default: '' },
        ref_no: { type: String, trim: true, default: '' },
        customer_ref: { type: String, trim: true, default: '' },
        subject: { type: String, trim: true, default: '' },
        message: { type: String, default: '' },
        quotation_message: { type: String, default: '' },
        billing_address: {
          address_line_1: { type: String, default: '' },
          city: { type: String, default: '' },
          district: { type: String, default: '' },
          state: { type: String, default: '' },
          pincode: { type: String, default: '' },
          country: { type: String, default: 'India' },
        },
        shipping_address: {
          address_line_1: { type: String, default: '' },
          city: { type: String, default: '' },
          district: { type: String, default: '' },
          state: { type: String, default: '' },
          pincode: { type: String, default: '' },
          country: { type: String, default: 'India' },
        },
        items: { type: [saleItemSchema], default: [] },
        quoted_total: { type: Number, default: 0 },
        subtotal: { type: Number, default: 0 },
        total_discount: { type: Number, default: 0 },
        gst_enabled: { type: Boolean, default: true },
        gst_text: { type: String, trim: true, default: '' },
        total_gst: { type: Number, default: 0 },
        round_off: { type: Number, default: 0 },
        grand_total: { type: Number, default: 0, index: true },
        amount_in_words: { type: String, default: '' },
        terms_and_conditions: [{ type: String }],
        catalogs: [{ type: mongoose.Schema.Types.ObjectId, ref: 'CatalogDocument', default: [] }],
        branch_code: { type: String, default: '' },
        company_branch_name: { type: String, default: '' },
        company_name: { type: String, default: '' },
        company_regd_address: { type: String, default: '' },
        company_phone: { type: String, default: '' },
        company_email: { type: String, default: '' },
        company_gstin: { type: String, default: '' },
        bank_name: { type: String, default: '' },
        account_name: { type: String, default: '' },
        account_number: { type: String, default: '' },
        ifsc_code: { type: String, default: '' },
        branch_name: { type: String, default: '' },
        account_type: { type: String, default: '' },
        signatory_name: { type: String, default: '' },
        signatory_phone: { type: String, default: '' },
        signatory_email: { type: String, default: '' },
        signatory_designation: { type: String, default: '' },
        signatory_user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        customer_po_number: { type: String, trim: true, default: '' },
        customer_po_date: { type: Date, default: null },
        payment_terms: { type: String, trim: true, default: 'Advance' },
        payment_status: {
          type: String,
          enum: ['unpaid', 'partial', 'paid'],
          default: 'unpaid',
          index: true,
        },
        paid_amount: { type: Number, default: 0 },
        balance_amount: { type: Number, default: 0 },
        payments: { type: [salePaymentSchema], default: [] },
        sales_person_user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
        sales_person_name: { type: String, trim: true, default: '' },
        sales_person_phone: { type: String, trim: true, default: '' },
        sales_person_email: { type: String, trim: true, default: '' },
        sales_person_designation: { type: String, trim: true, default: '' },
        secondary_sales_persons: [
          {
            user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
            name: { type: String, trim: true, default: '' },
            phone: { type: String, trim: true, default: '' },
            email: { type: String, trim: true, default: '' },
            designation: { type: String, trim: true, default: '' },
          },
        ],
        department: { type: String, trim: true, default: 'UPS/Batteries', index: true },
        departments: [{ type: String, trim: true }],
        branch_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', default: null, index: true },
        status: {
          type: String,
          enum: ['active', 'cancelled'],
          default: 'active',
          index: true,
        },
        cancellation_reason: { type: String, default: '' },
        cancelled_at: { type: Date, default: null },
        cancelled_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        notes: { type: String, default: '' },
        created_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
        updated_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        deletedAt: { type: Date, default: null, index: true },
      },
      { timestamps: true }
    );
    saleSchema.plugin(softDeletePlugin);
    saleSchema.index({ deletedAt: 1, sale_date: -1 });
    saleSchema.index({ deletedAt: 1, sales_person_user: 1, sale_date: -1 });
    saleSchema.index({ deletedAt: 1, status: 1, sale_date: -1 });
    saleSchema.index({ deletedAt: 1, payment_status: 1, sale_date: -1 });
    mongoose.model('Sale', saleSchema);
  }

  // OrderPerforma schema
  if (!mongoose.models.OrderPerforma) {
    const orderPerformaSchema = new mongoose.Schema(
      {
        order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, unique: true, index: true },
        order_no: { type: String, required: true, index: true },
        company_id: { type: mongoose.Schema.Types.ObjectId, ref: 'CompanyInfo', index: true },
        sales_person: { type: String, default: '', trim: true },
        freight_charges: { type: String, default: '', trim: true },
        orc: { type: String, default: '', trim: true },
        transport: { type: String, default: '', trim: true },
        dispatch_date: { type: Date, default: null },
        ship_to_address: { type: String, default: '', trim: true },
        payment_terms: { type: String, default: '', trim: true },
        customer_type: { type: String, default: '', trim: true },
        installation_required: { type: String, default: '', trim: true },
        gst_concession: { type: String, default: '', trim: true },
        margin_sheet_attached: { type: String, default: '', trim: true },
        kyc_status: { type: String, default: '', trim: true },
        remarks: { type: String, default: '', trim: true },
        po_attachment: { type: mongoose.Schema.Types.ObjectId, ref: 'Attachment' },
        cost_sheet_attachment: { type: mongoose.Schema.Types.ObjectId, ref: 'Attachment' },
        aadhaar_attachment: { type: mongoose.Schema.Types.ObjectId, ref: 'Attachment' },
        pan_attachment: { type: mongoose.Schema.Types.ObjectId, ref: 'Attachment' },
        gst_attachment: { type: mongoose.Schema.Types.ObjectId, ref: 'Attachment' },
        created_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        updated_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        deletedAt: { type: Date, default: null, index: true },
      },
      { timestamps: true, strict: false }
    );
    orderPerformaSchema.index({ order: 1, deletedAt: 1 });
    orderPerformaSchema.plugin(softDeletePlugin);
    mongoose.model('OrderPerforma', orderPerformaSchema);
  }

  // OrderApproval schema
  if (!mongoose.models.OrderApproval) {
    const orderApprovalSchema = new mongoose.Schema(
      {
        approval_no: { type: String, unique: true, sparse: true, index: true },
        order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
        revision_number: { type: Number, default: 1, index: true },
        ordered_total_amount: { type: Number },
        approved_total_amount: { type: Number, default: 0 },
        rejected_total_amount: { type: Number, default: 0 },
        is_sales_submited: { type: Boolean, default: false },
        sales_submitted_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        sales_submitted_at: Date,
        submitted_by_role: { type: String, enum: ['sales', 'coordinator', 'admin'] },
        is_admin_approved: { type: Boolean, default: false },
        is_finance_approved: { type: Boolean, default: false },
        is_account_approved: { type: Boolean, default: false },
        rates_reviewed: { type: Boolean, default: false },
        all_rates_mapped: { type: Boolean, default: false },
        is_due_sheet_uploaded: { type: Boolean, default: false, index: true },
        approval_notes: String,
        approval_items: { type: Array, default: [] },
        reviewed_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        reviewed_at: Date,
        created_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        deletedAt: { type: Date, default: null, index: true },
      },
      { timestamps: true, strict: false }
    );
    orderApprovalSchema.plugin(softDeletePlugin);
    mongoose.model('OrderApproval', orderApprovalSchema);
  }

  // LeadReportingEdge schema — who reports to whom in lead_manager portal
  if (!mongoose.models.LeadReportingEdge) {
    const reportingEdgeSchema = new mongoose.Schema(
      {
        subordinate: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User',
          required: true,
        },
        manager: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User',
          required: true,
          index: true,
        },
        subordinate_role: {
          type: String,
          enum: ['executive', 'coordinator', 'manager'],
          required: true,
        },
        manager_role: {
          type: String,
          enum: ['coordinator', 'manager', 'admin'],
          required: true,
        },
        is_active: { type: Boolean, default: true, index: true },
        created_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        updated_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      },
      { timestamps: true }
    );
    reportingEdgeSchema.index(
      { subordinate: 1, manager: 1 },
      { unique: true, partialFilterExpression: { is_active: true } }
    );
    mongoose.model('LeadReportingEdge', reportingEdgeSchema);
  }

  // IndiaMartWebhookLog schema
  if (!mongoose.models.IndiaMartWebhookLog) {
    const indiaMartWebhookLogSchema = new mongoose.Schema(
      {
        unique_query_id: { type: String, trim: true, index: true },
        sender_name: { type: String, trim: true },
        sender_mobile: { type: String, trim: true },
        sender_email: { type: String, trim: true },
        query_type: { type: String, trim: true },
        query_product_name: { type: String, trim: true },
        status: {
          type: String,
          enum: ['PROCESSED', 'DUPLICATE', 'INVALID', 'FAILED'],
          default: 'PROCESSED',
          index: true,
        },
        http_status: { type: Number, default: 200 },
        message: { type: String },
        lead: { type: mongoose.Schema.Types.ObjectId, ref: 'Lead', index: true },
        ip_address: { type: String },
        request_headers: { type: mongoose.Schema.Types.Mixed },
        raw_payload: { type: mongoose.Schema.Types.Mixed },
        error: { type: String },
      },
      { timestamps: true }
    );
    indiaMartWebhookLogSchema.index({ createdAt: -1 });
    mongoose.model('IndiaMartWebhookLog', indiaMartWebhookLogSchema);
  }

  // IndiaMartSyncLog schema
  if (!mongoose.models.IndiaMartSyncLog) {
    const indiaMartSyncLogSchema = new mongoose.Schema(
      {
        run_type: {
          type: String,
          enum: ['CRON', 'MANUAL'],
          default: 'CRON',
          index: true,
        },
        status: {
          type: String,
          enum: ['SUCCESS', 'NO_RECORDS', 'RATE_LIMITED', 'ERROR'],
          default: 'SUCCESS',
          index: true,
        },
        http_code: { type: Number },
        api_message: { type: String },
        total_records: { type: Number, default: 0 },
        new_leads_count: { type: Number, default: 0 },
        duplicate_count: { type: Number, default: 0 },
        error_count: { type: Number, default: 0 },
        lead_ids: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Lead' }],
        error_details: { type: String },
        duration_ms: { type: Number, default: 0 },
        triggered_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      },
      { timestamps: true }
    );
    indiaMartSyncLogSchema.index({ createdAt: -1 });
    mongoose.model('IndiaMartSyncLog', indiaMartSyncLogSchema);
  }

  // ApiClientKey schema (Database-managed API keys for external lead sources)
  if (!mongoose.models.ApiClientKey) {
    const apiClientKeySchema = new mongoose.Schema(
      {
        name: { type: String, required: true, trim: true },
        description: { type: String, trim: true, default: '' },
        key_prefix: { type: String, required: true, trim: true, index: true },
        key_hash: { type: String, required: true, unique: true, index: true },
        previous_key_hash: { type: String, sparse: true, index: true },
        previous_key_expires_at: { type: Date, default: null },
        environment: {
          type: String,
          enum: ['live', 'test'],
          default: 'live',
          index: true,
        },
        source_name: { type: String, required: true, trim: true },
        source_code: { type: String, required: true, trim: true, lowercase: true, index: true },
        source_id: { type: mongoose.Schema.Types.ObjectId, ref: 'LeadSource', default: null },
        company_id: { type: mongoose.Schema.Types.ObjectId, ref: 'CompanyInfo', default: null },
        default_department: { type: String, trim: true, default: 'UPS/Batteries' },
        default_departments: [{ type: String, trim: true }],
        default_priority: {
          type: String,
          enum: ['low', 'medium', 'high', 'urgent'],
          default: 'medium',
        },
        default_assign_to: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        default_assign_users: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
        default_tags: [{ type: String, trim: true, lowercase: true }],
        scopes: {
          type: [String],
          default: ['leads:write'],
        },
        rate_limit: {
          requests_per_minute: { type: Number, default: 60, min: 1 },
          requests_per_hour: { type: Number, default: 1000, min: 1 },
          requests_per_day: { type: Number, default: 10000, min: 1 },
          max_batch_size: { type: Number, default: 50, min: 1, max: 100 },
        },
        allowed_ips: [{ type: String, trim: true }],
        allowed_origins: [{ type: String, trim: true }],
        validation_config: {
          strict_unknown_fields: { type: Boolean, default: true },
          require_external_id: { type: Boolean, default: false },
          dedupe_strategy: {
            type: String,
            enum: ['external_id', 'external_id_or_contact', 'contact_window', 'none'],
            default: 'external_id_or_contact',
          },
          dedupe_window_hours: { type: Number, default: 24, min: 1, max: 720 },
          field_mapping: { type: mongoose.Schema.Types.Mixed, default: {} },
        },
        status: {
          type: String,
          enum: ['active', 'revoked', 'expired'],
          default: 'active',
          index: true,
        },
        expires_at: { type: Date, default: null },
        last_used_at: { type: Date, default: null },
        last_used_ip: { type: String, trim: true, default: '' },
        stats: {
          total_requests: { type: Number, default: 0 },
          total_leads_created: { type: Number, default: 0 },
          total_duplicates: { type: Number, default: 0 },
          total_errors: { type: Number, default: 0 },
        },
        created_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        updated_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        revoked_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        revoked_at: { type: Date, default: null },
        deletedAt: { type: Date, default: null, index: true },
      },
      { timestamps: true }
    );
    apiClientKeySchema.index({ status: 1, deletedAt: 1 });
    apiClientKeySchema.index({ source_code: 1, deletedAt: 1 });
    apiClientKeySchema.plugin(softDeletePlugin);
    mongoose.model('ApiClientKey', apiClientKeySchema);
  }

  // ExternalLeadLog schema (Audit & troubleshooting log for external lead ingestion API)
  if (!mongoose.models.ExternalLeadLog) {
    const retentionDays = Math.max(parseInt(process.env.EXTERNAL_API_LOG_RETENTION_DAYS || '90', 10) || 90, 1);
    const externalLeadLogSchema = new mongoose.Schema(
      {
        request_id: { type: String, required: true, unique: true, index: true },
        api_key: { type: mongoose.Schema.Types.ObjectId, ref: 'ApiClientKey', default: null, index: true },
        key_prefix: { type: String, trim: true, default: '' },
        source_code: { type: String, trim: true, lowercase: true, default: '', index: true },
        endpoint: { type: String, trim: true, default: '' },
        method: { type: String, trim: true, default: 'POST' },
        external_id: { type: String, trim: true, default: '' },
        idempotency_key: { type: String, trim: true, default: '' },
        status: {
          type: String,
          enum: [
            'CREATED',
            'DUPLICATE',
            'DRY_RUN',
            'PARTIAL_BATCH',
            'VALIDATION_FAILED',
            'AUTH_FAILED',
            'RATE_LIMITED',
            'ERROR',
          ],
          required: true,
          index: true,
        },
        http_status: { type: Number, default: 200 },
        lead: { type: mongoose.Schema.Types.ObjectId, ref: 'Lead', default: null, index: true },
        lead_no: { type: String, trim: true, default: '' },
        lead_ids: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Lead' }],
        batch_summary: {
          total: { type: Number, default: 0 },
          created: { type: Number, default: 0 },
          duplicate: { type: Number, default: 0 },
          failed: { type: Number, default: 0 },
        },
        validation_errors: [
          {
            path: { type: String },
            code: { type: String },
            message: { type: String },
          },
        ],
        ip_address: { type: String, default: '' },
        user_agent: { type: String, default: '' },
        sanitized_headers: { type: mongoose.Schema.Types.Mixed, default: {} },
        raw_payload: { type: mongoose.Schema.Types.Mixed },
        duration_ms: { type: Number, default: 0 },
        error_message: { type: String, default: '' },
      },
      { timestamps: true }
    );
    externalLeadLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: retentionDays * 86400 });
    externalLeadLogSchema.index({ createdAt: -1 });
    externalLeadLogSchema.index({ api_key: 1, createdAt: -1 });
    externalLeadLogSchema.index({ status: 1, createdAt: -1 });
    externalLeadLogSchema.index({ source_code: 1, external_id: 1 });
    mongoose.model('ExternalLeadLog', externalLeadLogSchema);
  }

  _cached = {
    User: mongoose.model('User'),
    CompanyInfo: mongoose.models.CompanyInfo || null,
    Party: mongoose.model('Party'),
    Attachment: mongoose.model('Attachment'),
    Notification: mongoose.model('Notification'),
    ActivityLog: mongoose.model('ActivityLog'),
    Lead: mongoose.model('Lead'),
    LeadFollowUp: mongoose.model('LeadFollowUp'),
    FollowUpDigestLog: mongoose.model('FollowUpDigestLog'),
    LeadQuotation: mongoose.model('LeadQuotation'),
    LeadSource: mongoose.model('LeadSource'),
    LeadDepartment: mongoose.model('LeadDepartment'),
    LeadGstRate: mongoose.model('LeadGstRate'),
    LeadLostReason: mongoose.model('LeadLostReason'),
    TermsAndConditions: mongoose.model('TermsAndConditions'),
    TermsText: mongoose.model('TermsText'),
    CatalogDocument: mongoose.model('CatalogDocument'),
    Product: mongoose.model('Product'),
    Order: mongoose.model('Order'),
    Sale: mongoose.model('Sale'),
    OrderPerforma: mongoose.model('OrderPerforma'),
    OrderApproval: mongoose.model('OrderApproval'),
    LeadReportingEdge: mongoose.model('LeadReportingEdge'),
    IndiaMartWebhookLog: mongoose.model('IndiaMartWebhookLog'),
    IndiaMartSyncLog: mongoose.model('IndiaMartSyncLog'),
    ApiClientKey: mongoose.model('ApiClientKey'),
    ExternalLeadLog: mongoose.model('ExternalLeadLog'),
  };

  return _cached;
}

function getModels() {
  if (_cached) return _cached;
  return registerModels();
}

module.exports = {
  registerModels,
  getModels,
};
