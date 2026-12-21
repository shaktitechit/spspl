/**
 * @fileoverview TenantUser model caching Microsoft Graph tenant users & aliases.
 * @module models/TenantUser
 */
const mongoose = require('mongoose');

const tenantUserSchema = new mongoose.Schema(
  {
    graphId: { type: String, required: true, unique: true, index: true },
    displayName: { type: String, trim: true, default: '' },
    userPrincipalName: { type: String, lowercase: true, trim: true, index: true },
    primaryMail: { type: String, lowercase: true, trim: true, index: true },
    aliases: [{ type: String, lowercase: true, trim: true }],
    otherMails: [{ type: String, lowercase: true, trim: true }],
    accountEnabled: { type: Boolean, default: false },
    hasMailbox: { type: Boolean, default: false },
    isActive: { type: Boolean, default: false, index: true },
    syncedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

tenantUserSchema.index({ aliases: 1 });
tenantUserSchema.index({ isActive: 1, primaryMail: 1 });

module.exports = mongoose.model('TenantUser', tenantUserSchema);
