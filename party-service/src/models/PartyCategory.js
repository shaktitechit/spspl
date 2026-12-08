/**
 * @fileoverview PartyCategory Model
 * @module models/PartyCategory
 */
import mongoose from "mongoose";

const partyCategorySchema = new mongoose.Schema(
  {
    company_id: { type: mongoose.Schema.Types.ObjectId, ref: "CompanyInfo", index: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: "" },
    is_active: { type: Boolean, default: true, index: true },
    deletedAt: { type: Date, default: null, index: true },
    created_by: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    updated_by: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

partyCategorySchema.index(
  { name: 1 },
  { unique: true, partialFilterExpression: { deletedAt: { $type: "null" } } }
);

export default mongoose.models.PartyCategory ||
  mongoose.model("PartyCategory", partyCategorySchema);
