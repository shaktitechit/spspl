const mongoose = require('mongoose');

const shiftBreakIntervalSchema = new mongoose.Schema(
  {
    startTime: { type: String, required: true, trim: true },
    endTime: { type: String, required: true, trim: true },
  },
  { _id: false }
);

const shiftBreakSchema = new mongoose.Schema(
  {
    category: {
      type: String,
      enum: ['shift_break', 'lunch', 'tea', 'personal', 'other'],
      default: 'shift_break',
    },
    payType: {
      type: String,
      enum: ['unpaid', 'paid'],
      default: 'unpaid',
    },
    type: {
      type: String,
      enum: ['intervals', 'duration'],
      default: 'intervals',
    },
    durationMinutes: { type: Number, default: 0, min: 0 },
    intervals: { type: [shiftBreakIntervalSchema], default: [] },
  },
  { _id: false }
);

const rotationSlotSchema = new mongoose.Schema(
  {
    label: { type: String, trim: true, default: '' },
    startTime: { type: String, required: true, default: '09:30' },
    endTime: { type: String, required: true, default: '18:30' },
  },
  { _id: false }
);

const shiftSchema = new mongoose.Schema(
  {
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspace',
      required: true,
      index: true,
    },
    shiftType: {
      type: String,
      enum: ['fixed', 'rotational', 'open'],
      default: 'fixed',
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    code: {
      type: String,
      uppercase: true,
      trim: true,
      maxlength: 24,
      default: 'S',
    },
    startTime: {
      type: String,
      required: true,
      default: '09:30',
    },
    endTime: {
      type: String,
      required: true,
      default: '18:30',
    },
    bufferMinutes: {
      type: Number,
      default: 0,
      min: 0,
    },
    bufferBeforeMinutes: {
      type: Number,
      default: 0,
      min: 0,
    },
    bufferAfterMinutes: {
      type: Number,
      default: 0,
      min: 0,
    },
    targetWorkMinutes: {
      type: Number,
      default: 480,
      min: 0,
    },
    rotationConfig: {
      cycleDays: { type: Number, default: 7, min: 1 },
      slots: { type: [rotationSlotSchema], default: [] },
    },
    breaks: {
      type: [shiftBreakSchema],
      default: [],
    },
    graceMinutes: {
      type: Number,
      default: 15,
      min: 0,
    },
    halfDayMinutes: {
      type: Number,
      default: 240,
      min: 0,
    },
    fullDayMinutes: {
      type: Number,
      default: 480,
      min: 0,
    },
    weeklyOffDays: {
      type: [Number],
      default: [0], // Sunday
    },
    ruleOverrides: {
      lateGraceMinutes: { type: Number, default: null, min: 0 },
      earlyOutGraceMinutes: { type: Number, default: null, min: 0 },
      halfDayThresholdMinutes: { type: Number, default: null, min: 0 },
      cutoffTime: { type: String, trim: true, default: null },
      maxBreakMinutes: { type: Number, default: null, min: 0 },
      overtimeThresholdMinutes: { type: Number, default: null, min: 0 },
    },
    isDefault: {
      type: Boolean,
      default: false,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

shiftSchema.index({ workspaceId: 1, name: 1 }, { unique: true });

module.exports = mongoose.model('Shift', shiftSchema);
