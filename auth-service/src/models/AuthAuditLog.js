/**
 * @fileoverview Persistent security & admin audit log (MongoDB with TTL retention).
 * @module models/AuthAuditLog
 */
const mongoose = require('mongoose');
const { AUDIT_LOG_RETENTION_DAYS } = require('../config/env');

const RETENTION_SECONDS = Math.max(86400, AUDIT_LOG_RETENTION_DAYS * 86400);

const authAuditLogSchema = new mongoose.Schema(
  {
    event: { type: String, required: true, index: true },
    outcome: {
      type: String,
      enum: ['success', 'failure', 'blocked'],
      required: true,
      index: true,
    },
    actor_id: { type: String, default: null, index: true },
    actor_email: { type: String, default: null },
    target_id: { type: String, default: null, index: true },
    target_type: { type: String, default: null },
    ip_address: { type: String, default: null },
    user_agent: { type: String, default: null },
    origin: { type: String, default: null },
    client_app: { type: String, default: null },
    request_id: { type: String, default: null, index: true },
    reason: { type: String, default: null },
    metadata: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

authAuditLogSchema.index({ createdAt: -1 });
authAuditLogSchema.index({ actor_id: 1, createdAt: -1 });
authAuditLogSchema.index({ event: 1, createdAt: -1 });
authAuditLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: RETENTION_SECONDS });

module.exports =
  mongoose.models.AuthAuditLog || mongoose.model('AuthAuditLog', authAuditLogSchema);
