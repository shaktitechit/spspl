/**
 * @fileoverview EmailBatch model tracking bulk email campaigns.
 * @module models/EmailBatch
 */
const mongoose = require('mongoose');

const emailBatchSchema = new mongoose.Schema(
  {
    batchId: { type: String, required: true, unique: true, index: true },
    from: { type: String, required: true, lowercase: true, trim: true, index: true },
    senderGraphId: { type: String, required: true },
    totalCount: { type: Number, required: true, min: 0 },
    queuedCount: { type: Number, default: 0 },
    sentCount: { type: Number, default: 0 },
    receivedCount: { type: Number, default: 0 },
    readCount: { type: Number, default: 0 },
    failedCount: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ['queued', 'processing', 'completed', 'partial_failure', 'failed'],
      default: 'queued',
      index: true,
    },
    createdBy: { type: String, default: '' },
    completedAt: { type: Date },
  },
  { timestamps: true }
);

module.exports = mongoose.model('EmailBatch', emailBatchSchema);
