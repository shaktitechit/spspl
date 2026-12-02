/**
 * @fileoverview ESM mongoose mirror for ExternalLeadLog (canonical runtime schemas live in data/mongoRegistry.js).
 * @module models/ExternalLeadLog
 */
import mongoose from "mongoose";

const externalLeadLogSchema = new mongoose.Schema(
  {
    request_id: { type: String, required: true, unique: true, index: true },
    api_key: { type: mongoose.Schema.Types.ObjectId, ref: "ApiClientKey", default: null, index: true },
    key_prefix: { type: String, trim: true, default: "" },
    source_code: { type: String, trim: true, lowercase: true, default: "", index: true },
    endpoint: { type: String, trim: true, default: "" },
    method: { type: String, trim: true, default: "POST" },
    external_id: { type: String, trim: true, default: "" },
    idempotency_key: { type: String, trim: true, default: "" },
    status: {
      type: String,
      enum: [
        "CREATED",
        "DUPLICATE",
        "DRY_RUN",
        "PARTIAL_BATCH",
        "VALIDATION_FAILED",
        "AUTH_FAILED",
        "RATE_LIMITED",
        "ERROR",
      ],
      required: true,
      index: true,
    },
    http_status: { type: Number, default: 200 },
    lead: { type: mongoose.Schema.Types.ObjectId, ref: "Lead", default: null, index: true },
    lead_no: { type: String, trim: true, default: "" },
    lead_ids: [{ type: mongoose.Schema.Types.ObjectId, ref: "Lead" }],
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
    ip_address: { type: String, default: "" },
    user_agent: { type: String, default: "" },
    sanitized_headers: { type: mongoose.Schema.Types.Mixed, default: {} },
    raw_payload: { type: mongoose.Schema.Types.Mixed },
    duration_ms: { type: Number, default: 0 },
    error_message: { type: String, default: "" },
  },
  { timestamps: true }
);

externalLeadLogSchema.index({ createdAt: -1 });
externalLeadLogSchema.index({ api_key: 1, createdAt: -1 });
externalLeadLogSchema.index({ status: 1, createdAt: -1 });
externalLeadLogSchema.index({ source_code: 1, external_id: 1 });

export default mongoose.models.ExternalLeadLog ||
  mongoose.model("ExternalLeadLog", externalLeadLogSchema);
