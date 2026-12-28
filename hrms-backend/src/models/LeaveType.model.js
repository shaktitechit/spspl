const mongoose = require('mongoose');

const leaveTypeSchema = new mongoose.Schema(
  {
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspace',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    code: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      maxlength: 20,
    },
    annualQuota: {
      type: Number,
      default: 12,
      min: 0,
    },
    isPaid: {
      type: Boolean,
      default: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    accrualType: {
      type: String,
      enum: ['annual', 'monthly'],
      default: 'annual',
    },
    carryForwardLimit: {
      type: Number,
      default: 0,
      min: 0,
    },
    encashable: {
      type: Boolean,
      default: false,
    },
    requiresApproval: {
      type: Boolean,
      default: true,
    },
    minNoticeDays: {
      type: Number,
      default: 0,
      min: 0,
    },
    maxConsecutiveDays: {
      type: Number,
      default: 0,
      min: 0,
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
  },
  { timestamps: true }
);

leaveTypeSchema.index({ workspaceId: 1, code: 1 }, { unique: true });

module.exports = mongoose.model('LeaveType', leaveTypeSchema);
