/**
 * @fileoverview Mongoose model for Mobile App Releases managed by admins for all users.
 * @module models/MobileAppRelease
 */

const mongoose = require('mongoose');
const softDeletePlugin = require('../plugins/softDelete.plugin');

const fileAttachmentSchema = new mongoose.Schema(
  {
    attachment_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Attachment' },
    filename: { type: String, default: '' },
    original_name: { type: String, default: '' },
    mime_type: { type: String, default: '' },
    size: { type: Number, default: 0 },
    storage_path: { type: String, default: '' },
    url: { type: String, default: '' },
  },
  { _id: false }
);

const mobileAppReleaseSchema = new mongoose.Schema(
  {
    app_name: {
      type: String,
      required: true,
      trim: true,
      default: 'Medica Employees',
    },
    package_name: {
      type: String,
      trim: true,
      default: 'in.medicaent.workplannerapp',
    },
    platform: {
      type: String,
      enum: ['android', 'ios'],
      required: true,
      index: true,
    },
    channel: {
      type: String,
      enum: ['production', 'beta', 'internal'],
      default: 'production',
      index: true,
    },
    version_name: {
      type: String,
      required: true,
      trim: true,
    },
    build_number: {
      type: Number,
      required: true,
      min: 1,
    },
    min_supported_version: {
      type: String,
      trim: true,
      default: '',
    },
    is_mandatory: {
      type: Boolean,
      default: false,
    },
    release_type: {
      type: String,
      enum: ['file', 'store_url', 'direct_url'],
      default: 'file',
    },
    download_url: {
      type: String,
      trim: true,
      default: '',
    },
    file_attachment: {
      type: fileAttachmentSchema,
      default: null,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    slug: {
      type: String,
      trim: true,
      lowercase: true,
      unique: true,
      sparse: true,
      index: true,
    },
    release_notes: {
      type: String,
      default: '',
    },
    is_active: {
      type: Boolean,
      default: true,
      index: true,
    },
    published_at: {
      type: Date,
      default: Date.now,
      index: true,
    },
    company_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CompanyInfo',
      index: true,
      default: null,
    },
    created_by: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    creator_snapshot: {
      name: { type: String, default: '' },
      email: { type: String, default: '' },
    },
    updated_by: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    updater_snapshot: {
      name: { type: String, default: '' },
      email: { type: String, default: '' },
    },
  },
  {
    timestamps: true,
  }
);

mobileAppReleaseSchema.index({ platform: 1, channel: 1, is_active: 1, published_at: -1 });
mobileAppReleaseSchema.plugin(softDeletePlugin);

module.exports =
  mongoose.models.MobileAppRelease || mongoose.model('MobileAppRelease', mobileAppReleaseSchema);
