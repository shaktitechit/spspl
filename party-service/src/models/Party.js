/**
 * @fileoverview Customer / supplier / both (hospital, distributor, OEM). Canonical runtime: data/mongoRegistry.js.
 * @module models/Party
 */
import mongoose from "mongoose";

const partyAddressSchema = new mongoose.Schema(
  {
    address_line_1: String,
    address_line_2: String,
    city: String,
    district: String,
    state: String,
    pincode: String,
    country: { type: String, default: "India" },
  },
  { _id: false }
);

const partyContactSchema = new mongoose.Schema(
  {
    name: { type: String, trim: true },
    department: { type: String, trim: true },
    designation: { type: String, trim: true },
    phone: { type: String, trim: true },
    email: { type: String, lowercase: true, trim: true },
    alternate_phone: { type: String, trim: true },
  },
  { _id: false }
);

const partyShippingAddressSchema = new mongoose.Schema(
  {
    label: { type: String, trim: true, default: "" },
    recipient_name: { type: String, trim: true, default: "" },
    phone: { type: String, trim: true, default: "" },
    gst_no: { type: String, uppercase: true, trim: true, default: "" },
    address_line_1: { type: String, trim: true, default: "" },
    address_line_2: { type: String, trim: true, default: "" },
    city: { type: String, trim: true, default: "" },
    district: { type: String, trim: true, default: "" },
    state: { type: String, trim: true, default: "" },
    pincode: { type: String, trim: true, default: "" },
    country: { type: String, trim: true, default: "India" },
    is_default: { type: Boolean, default: false },
  },
  { _id: true, timestamps: true }
);

const partySchema = new mongoose.Schema(
  {
    company_id: { type: mongoose.Schema.Types.ObjectId, ref: "CompanyInfo", index: true },
    party_type: {
      type: String,
      enum: ["customer", "supplier", "both", "leads", "lead", "quotation", "quotations", "visits", "visit"],
      default: "customer",
      index: true,
    },
    party_name: { type: String, required: true, trim: true },
    contact_person: { type: String, trim: true },
    mobile: { type: String, trim: true },
    email: { type: String, lowercase: true, trim: true },
    contacts: { type: [partyContactSchema], default: [] },
    gst_no: { type: String, uppercase: true, trim: true },
    party_name_normalized: { type: String, index: true },
    normalized_phones: { type: [String], default: [], index: true },
    drug_license_no: { type: String, trim: true },
    billing_address: partyAddressSchema,
    shipping_address: partyAddressSchema,
    shipping_addresses: { type: [partyShippingAddressSchema], default: [] },
    district: { type: String, trim: true },
    state: { type: String, trim: true },
    country_id: { type: mongoose.Schema.Types.ObjectId, ref: "PartyCountry", index: true },
    state_id: { type: mongoose.Schema.Types.ObjectId, ref: "PartyState", index: true },
    district_id: { type: mongoose.Schema.Types.ObjectId, ref: "PartyDistrict", index: true },
    city_id: { type: mongoose.Schema.Types.ObjectId, ref: "PartyCity", index: true },
    zone_id: { type: mongoose.Schema.Types.ObjectId, ref: "Zone", index: true },
    category_id: { type: mongoose.Schema.Types.ObjectId, ref: "PartyCategory", default: null, index: true },
    payment_terms: { type: String, trim: true },
    /** Trace import from legacy Customer document during migration */
    legacy_customer: { type: mongoose.Schema.Types.ObjectId, ref: "Customer", unique: true, sparse: true },
    is_active: { type: Boolean, default: true },
    /** Highlighted / featured party for catalogs and dashboards */
    is_featured: { type: Boolean, default: false, index: true },
    sra: { type: Boolean, default: false },
    sra_from_date: { type: Date, default: null },
    sra_to_date: { type: Date, default: null },
    assigned_users: [{ type: mongoose.Schema.Types.ObjectId, ref: "User", index: true }],
    created_by: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    deletedAt: { type: Date, default: null, index: true },
  },
  { timestamps: true }
);

partySchema.index({ party_name: 1 });
partySchema.index(
  { gst_no: 1 },
  {
    unique: true,
    partialFilterExpression: {
      deletedAt: null,
      gst_no: { $type: "string", $gt: "" },
    },
  }
);
partySchema.index({ is_featured: 1, is_active: 1 });
partySchema.index({ assigned_users: 1, deletedAt: 1 });

export default mongoose.models.Party || mongoose.model("Party", partySchema);
