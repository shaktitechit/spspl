const mongoose = require('mongoose');

const workspaceSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      maxlength: 32,
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    location: {
      type: String,
      trim: true,
      default: '',
    },
    timezone: {
      type: String,
      trim: true,
      default: 'Asia/Kolkata',
    },
    currency: {
      type: String,
      trim: true,
      uppercase: true,
      default: 'INR',
    },
    status: {
      type: String,
      enum: ['active', 'archived'],
      default: 'active',
      index: true,
    },
    settings: {
      workingDays: {
        type: [Number],
        default: [1, 2, 3, 4, 5, 6], // 0 = Sun, 1 = Mon ... 6 = Sat
      },
      defaultShiftStart: { type: String, default: '09:30' },
      defaultShiftEnd: { type: String, default: '18:30' },
      graceMinutes: { type: Number, default: 15, min: 0 },
      halfDayMinutes: { type: Number, default: 240, min: 0 },
      fullDayMinutes: { type: Number, default: 480, min: 0 },
      payrollCycleDay: { type: Number, default: 1, min: 1, max: 28 },
    },
    createdBy: {
      userId: { type: String, default: '' },
      name: { type: String, default: '' },
      email: { type: String, default: '' },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Workspace', workspaceSchema);
