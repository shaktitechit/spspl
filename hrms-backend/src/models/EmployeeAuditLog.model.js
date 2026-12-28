const mongoose = require('mongoose');

const employeeAuditLogSchema = new mongoose.Schema(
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
    action: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: ['profile', 'salary', 'attendance', 'leave', 'document', 'asset'],
      default: 'profile',
    },
    summary: { type: String, required: true, trim: true },
    actorUserId: { type: String, default: '' },
    actorName: { type: String, default: 'System' },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

module.exports = mongoose.model('EmployeeAuditLog', employeeAuditLogSchema);
