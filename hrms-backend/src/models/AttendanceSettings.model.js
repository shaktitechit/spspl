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
    enforceGeofence: { type: Boolean, default: false },
    geofenceIds: { type: [String], default: [] },
    requireSelfieOnCheckIn: { type: Boolean, default: false },
    requireSelfieOnCheckOut: { type: Boolean, default: false },
    allowHolidayPunch: { type: Boolean, default: false },
    allowWeekOffPunch: { type: Boolean, default: false },
    allowWebPunch: { type: Boolean, default: true },
    allowMobilePunch: { type: Boolean, default: true },
    defaultShiftId: { type: mongoose.Schema.Types.ObjectId, ref: 'Shift', default: null },
    weeklyOffTemplateId: { type: String, default: '' },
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
      cutoffTime: { type: String, default: '23:59', trim: true },
      autoHalfDayOnShortHours: { type: Boolean, default: false },
      halfDayThresholdMinutes: { type: Number, default: 240, min: 0 },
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
    geofences: {
      type: [
        new mongoose.Schema(
          {
            name: { type: String, required: true, trim: true, maxlength: 100 },
            address: { type: String, trim: true, default: '' },
            latitude: { type: Number, required: true },
            longitude: { type: Number, required: true },
            radiusMeters: { type: Number, default: 200, min: 10 },
            isActive: { type: Boolean, default: true },
          },
          { _id: true }
        ),
      ],
      default: [],
    },
    fineRules: {
      perMinuteRate: { type: Number, default: 0, min: 0 },
      fixedLateFine: { type: Number, default: 0, min: 0 },
    },
    overtimeRules: {
      perMinuteRate: { type: Number, default: 0, min: 0 },
      multiplier: { type: Number, default: 1.5, min: 0 },
    },
    emailAutomationRules: {
      enabled: { type: Boolean, default: false },
      templateName: {
        type: String,
        enum: ['company_letterhead', 'default'],
        default: 'company_letterhead',
      },
      senderName: { type: String, trim: true, default: '' },
      hrSenderName: { type: String, trim: true, default: '' },
      hrSenderEmail: { type: String, trim: true, default: '' },
      replyHandlerName: { type: String, trim: true, default: '' },
      replyToEmail: { type: String, trim: true, default: '' },
      ccEmails: { type: [String], default: [] },
      lateArrivalAlert: {
        enabled: { type: Boolean, default: false },
        minLateMinutes: { type: Number, default: 0, min: 0 },
        recipients: { type: [String], default: ['employee'] },
        customEmails: { type: [String], default: [] },
        subjectTemplate: {
          type: String,
          default: 'Late Arrival Alert: {{employeeName}} ({{date}})',
        },
        bodyTemplate: {
          type: String,
          default:
            'Hi {{employeeName}},\n\nYou punched in at {{punchTime}} on {{date}}, which is {{lateMinutes}} minutes past your shift start ({{shiftName}}).\n\nWorkspace: {{workspaceName}}',
        },
      },
      earlyOutAlert: {
        enabled: { type: Boolean, default: false },
        recipients: { type: [String], default: ['employee'] },
        customEmails: { type: [String], default: [] },
        subjectTemplate: {
          type: String,
          default: 'Early Check-Out Alert: {{employeeName}} ({{date}})',
        },
        bodyTemplate: {
          type: String,
          default:
            'Hi {{employeeName}},\n\nYou checked out early at {{punchTime}} on {{date}} ({{earlyOutMinutes}} minutes before shift end).\n\nWorkspace: {{workspaceName}}',
        },
      },
      absentCutoffAlert: {
        enabled: { type: Boolean, default: false },
        recipients: { type: [String], default: ['employee'] },
        customEmails: { type: [String], default: [] },
        subjectTemplate: {
          type: String,
          default: 'Marked Absent After Cutoff: {{employeeName}} ({{date}})',
        },
        bodyTemplate: {
          type: String,
          default:
            'Hi {{employeeName}},\n\nNo attendance punch was recorded before the cutoff time on {{date}}, so your status has been marked Absent.\n\nWorkspace: {{workspaceName}}',
        },
      },
      breakExceededAlert: {
        enabled: { type: Boolean, default: false },
        recipients: { type: [String], default: ['employee'] },
        customEmails: { type: [String], default: [] },
        subjectTemplate: {
          type: String,
          default: 'Break Limit Exceeded: {{employeeName}} ({{date}})',
        },
        bodyTemplate: {
          type: String,
          default:
            'Hi {{employeeName}},\n\nYour total break duration on {{date}} reached {{breakMinutes}} minutes, exceeding the workspace limit.\n\nWorkspace: {{workspaceName}}',
        },
      },
      overtimeLoggedAlert: {
        enabled: { type: Boolean, default: false },
        recipients: { type: [String], default: ['employee'] },
        customEmails: { type: [String], default: [] },
        subjectTemplate: {
          type: String,
          default: 'Overtime Logged: {{employeeName}} ({{overtimeMinutes}} min)',
        },
        bodyTemplate: {
          type: String,
          default:
            'Hi {{employeeName}},\n\nYou ({{employeeCode}}) logged {{overtimeMinutes}} minutes of overtime on {{date}}.\n\nWorkspace: {{workspaceName}}',
        },
      },
      regularisationRequestAlert: {
        enabled: { type: Boolean, default: false },
        recipients: { type: [String], default: ['employee'] },
        customEmails: { type: [String], default: [] },
        subjectTemplate: {
          type: String,
          default: 'Attendance Regularisation Update: {{employeeName}} ({{date}})',
        },
        bodyTemplate: {
          type: String,
          default:
            'Hi {{employeeName}},\n\nYour attendance regularisation on {{date}} has been {{status}}.\n\nWorkspace: {{workspaceName}}',
        },
      },
      morningSummaryDigest: {
        enabled: { type: Boolean, default: false },
        sendTime: { type: String, trim: true, default: '10:30' },
        recipients: { type: [String], default: ['hr_admin'] },
        customEmails: { type: [String], default: [] },
        subjectTemplate: {
          type: String,
          default: 'Morning Attendance Digest — {{workspaceName}} ({{date}})',
        },
        bodyTemplate: {
          type: String,
          default:
            'Morning Attendance Digest for {{workspaceName}} on {{date}}:\n\nPresent: {{presentCount}}\nLate: {{lateCount}}\nAbsent: {{absentCount}}\nOvertime Employees: {{overtimeCount}}',
        },
      },
      eveningSummaryDigest: {
        enabled: { type: Boolean, default: false },
        sendTime: { type: String, trim: true, default: '19:30' },
        recipients: { type: [String], default: ['hr_admin'] },
        customEmails: { type: [String], default: [] },
        subjectTemplate: {
          type: String,
          default: 'Evening Attendance Digest — {{workspaceName}} ({{date}})',
        },
        bodyTemplate: {
          type: String,
          default:
            'Evening Attendance Digest for {{workspaceName}} on {{date}}:\n\nPresent: {{presentCount}}\nLate: {{lateCount}}\nAbsent: {{absentCount}}\nOvertime Employees: {{overtimeCount}}',
        },
      },
      dailySummaryDigest: {
        enabled: { type: Boolean, default: false },
        sendTime: { type: String, trim: true, default: '19:00' },
        recipients: { type: [String], default: ['hr_admin'] },
        customEmails: { type: [String], default: [] },
        includeAbsentList: { type: Boolean, default: true },
        includeLateList: { type: Boolean, default: true },
        includeOvertimeList: { type: Boolean, default: true },
        subjectTemplate: {
          type: String,
          default: 'Daily Attendance Summary — {{workspaceName}} ({{date}})',
        },
        bodyTemplate: {
          type: String,
          default:
            'Daily Attendance Digest for {{workspaceName}} on {{date}}:\n\nPresent: {{presentCount}}\nLate: {{lateCount}}\nAbsent: {{absentCount}}\nOvertime Employees: {{overtimeCount}}',
        },
      },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('AttendanceSettings', attendanceSettingsSchema);
