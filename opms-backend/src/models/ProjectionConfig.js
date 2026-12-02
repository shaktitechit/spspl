/**
 * @fileoverview Projection Config model — persists Value vs Quantity mode, Data Type (Approved vs Billed),
 * GST basis (With GST vs Without GST), and tracked Product Groups per (Financial Year × Scope).
 * @module models/ProjectionConfig
 */
const mongoose = require('mongoose');

const projectionConfigSchema = new mongoose.Schema(
  {
    company_id: { type: mongoose.Schema.Types.ObjectId, ref: 'CompanyInfo', index: true },
    financial_year: { type: String, required: true, trim: true, index: true }, // e.g., '2026-2027'
    scope: {
      type: String,
      enum: ['party', 'rep'],
      required: true,
      index: true,
    },
    projection_mode: {
      type: String,
      enum: ['value', 'quantity'],
      default: 'value',
      required: true,
    },
    data_type: {
      type: String,
      enum: ['approved', 'billed'],
      default: 'approved',
      required: true,
    },
    gst_mode: {
      type: String,
      enum: ['with_gst', 'without_gst'],
      default: 'with_gst',
      required: true,
    },
    product_group_ids: {
      type: [String],
      default: [],
    },
    updated_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

projectionConfigSchema.index({ financial_year: 1, scope: 1 }, { unique: true });

const ProjectionConfig =
  mongoose.models.ProjectionConfig ||
  mongoose.model('ProjectionConfig', projectionConfigSchema);

module.exports = {
  projectionConfigSchema,
  ProjectionConfig,
};
