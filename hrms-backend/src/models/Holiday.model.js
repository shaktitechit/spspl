const mongoose = require('mongoose');

const holidaySchema = new mongoose.Schema(
  {
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspace',
      required: true,
      index: true,
    },
    date: {
      type: String, // YYYY-MM-DD
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    type: {
      type: String,
      enum: ['public', 'optional'],
      default: 'public',
    },
  },
  { timestamps: true }
);

holidaySchema.index({ workspaceId: 1, date: 1 }, { unique: true });

module.exports = mongoose.model('Holiday', holidaySchema);
