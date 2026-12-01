/**
 * @fileoverview Party Projection model — stores 3D target projections (Party × Month × Product Group)
 * @module models/PartyProjection
 */
const mongoose = require('mongoose');
const softDeletePlugin = require('../plugins/softDelete.plugin');

const projectionCellSchema = new mongoose.Schema(
  {
    product_group_id: { type: String, required: true },
    product_group_name: { type: String, required: true },
    quantity: { type: Number, default: 0, min: 0 },
    value: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

const partyMonthProjectionSchema = new mongoose.Schema(
  {
    month_key: { type: String, required: true }, // 'apr'..'mar'
    month_number: { type: Number, required: true, min: 1, max: 12 },
    quarter: { type: String, enum: ['Q1', 'Q2', 'Q3', 'Q4'], required: true },
    product_groups: [projectionCellSchema],
    total_quantity: { type: Number, default: 0 },
    total_value: { type: Number, default: 0 },
  },
  { _id: false }
);

const partyProjectionSchema = new mongoose.Schema(
  {
    company_id: { type: mongoose.Schema.Types.ObjectId, ref: 'CompanyInfo', index: true },
    financial_year: { type: String, required: true, index: true }, // e.g., '2026-2027'
    party: { type: mongoose.Schema.Types.ObjectId, ref: 'Party', required: true, index: true },
    party_name: { type: String, required: true, trim: true },
    city: { type: String, trim: true, default: '' },

    months: [partyMonthProjectionSchema],

    annual_total: {
      product_groups: [projectionCellSchema],
      total_quantity: { type: Number, default: 0 },
      total_value: { type: Number, default: 0 },
    },

    created_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    updated_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    deletedAt: { type: Date, default: null, index: true },
  },
  { timestamps: true }
);

partyProjectionSchema.index(
  { financial_year: 1, party: 1 },
  { unique: true, partialFilterExpression: { deletedAt: { $type: 'null' } } }
);
partyProjectionSchema.index({ financial_year: 1, city: 1 });

partyProjectionSchema.plugin(softDeletePlugin);

const PartyProjection =
  mongoose.models.PartyProjection ||
  mongoose.model('PartyProjection', partyProjectionSchema);

module.exports = {
  partyProjectionSchema,
  PartyProjection,
};
