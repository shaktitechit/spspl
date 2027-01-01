const mongoose = require('mongoose');

const emailAutomationLogSchema = new mongoose.Schema(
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
      default: null,
    },
    date: {
      type: String,
      required: true,
      index: true,
    },
    ruleKey: {
      type: String,
      required: true,
      enum: [
        'lateArrivalAlert',
        'earlyOutAlert',
        'absentCutoffAlert',
        'breakExceededAlert',
        'overtimeLoggedAlert',
        'regularisationRequestAlert',
        'morningSummaryDigest',
        'eveningSummaryDigest',
        'dailySummaryDigest',
      ],
      index: true,
    },
    recipientEmail: {
      type: String,
      required: true,
      trim: true,
    },
    subject: {
      type: String,
      required: true,
      trim: true,
    },
    templateName: {
      type: String,
      default: 'company_letterhead',
      trim: true,
    },
    status: {
      type: String,
      enum: ['sent', 'failed', 'skipped'],
      default: 'sent',
      index: true,
    },
    error: {
      type: String,
      default: '',
    },
    triggeredAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

emailAutomationLogSchema.index({ workspaceId: 1, date: 1, ruleKey: 1, employeeId: 1 });

module.exports = mongoose.model('EmailAutomationLog', emailAutomationLogSchema);
