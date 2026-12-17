const mongoose = require('mongoose');

const rosterSchema = new mongoose.Schema(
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
      type: String, // YYYY-MM-DD
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
      index: true,
    },
    shiftId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Shift',
      default: null,
    },
    dayType: {
      type: String,
      enum: ['working', 'week_off', 'holiday'],
      default: 'working',
    },
    notes: {
      type: String,
      trim: true,
      default: '',
    },
    assignedBy: {
      userId: { type: String, default: '' },
      name: { type: String, default: '' },
    },
  },
  { timestamps: true }
);

rosterSchema.index({ workspaceId: 1, employeeId: 1, date: 1 }, { unique: true });
rosterSchema.index({ workspaceId: 1, date: 1 });

module.exports = mongoose.model('Roster', rosterSchema);
