const mongoose = require('mongoose');

const salaryRevisionRequestSchema = new mongoose.Schema(
  {
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspace',
      required: true,
      index: true,
    },
    employeeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      required: true,
      index: true,
    },
    currentCtc: { type: Number, required: true, min: 0 },
    proposedCtc: { type: Number, required: true, min: 0 },
    effectiveFrom: { type: String, required: true },
    reason: { type: String, trim: true, default: '' },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending',
    },
    approvedByUserId: { type: String, default: '' },
    approvedByName: { type: String, default: '' },
    reviewedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('SalaryRevisionRequest', salaryRevisionRequestSchema);
