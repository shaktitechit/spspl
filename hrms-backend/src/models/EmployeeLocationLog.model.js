const mongoose = require('mongoose');

const employeeLocationLogSchema = new mongoose.Schema(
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
      type: String, // YYYY-MM-DD in workspace timezone
      required: true,
      index: true,
    },
    latitude: {
      type: Number,
      required: true,
    },
    longitude: {
      type: Number,
      required: true,
    },
    accuracy: {
      type: Number,
      default: null,
    },
    speed: {
      type: Number,
      default: null,
    },
    address: {
      type: String,
      trim: true,
      default: '',
    },
    source: {
      type: String,
      enum: ['web', 'mobile'],
      default: 'web',
    },
    recordedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  { timestamps: true }
);

employeeLocationLogSchema.index({ workspaceId: 1, employeeId: 1, date: 1, recordedAt: -1 });

module.exports = mongoose.model('EmployeeLocationLog', employeeLocationLogSchema);
