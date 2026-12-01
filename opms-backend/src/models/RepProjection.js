/**
 * @fileoverview Sales Rep Projection model — stores 3D target projections (Sales Person × Month × Product Group)
 * @module models/RepProjection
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

const repMonthProjectionSchema = new mongoose.Schema(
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

const repProjectionSchema = new mongoose.Schema(
  {
    company_id: { type: mongoose.Schema.Types.ObjectId, ref: 'CompanyInfo', index: true },
    financial_year: { type: String, required: true, index: true }, // e.g., '2026-2027'
    sales_person: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    sales_person_name: { type: String, required: true, trim: true },

    months: [repMonthProjectionSchema],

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

repProjectionSchema.index(
  { financial_year: 1, sales_person: 1 },
  { unique: true, partialFilterExpression: { deletedAt: { $type: 'null' } } }
);

repProjectionSchema.plugin(softDeletePlugin);

const RepProjection =
  mongoose.models.RepProjection ||
  mongoose.model('RepProjection', repProjectionSchema);

module.exports = {
  repProjectionSchema,
  RepProjection,
};
