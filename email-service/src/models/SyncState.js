/**
 * @fileoverview SyncState model for storing Microsoft Graph deltaLinks & sync metadata.
 * @module models/SyncState
 */
const mongoose = require('mongoose');

const syncStateSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, index: true },
    deltaLink: { type: String, default: '' },
    lastSyncedAt: { type: Date },
  },
  { timestamps: true }
);

module.exports = mongoose.model('SyncState', syncStateSchema);
