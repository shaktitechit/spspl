/**
 * @fileoverview ESM mongoose mirror for LeadGstRate (canonical runtime schemas live in data/mongoRegistry.js).
 * @module models/LeadGstRate
 */
import mongoose from "mongoose";

const leadGstRateSchema = new mongoose.Schema(
  {
    rate: { type: Number, required: true, unique: true, min: 0, max: 100, index: true },
    label: { type: String, trim: true, default: "" },
    description: { type: String, trim: true, default: "" },
    is_active: { type: Boolean, default: true, index: true },
    is_system: { type: Boolean, default: false },
    created_by: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    updated_by: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    deletedAt: { type: Date, default: null, index: true },
  },
  { timestamps: true }
);

export default mongoose.models.LeadGstRate ||
  mongoose.model("LeadGstRate", leadGstRateSchema);
