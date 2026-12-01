/**
 * @fileoverview Party geography — district master (belongs to state)
 * @module models/PartyDistrict
 */

import mongoose from "mongoose";

const partyDistrictSchema = new mongoose.Schema(
  {
    company_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CompanyInfo",
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    state: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "PartyState",
      required: true,
      index: true,
    },
    code: {
      type: String,
      trim: true,
      uppercase: true,
    },
    description: {
      type: String,
      trim: true,
    },
    is_active: {
      type: Boolean,
      default: true,
      index: true,
    },
    deletedAt: {
      type: Date,
      default: null,
      index: true,
    },
    created_by: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    updated_by: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
  },
  { timestamps: true }
);

partyDistrictSchema.index(
  { name: 1, state: 1 },
  { unique: true, partialFilterExpression: { deletedAt: { $type: "null" } } }
);

export default mongoose.models.PartyDistrict ||
  mongoose.model("PartyDistrict", partyDistrictSchema);
