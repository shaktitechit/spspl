/**
 * @fileoverview Reusable Visit Question Template schema for Complete Visit forms.
 * @module models/VisitQuestionTemplate
 */
const mongoose = require('mongoose');

const visitQuestionItemSchema = new mongoose.Schema({
  label: { type: String, required: true, trim: true },
  input_type: {
    type: String,
    enum: ['boolean', 'text', 'number', 'select', 'date'],
    default: 'boolean',
  },
  options: [{ type: String, trim: true }],
  expected_answer: { type: String, trim: true, default: '' },
  required: { type: Boolean, default: true },
  order: { type: Number, default: 0 },
});

const visitQuestionTemplateSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: '' },
    is_default: { type: Boolean, default: false, index: true },
    is_active: { type: Boolean, default: true, index: true },
    questions: { type: [visitQuestionItemSchema], default: [] },
    created_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    updated_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

module.exports = visitQuestionTemplateSchema;
