const mongoose = require('mongoose');

const workspaceSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      maxlength: 32,
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    location: {
      type: String,
      trim: true,
      default: '',
    },
    timezone: {
      type: String,
      trim: true,
      default: 'Asia/Kolkata',
    },
    currency: {
      type: String,
      trim: true,
      uppercase: true,
      default: 'INR',
    },
    status: {
      type: String,
      enum: ['active', 'archived'],
      default: 'active',
      index: true,
    },
    settings: {
      workingDays: {
        type: [Number],
        default: [1, 2, 3, 4, 5, 6], // 0 = Sun, 1 = Mon ... 6 = Sat
      },
      defaultShiftStart: { type: String, default: '09:30' },
      defaultShiftEnd: { type: String, default: '18:30' },
      graceMinutes: { type: Number, default: 15, min: 0 },
      halfDayMinutes: { type: Number, default: 240, min: 0 },
      fullDayMinutes: { type: Number, default: 480, min: 0 },
      payrollCycleDay: { type: Number, default: 1, min: 1, max: 28 },
    },
    organizationProfile: {
      legalName: { type: String, trim: true, default: '' },
      tradeName: { type: String, trim: true, default: '' },
      industry: { type: String, trim: true, default: '' },
      companySize: { type: String, trim: true, default: '' },
      website: { type: String, trim: true, default: '' },
      logoUrl: { type: String, trim: true, default: '' },
      taxIds: {
        pan: { type: String, trim: true, uppercase: true, default: '' },
        tan: { type: String, trim: true, uppercase: true, default: '' },
        gstin: { type: String, trim: true, uppercase: true, default: '' },
        cin: { type: String, trim: true, uppercase: true, default: '' },
        pfNumber: { type: String, trim: true, default: '' },
        esiNumber: { type: String, trim: true, default: '' },
      },
      registeredAddress: {
        line1: { type: String, trim: true, default: '' },
        line2: { type: String, trim: true, default: '' },
        city: { type: String, trim: true, default: '' },
        state: { type: String, trim: true, default: '' },
        postalCode: { type: String, trim: true, default: '' },
        country: { type: String, trim: true, default: 'India' },
      },
      primaryContact: {
        name: { type: String, trim: true, default: '' },
        email: { type: String, trim: true, default: '' },
        phone: { type: String, trim: true, default: '' },
        designation: { type: String, trim: true, default: '' },
      },
      signatory: {
        name: { type: String, trim: true, default: '' },
        designation: { type: String, trim: true, default: '' },
        signatureUrl: { type: String, trim: true, default: '' },
      },
    },
    createdBy: {
      userId: { type: String, default: '' },
      name: { type: String, default: '' },
      email: { type: String, default: '' },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Workspace', workspaceSchema);
