/**
 * @fileoverview Party geography — country master
 * @module models/PartyCountry
 */

import mongoose from "mongoose";

const partyCountrySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    iso_code: {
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

partyCountrySchema.index(
  { name: 1 },
  { unique: true, partialFilterExpression: { deletedAt: null } }
);

export default mongoose.models.PartyCountry ||
  mongoose.model("PartyCountry", partyCountrySchema);
