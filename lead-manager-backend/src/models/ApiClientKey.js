/**
 * @fileoverview ESM mongoose mirror for ApiClientKey (canonical runtime schemas live in data/mongoRegistry.js).
 * @module models/ApiClientKey
 */
import mongoose from "mongoose";

const apiClientKeySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: "" },
    key_prefix: { type: String, required: true, trim: true, index: true },
    key_hash: { type: String, required: true, unique: true, index: true },
    previous_key_hash: { type: String, sparse: true, index: true },
    previous_key_expires_at: { type: Date, default: null },
    environment: {
      type: String,
      enum: ["live", "test"],
      default: "live",
      index: true,
    },
    source_name: { type: String, required: true, trim: true },
    source_code: { type: String, required: true, trim: true, lowercase: true, index: true },
    source_id: { type: mongoose.Schema.Types.ObjectId, ref: "LeadSource", default: null },
    company_id: { type: mongoose.Schema.Types.ObjectId, ref: "CompanyInfo", default: null },
    default_department: { type: String, trim: true, default: "UPS/Batteries" },
    default_departments: [{ type: String, trim: true }],
    default_priority: {
      type: String,
      enum: ["low", "medium", "high", "urgent"],
      default: "medium",
    },
    default_assign_to: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    default_assign_users: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    default_tags: [{ type: String, trim: true, lowercase: true }],
    scopes: {
      type: [String],
      default: ["leads:write"],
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
        enum: ["external_id", "external_id_or_contact", "contact_window", "none"],
        default: "external_id_or_contact",
      },
      dedupe_window_hours: { type: Number, default: 24, min: 1, max: 720 },
      field_mapping: { type: mongoose.Schema.Types.Mixed, default: {} },
    },
    status: {
      type: String,
      enum: ["active", "revoked", "expired"],
      default: "active",
      index: true,
    },
    expires_at: { type: Date, default: null },
    last_used_at: { type: Date, default: null },
    last_used_ip: { type: String, trim: true, default: "" },
    stats: {
      total_requests: { type: Number, default: 0 },
      total_leads_created: { type: Number, default: 0 },
      total_duplicates: { type: Number, default: 0 },
      total_errors: { type: Number, default: 0 },
    },
    created_by: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    updated_by: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    revoked_by: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    revoked_at: { type: Date, default: null },
    deletedAt: { type: Date, default: null, index: true },
  },
  { timestamps: true }
);

apiClientKeySchema.index({ status: 1, deletedAt: 1 });
apiClientKeySchema.index({ source_code: 1, deletedAt: 1 });

export default mongoose.models.ApiClientKey ||
  mongoose.model("ApiClientKey", apiClientKeySchema);
