const mongoose = require('mongoose');

const templateItemSchema = new mongoose.Schema(
  {
    componentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SalaryComponent',
      required: true,
    },
    calculationType: {
      type: String,
      enum: ['fixed', 'percent_of_basic', 'percent_of_gross'],
      default: 'fixed',
    },
    value: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

const salaryTemplateSchema = new mongoose.Schema(
  {
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspace',
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    code: { type: String, required: true, uppercase: true, trim: true, maxlength: 32 },
    description: { type: String, trim: true, default: '' },
    ctcBasis: {
      type: String,
      enum: ['monthly', 'annual'],
      default: 'monthly',
    },
    items: { type: [templateItemSchema], default: [] },
    isDefault: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

salaryTemplateSchema.index({ workspaceId: 1, code: 1 }, { unique: true });

module.exports = mongoose.model('SalaryTemplate', salaryTemplateSchema);
