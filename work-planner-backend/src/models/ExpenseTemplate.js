/**
 * @fileoverview Reusable Expense Template schema for Work Planner user expense policies & forms.
 * @module models/ExpenseTemplate
 */
const mongoose = require('mongoose');

const expenseCustomFieldSchema = new mongoose.Schema({
  label: { type: String, required: true, trim: true },
  input_type: {
    type: String,
    enum: ['text', 'number', 'boolean', 'select', 'date'],
    default: 'text',
  },
  options: [{ type: String, trim: true }],
  example: { type: String, trim: true, default: '' },
  required: { type: Boolean, default: false },
});

const expenseRuleSchema = new mongoose.Schema({
  label: { type: String, required: true, trim: true },
  expense_type: { type: String, trim: true, default: 'Reimbursement' },
  category: { type: String, required: true, trim: true, default: 'Travel' },
  sub_category: { type: String, trim: true, default: '' },
  sub_categories: [{ type: String, trim: true }],
  input_type: {
    type: String,
    enum: ['amount', 'mileage', 'per_day', 'quantity'],
    default: 'amount',
  },
  mileage_input_type: {
    type: String,
    enum: ['meter_reading', 'direct_km', 'both'],
    default: 'meter_reading',
  },
  example: { type: String, trim: true, default: '' },
  custom_fields: { type: [expenseCustomFieldSchema], default: [] },
  max_amount: { type: Number, min: 0, default: 0 },
  rate_per_km: { type: Number, min: 0, default: 0 },
  unit_rate: { type: Number, min: 0, default: 0 },
  auto_calculate: { type: Boolean, default: true },
  default_payment_mode: {
    type: String,
    enum: ['', 'Cash', 'UPI', 'Card', 'Bank Transfer', 'Company Card'],
    default: '',
  },
  receipt_required: { type: Boolean, default: false },
  notes: { type: String, trim: true, default: '' },
  order: { type: Number, default: 0 },
});

const expenseTemplateSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: '' },
    is_default: { type: Boolean, default: false, index: true },
    is_active: { type: Boolean, default: true, index: true },
    daily_outstation_limit: { type: Number, min: 0, default: 600 },
    fuel_rate_two_wheeler_per_km: { type: Number, min: 0, default: 3.5 },
    fuel_rate_four_wheeler_per_km: { type: Number, min: 0, default: 6.0 },
    receipt_required_threshold_amount: { type: Number, min: 0, default: 200 },
    expense_submission_window_days: { type: Number, min: 0, default: 3 },
    two_level_approval_required: { type: Boolean, default: false },
    rules: { type: [expenseRuleSchema], default: [] },
    created_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    updated_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

module.exports = expenseTemplateSchema;
