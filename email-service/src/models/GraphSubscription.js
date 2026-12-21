/**
 * @fileoverview GraphSubscription model for Microsoft Graph Change Notifications.
 * @module models/GraphSubscription
 */
const mongoose = require('mongoose');

const graphSubscriptionSchema = new mongoose.Schema(
  {
    subscriptionId: { type: String, required: true, unique: true, index: true },
    userGraphId: { type: String, required: true, index: true },
    resource: { type: String, required: true },
    changeType: { type: String, default: 'created,updated' },
    expirationDateTime: { type: Date, required: true, index: true },
    clientState: { type: String, required: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('GraphSubscription', graphSubscriptionSchema);
