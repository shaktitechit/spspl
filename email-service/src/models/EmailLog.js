/**
 * @fileoverview EmailLog model tracking individual email lifecycle (queued -> sent -> received -> read / failed).
 * @module models/EmailLog
 */
const mongoose = require('mongoose');

const emailLogSchema = new mongoose.Schema(
  {
    emailId: { type: String, required: true, unique: true, index: true },
    batchId: { type: String, default: null, index: true },
    trackingId: { type: String, required: true, unique: true, index: true },
    internetMessageId: { type: String, index: true },
    from: { type: String, required: true, lowercase: true, trim: true, index: true },
    senderGraphId: { type: String, required: true },
    to: { type: String, required: true, lowercase: true, trim: true, index: true },
    cc: [{ type: String, lowercase: true, trim: true }],
    bcc: [{ type: String, lowercase: true, trim: true }],
    replyTo: [{ type: String, lowercase: true, trim: true }],
    subject: { type: String, default: '' },
    isInternalRecipient: { type: Boolean, default: false, index: true },
    status: {
      type: String,
      enum: ['queued', 'sending', 'sent', 'received', 'read', 'failed'],
      default: 'queued',
      index: true,
    },
    queuedAt: { type: Date, default: Date.now },
    sentAt: { type: Date },
    receivedAt: { type: Date },
    readAt: { type: Date },
    failedAt: { type: Date },
    error: {
      code: { type: String },
      statusCode: { type: String },
      message: { type: String },
      graphStatusCode: { type: Number },
      isBounce: { type: Boolean, default: false },
    },
  },
  { timestamps: true }
);

emailLogSchema.index({ status: 1, createdAt: -1 });
emailLogSchema.index({ batchId: 1, status: 1 });
emailLogSchema.index({ from: 1, status: 1 });

module.exports = mongoose.model('EmailLog', emailLogSchema);
