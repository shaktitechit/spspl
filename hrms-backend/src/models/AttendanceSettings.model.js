const mongoose = require('mongoose');

const attendanceTemplateSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, uppercase: true, trim: true },
    mode: {
      type: String,
      enum: ['manual', 'web', 'geofence', 'biometric'],
      default: 'web',
    },
    allowHolidayPunch: { type: Boolean, default: false },
    allowWeekOffPunch: { type: Boolean, default: false },
    requireSelfie: { type: Boolean, default: false },
    isDefault: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
  },
  { _id: true }
);

const holidayWeekOffRuleSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    onHolidayWork: {
      type: String,
      enum: ['overtime', 'comp_off', 'paid_extra', 'no_pay'],
      default: 'overtime',
    },
    onWeekOffWork: {
      type: String,
      enum: ['overtime', 'comp_off', 'paid_extra', 'no_pay'],
      default: 'comp_off',
    },
    multiplier: { type: Number, default: 1.5, min: 0 },
    isDefault: { type: Boolean, default: false },
  },
  { _id: true }
);

const weeklyOffTemplateSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    offDays: { type: [Number], default: [0] },
    alternateSaturdayRule: {
      type: String,
      enum: ['none', '2nd_4th', 'odd', 'even'],
      default: 'none',
    },
    isDefault: { type: Boolean, default: false },
  },
  { _id: true }
);

const attendanceSettingsSchema = new mongoose.Schema(
  {
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspace',
      required: true,
      unique: true,
      index: true,
    },
    attendanceTemplates: {
      type: [attendanceTemplateSchema],
      default: () => [
        {
          name: 'Standard Web & Manual',
          code: 'STD-WEB',
          mode: 'web',
          allowHolidayPunch: false,
          allowWeekOffPunch: false,
          requireSelfie: false,
          isDefault: true,
          isActive: true,
        },
      ],
    },
    holidayWeekOffRules: {
      type: [holidayWeekOffRuleSchema],
      default: () => [
        {
          name: 'Default Holiday & Week-Off Rule',
          onHolidayWork: 'overtime',
          onWeekOffWork: 'comp_off',
          multiplier: 1.5,
          isDefault: true,
        },
      ],
    },
    automationRules: {
      trackLateEntry: { type: Boolean, default: true },
      lateGraceMinutes: { type: Number, default: 15, min: 0 },
      trackEarlyOut: { type: Boolean, default: true },
      earlyOutGraceMinutes: { type: Number, default: 15, min: 0 },
      trackBreaks: { type: Boolean, default: false },
      maxBreakMinutes: { type: Number, default: 60, min: 0 },
      trackOvertime: { type: Boolean, default: true },
      overtimeThresholdMinutes: { type: Number, default: 30, min: 0 },
      trackEarlyOvertime: { type: Boolean, default: false },
      autoMarkAbsentAfterCutoff: { type: Boolean, default: false },
    },
    weeklyOffTemplates: {
      type: [weeklyOffTemplateSchema],
      default: () => [
        {
          name: 'Sunday Off',
          offDays: [0],
          alternateSaturdayRule: 'none',
          isDefault: true,
        },
      ],
    },
    geofence: {
      enabled: { type: Boolean, default: false },
      locationName: { type: String, trim: true, default: '' },
      latitude: { type: Number, default: 0 },
      longitude: { type: Number, default: 0 },
      radiusMeters: { type: Number, default: 200, min: 10 },
    },
    fineRules: {
      perMinuteRate: { type: Number, default: 0, min: 0 },
      fixedLateFine: { type: Number, default: 0, min: 0 },
    },
    overtimeRules: {
      perMinuteRate: { type: Number, default: 0, min: 0 },
      multiplier: { type: Number, default: 1.5, min: 0 },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('AttendanceSettings', attendanceSettingsSchema);
