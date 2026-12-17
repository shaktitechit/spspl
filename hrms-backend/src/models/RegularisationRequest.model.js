const mongoose = require('mongoose');

const regularisationRequestSchema = new mongoose.Schema(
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
    date: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
      index: true,
    },
    requestedCheckIn: { type: String, default: null },
    requestedCheckOut: { type: String, default: null },
    requestedStatus: {
      type: String,
      enum: ['present', 'half_day', 'late', 'on_leave'],
      default: 'present',
    },
    reason: { type: String, trim: true, default: '' },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending',
      index: true,
    },
    reviewedBy: {
      userId: { type: String, default: null },
      name: { type: String, default: null },
      reviewedAt: { type: Date, default: null },
      comment: { type: String, default: '' },
    },
  },
  { timestamps: true }
);

regularisationRequestSchema.index({ workspaceId: 1, status: 1, date: -1 });

module.exports = mongoose.model('RegularisationRequest', regularisationRequestSchema);
