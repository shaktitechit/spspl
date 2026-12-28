const mongoose = require('mongoose');

const salaryComponentSchema = new mongoose.Schema(
  {
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspace',
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    code: { type: String, required: true, uppercase: true, trim: true, maxlength: 24 },
    type: {
      type: String,
      enum: ['earning', 'deduction', 'reimbursement'],
      default: 'earning',
    },
    category: {
      type: String,
      enum: ['basic', 'hra', 'allowance', 'statutory', 'bonus', 'other'],
      default: 'allowance',
    },
    calculationType: {
      type: String,
      enum: ['fixed', 'percent_of_basic', 'percent_of_gross'],
      default: 'fixed',
    },
    defaultValue: { type: Number, default: 0, min: 0 },
    isTaxable: { type: Boolean, default: true },
    isStatutory: { type: Boolean, default: false },
    showOnPayslip: { type: Boolean, default: true },
    isActive: { type: Boolean, default: true },
    description: { type: String, trim: true, default: '' },
  },
  { timestamps: true }
);

salaryComponentSchema.index({ workspaceId: 1, code: 1 }, { unique: true });

module.exports = mongoose.model('SalaryComponent', salaryComponentSchema);
