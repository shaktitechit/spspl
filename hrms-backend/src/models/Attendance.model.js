const mongoose = require('mongoose');

const attendanceSchema = new mongoose.Schema(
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
      type: String, // Normalized YYYY-MM-DD
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
      index: true,
    },
    status: {
      type: String,
      enum: ['present', 'absent', 'half_day', 'late', 'on_leave', 'holiday', 'weekend'],
      required: true,
      default: 'present',
    },
    checkIn: {
      type: String, // First HH:mm
      default: null,
    },
    checkOut: {
      type: String, // Last HH:mm
      default: null,
    },
    punches: [
      {
        checkIn: { type: String, required: true },
        checkOut: { type: String, default: null },
        note: { type: String, trim: true, default: '' },
      },
    ],
    breaks: [
      {
        startTime: { type: String, required: true },
        endTime: { type: String, default: null },
        type: {
          type: String,
          enum: ['lunch', 'tea', 'personal', 'other'],
          default: 'lunch',
        },
        note: { type: String, trim: true, default: '' },
      },
    ],
    breakMinutes: {
      type: Number,
      default: 0,
      min: 0,
    },
    workMinutes: {
      type: Number,
      default: 0,
      min: 0,
    },
    overtimeMinutes: {
      type: Number,
      default: 0,
      min: 0,
    },
    overtimeAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    fineMinutes: {
      type: Number,
      default: 0,
      min: 0,
    },
    fineAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    fineReason: {
      type: String,
      trim: true,
      default: '',
    },
    onDuty: {
      type: Boolean,
      default: false,
    },
    dailyWorkEntry: {
      type: String,
      trim: true,
      default: '',
    },
    approvalStatus: {
      type: String,
      enum: ['approved', 'pending', 'rejected'],
      default: 'approved',
      index: true,
    },
    source: {
      type: String,
      enum: ['manual', 'web', 'biometric', 'import'],
      default: 'manual',
    },
    remarks: {
      type: String,
      trim: true,
      default: '',
    },
    markedBy: {
      userId: { type: String, default: '' },
      name: { type: String, default: '' },
    },
    logs: [
      {
        action: { type: String, trim: true },
        byUserId: { type: String, default: '' },
        byName: { type: String, default: '' },
        at: { type: Date, default: Date.now },
        note: { type: String, trim: true, default: '' },
      },
    ],
  },
  { timestamps: true }
);

attendanceSchema.index({ workspaceId: 1, employeeId: 1, date: 1 }, { unique: true });
attendanceSchema.index({ workspaceId: 1, date: 1, status: 1 });

module.exports = mongoose.model('Attendance', attendanceSchema);
