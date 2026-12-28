const mongoose = require('mongoose');

const approverLevelSchema = new mongoose.Schema(
  {
    level: { type: Number, required: true, min: 1 },
    role: { type: String, required: true, trim: true },
    approverUserId: { type: String, default: '' },
    approverName: { type: String, default: '' },
  },
  { _id: false }
);

const salaryRevisionPolicySchema = new mongoose.Schema(
  {
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspace',
      required: true,
      unique: true,
      index: true,
    },
    enabled: { type: Boolean, default: true },
    requireApproval: { type: Boolean, default: true },
    approvalLevels: {
      type: [approverLevelSchema],
      default: () => [{ level: 1, role: 'HR Manager' }],
    },
    effectiveDateRule: {
      type: String,
      enum: ['immediate', 'next_month', 'custom'],
      default: 'next_month',
    },
    autoApplyArrears: { type: Boolean, default: true },
    minMonthsBetweenRevisions: { type: Number, default: 6, min: 0 },
    notifyEmployeeOnApproval: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('SalaryRevisionPolicy', salaryRevisionPolicySchema);
