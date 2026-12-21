/**
 * @fileoverview TenantGroup model caching Microsoft Graph mail-enabled groups.
 * @module models/TenantGroup
 */
const mongoose = require('mongoose');

const tenantGroupSchema = new mongoose.Schema(
  {
    graphId: { type: String, required: true, unique: true, index: true },
    displayName: { type: String, trim: true, default: '' },
    mail: { type: String, lowercase: true, trim: true, index: true },
    aliases: [{ type: String, lowercase: true, trim: true }],
    groupTypes: [{ type: String }],
    mailEnabled: { type: Boolean, default: true },
    securityEnabled: { type: Boolean, default: false },
    memberEmails: [{ type: String, lowercase: true, trim: true }],
    syncedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

tenantGroupSchema.index({ aliases: 1 });

module.exports = mongoose.model('TenantGroup', tenantGroupSchema);
