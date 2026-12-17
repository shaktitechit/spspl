const mongoose = require('mongoose');

const shiftSchema = new mongoose.Schema(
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
      maxlength: 100,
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
