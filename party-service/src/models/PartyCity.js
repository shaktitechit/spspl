/**
 * @fileoverview Party geography — city / town master (belongs to state & optional district)
 * @module models/PartyCity
 */

import mongoose from "mongoose";

const partyCitySchema = new mongoose.Schema(
  {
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
    district: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "PartyDistrict",
      default: null,
      index: true,
    },
    locality_type: {
      type: String,
      enum: ["city", "town", "other"],
      default: "city",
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

partyCitySchema.index(
  { name: 1, district: 1 },
  {
    unique: true,
    partialFilterExpression: {
      district: { $type: "objectId" },
      deletedAt: { $type: "null" },
    },
  }
);
partyCitySchema.index(
  { name: 1, state: 1 },
  {
    unique: true,
    partialFilterExpression: {
      district: { $type: "null" },
      deletedAt: { $type: "null" },
    },
  }
);

export default mongoose.models.PartyCity ||
  mongoose.model("PartyCity", partyCitySchema);
