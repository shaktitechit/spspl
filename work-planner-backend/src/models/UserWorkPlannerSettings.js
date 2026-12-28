/**
 * @fileoverview Schema for User Work Planner Settings (Manager assignment & CC emails per plan type, Custom Task Templates).
 * @module models/UserWorkPlannerSettings
 */
const mongoose = require('mongoose');

const customWorkTaskTemplateSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  description: { type: String, trim: true },
  planned_start_time: { type: String, trim: true },
  planned_end_time: { type: String, trim: true },
  work_type: {
    type: String,
    enum: ['default', 'optional'],
    default: 'default',
  },
});

const planTypeSettingSchema = new mongoose.Schema({
  plan_type: {
    type: String,
    enum: ['Visits', 'Tasks & Visits', 'Leave', 'Work From Home', 'Work From Office'],
    required: true,
  },
  assigned_manager: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    default: null,
  },
  cc_emails: [
    {
      type: String,
      trim: true,
      lowercase: true,
    },
  ],
});

const userPolicyOverridesSchema = new mongoose.Schema(
  {
    // 1. Work Planning & Submission Rules
    planSubmissionCutoffTime: { type: String, trim: true, default: null },
    maxAdvancePlanningDays: { type: Number, min: 1, max: 60, default: null },
    allowBackdatedPlans: { type: Boolean, default: null },
    maxAllowedBackdatedDays: { type: Number, min: 0, max: 30, default: null },
    morningPlanningReminderTime: { type: String, trim: true, default: null },
    defaultPlanType: { type: String, trim: true, default: null },

    // 2. Day End Reporting & Notifications
    dayEndCutoffTime: { type: String, trim: true, default: null },
    eveningDayEndReminderTime: { type: String, trim: true, default: null },
    blockNextDayPlanIfDayEndPending: { type: Boolean, default: null },
    directiveEscalationHours: { type: Number, default: null },

    // 3. Restrictions
    blockPlanningIfSeniorObjectionsUnresolved: { type: Boolean, default: null },

    // 4. Expense Claims & Allowance Limits
    dailyOutstationAllowanceLimit: { type: Number, default: null },
    fuelRateTwoWheelerPerKm: { type: Number, default: null },
    fuelRateFourWheelerPerKm: { type: Number, default: null },
    receiptRequiredThresholdAmount: { type: Number, default: null },
    expenseSubmissionWindowDays: { type: Number, default: null },
    twoLevelApprovalRequired: { type: Boolean, default: null },

    // 5. Field Visits & GPS Geofencing Policies
    mandatoryGpsCheckIn: { type: Boolean, default: null },
    geofenceToleranceMeters: { type: Number, default: null },
    mandatoryVisitPhoto: { type: Boolean, default: null },
    minVisitDurationMinutes: { type: Number, default: null },
    allowOfflineVisitLogging: { type: Boolean, default: null },

    // 6. Geolocation & Live Tracking Settings
    attendanceGeolocationRequired: { type: Boolean, default: null },
    visitCheckInGeolocationRequired: { type: Boolean, default: null },
    visitCheckOutGeolocationRequired: { type: Boolean, default: null },
    liveTrackingEnabled: { type: Boolean, default: null },
    liveTrackingIntervalSeconds: { type: Number, min: 15, max: 600, default: null },

    // 7. Selfie Settings
    attendanceSelfieRequired: { type: Boolean, default: null },
    visitCheckInSelfieRequired: { type: Boolean, default: null },
    visitCheckOutSelfieRequired: { type: Boolean, default: null },
  },
  { _id: false }
);

const userWorkPlannerSettingsSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    // Global fallback manager & CC emails
    assigned_manager: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    cc_emails: [
      {
        type: String,
        trim: true,
        lowercase: true,
      },
    ],
    // Per plan type configuration
    plan_type_settings: [planTypeSettingSchema],
    custom_work_templates: [customWorkTaskTemplateSchema],
    visit_question_template: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'VisitQuestionTemplate',
      default: null,
    },
    expense_template: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ExpenseTemplate',
      default: null,
    },
    // Per-user Policy & Rules Overrides (inherits from Portal Settings when null/disabled)
    use_custom_policies: { type: Boolean, default: false },
    policy_overrides: { type: userPolicyOverridesSchema, default: () => ({}) },
    created_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    updated_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

module.exports = userWorkPlannerSettingsSchema;
