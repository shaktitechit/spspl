export const THEME_COLORS = [
  { name: "violet", label: "Violet", bg: "bg-purple-600", border: "border-purple-500", text: "text-purple-400" },
  { name: "indigo", label: "Indigo", bg: "bg-indigo-600", border: "border-indigo-500", text: "text-indigo-400" },
  { name: "blue", label: "Blue", bg: "bg-blue-600", border: "border-blue-500", text: "text-blue-400" },
  { name: "emerald", label: "Emerald", bg: "bg-emerald-600", border: "border-emerald-500", text: "text-emerald-400" },
  { name: "rose", label: "Rose", bg: "bg-rose-600", border: "border-rose-500", text: "text-rose-400" },
  { name: "amber", label: "Amber", bg: "bg-amber-600", border: "border-amber-500", text: "text-amber-400" },
] as const;

export type ThemeColor = (typeof THEME_COLORS)[number]["name"];

export type UserPortalAccess = {
  portal_code: string;
  access_roles: string[];
};

export type AuthUser = {
  _id: string;
  name: string;
  email: string;
  department: string;
  roles?: string[];
  role_codes?: string[];
  role_names?: string[];
  portals?: UserPortalAccess[];
};

export type UserSession = {
  token: string;
  refreshToken?: string;
  /** Unix ms when the refresh token expires. Cookie lifetime follows this. */
  refreshExpiresAt?: number;
  refreshExpiresIn?: number;
  user: AuthUser;
};

export type WorkspaceSettings = {
  workingDays: number[];
  defaultShiftStart: string;
  defaultShiftEnd: string;
  graceMinutes: number;
  halfDayMinutes: number;
  fullDayMinutes: number;
  payrollCycleDay: number;
};

export type OrganizationProfile = {
  legalName?: string;
  tradeName?: string;
  industry?: string;
  companySize?: string;
  website?: string;
  logoUrl?: string;
  taxIds?: {
    pan?: string;
    tan?: string;
    gstin?: string;
    cin?: string;
    pfNumber?: string;
    esiNumber?: string;
  };
  registeredAddress?: {
    line1?: string;
    line2?: string;
    city?: string;
    state?: string;
    postalCode?: string;
    country?: string;
  };
  primaryContact?: {
    name?: string;
    email?: string;
    phone?: string;
    designation?: string;
  };
  signatory?: {
    name?: string;
    designation?: string;
    signatureUrl?: string;
  };
};

export type Workspace = {
  _id: string;
  name: string;
  code: string;
  description?: string;
  location?: string;
  timezone: string;
  currency: string;
  status: "active" | "archived";
  settings: WorkspaceSettings;
  organizationProfile?: OrganizationProfile;
  stats?: {
    activeEmployees: number;
    presentToday: number;
  };
  createdAt?: string;
  updatedAt?: string;
};

export type WorkspaceMember = {
  _id: string;
  workspaceId: string;
  userId: string;
  name: string;
  email: string;
  role: "owner" | "admin" | "hr_manager" | "viewer";
  isActive: boolean;
};

export type WorkspaceSummary = {
  date: string;
  totalEmployees: number;
  activeEmployees: number;
  departmentCount: number;
  pendingLeaves: number;
  attendanceToday: {
    marked: number;
    presentCount: number;
    present: number;
    late: number;
    half_day: number;
    absent: number;
    on_leave: number;
  };
};

export type AuthDirectoryUser = {
  _id: string;
  name: string;
  email: string;
  phone?: string;
  department: string;
  is_active?: boolean;
};

export type AuthDepartment = {
  _id: string;
  name: string;
  code: string;
  description?: string;
  is_active?: boolean;
  employeeCount?: number;
};

export type Department = {
  _id: string;
  workspaceId?: string;
  name: string;
  code: string;
  description?: string;
  isActive?: boolean;
  is_active?: boolean;
  employeeCount?: number;
};

export type ShiftType = "fixed" | "rotational" | "open";

export type ShiftBreakInterval = {
  startTime: string;
  endTime: string;
};

export type ShiftBreak = {
  category: "shift_break" | "lunch" | "tea" | "personal" | "other";
  payType: "unpaid" | "paid";
  type: "intervals" | "duration";
  durationMinutes?: number;
  intervals: ShiftBreakInterval[];
};

export type ShiftRotationSlot = {
  label: string;
  startTime: string;
  endTime: string;
};

export type ShiftRuleOverrides = {
  lateGraceMinutes?: number | null;
  earlyOutGraceMinutes?: number | null;
  halfDayThresholdMinutes?: number | null;
  cutoffTime?: string | null;
  maxBreakMinutes?: number | null;
  overtimeThresholdMinutes?: number | null;
};

export type Shift = {
  _id: string;
  workspaceId: string;
  shiftType?: ShiftType;
  name: string;
  code?: string;
  startTime: string;
  endTime: string;
  bufferMinutes?: number;
  bufferBeforeMinutes?: number;
  bufferAfterMinutes?: number;
  targetWorkMinutes?: number;
  rotationConfig?: {
    cycleDays: number;
    slots: ShiftRotationSlot[];
  };
  breaks?: ShiftBreak[];
  graceMinutes: number;
  halfDayMinutes: number;
  fullDayMinutes: number;
  weeklyOffDays: number[];
  ruleOverrides?: ShiftRuleOverrides;
  isDefault: boolean;
  isActive: boolean;
};

export type Employee = {
  _id: string;
  workspaceId: string;
  employeeCode: string;
  userId?: string | null;
  firstName: string;
  lastName?: string;
  email?: string;
  phone?: string;
  department?: string;
  departmentId?: Department | string | null;
  designation?: string;
  shiftId?: Shift | string | null;
  reportingManagerId?: Employee | string | null;
  joiningDate?: string;
  employmentType: "full_time" | "part_time" | "contract" | "intern";
  status: "active" | "deactivated";
  statusActionDate?: string;
  statusChangeReason?: string;
  businessUnit?: string;
  officialPhone?: string;
  hasOfficialPhone?: boolean;
  hasLaptop?: boolean;
  isKitEngineer?: boolean;
  salaryStructure: {
    basic: number;
    hra: number;
    allowances: number;
    deductions: number;
  };
  salaryTemplateId?: string | null;
  attendanceTemplateId?: string | null;
  liveTrackingEnabled?: boolean;
  personal?: {
    dob?: string;
    gender?: string;
    maritalStatus?: string;
    bloodGroup?: string;
    personalEmail?: string;
    fatherName?: string;
    motherName?: string;
    spouseName?: string;
    physicallyChallenged?: boolean;
    currentAddress?: string;
    permanentAddress?: string;
    presentAddress?: {
      line1?: string;
      line2?: string;
      city?: string;
      state?: string;
      postalCode?: string;
    };
    permanentAddressDetails?: {
      line1?: string;
      line2?: string;
      city?: string;
      state?: string;
      postalCode?: string;
    };
  };
  emergencyContact?: {
    name?: string;
    relationship?: string;
    phone?: string;
  };
  bankDetails?: {
    accountHolderName?: string;
    bankName?: string;
    accountNumber?: string;
    ifscCode?: string;
    branch?: string;
    vpa?: string;
  };
  statutoryIds?: {
    pan?: string;
    aadhaar?: string;
    aadhaarEnrollmentNumber?: string;
    uan?: string;
    esic?: string;
    pfNumber?: string;
  };
  notes?: string;
};

export type EmployeeDocument = {
  _id: string;
  workspaceId: string;
  employeeId: string;
  title: string;
  category: "id_proof" | "offer_letter" | "contract" | "tax" | "education" | "other";
  fileUrl?: string;
  fileName?: string;
  fileSize?: number;
  mimeType?: string;
  verified: boolean;
  expiryDate?: string;
  uploadedByName?: string;
  notes?: string;
  createdAt?: string;
};

export type EmployeeAsset = {
  _id: string;
  workspaceId: string;
  employeeId: string;
  assetName: string;
  assetCode: string;
  category: "laptop" | "mobile" | "access_card" | "vehicle" | "kit" | "other";
  serialNumber?: string;
  assignedDate?: string;
  returnDate?: string;
  condition: "good" | "fair" | "damaged";
  status: "assigned" | "returned" | "lost";
  attachments?: Array<{
    _id?: string;
    fileName: string;
    fileUrl: string;
    fileSize?: number;
    mimeType?: string;
    uploadedAt?: string;
  }>;
  notes?: string;
};

export type EmployeeAuditLog = {
  _id: string;
  workspaceId: string;
  employeeId: string;
  action: string;
  category: "profile" | "salary" | "attendance" | "leave" | "document" | "asset";
  summary: string;
  actorName?: string;
  createdAt: string;
};

export type LocationMovementPoint = {
  _id: string;
  latitude: number;
  longitude: number;
  accuracy?: number | null;
  speed?: number | null;
  address?: string;
  source: "web" | "mobile";
  recordedAt: string;
};

export type EmployeeLiveLocation = {
  employeeId: string;
  userId?: string | null;
  date?: string;
  liveTrackingEnabled?: boolean;
  trackingState?: "tracking" | "on_break" | "punched_out" | "offline";
  status: string;
  lastSeenAt?: string;
  source: string;
  latitude: number | null;
  longitude: number | null;
  address?: string;
  movements?: LocationMovementPoint[];
};

export type AttendanceStatus =
  | "present"
  | "absent"
  | "half_day"
  | "late"
  | "on_leave"
  | "holiday"
  | "weekend";

export type RosterDayType = "working" | "week_off" | "holiday" | "on_leave";

export type RosterEntry = {
  _id?: string;
  workspaceId?: string;
  employeeId?: string;
  date: string;
  shiftId?: Shift | string | null;
  dayType: RosterDayType;
  holidayName?: string;
  leaveName?: string;
  leaveCode?: string;
  autoSource?: "leave" | "holiday" | "weekly_policy" | "roster" | "default";
  notes?: string;
};

export type AttendanceLogEntry = {
  action: string;
  byUserId?: string;
  byName?: string;
  at: string;
  note?: string;
};

export type PunchSession = {
  _id?: string;
  checkIn: string;
  checkOut?: string | null;
  note?: string;
  checkInSelfieUrl?: string;
  checkOutSelfieUrl?: string;
  latitude?: number | null;
  longitude?: number | null;
  locationAddress?: string;
  outLatitude?: number | null;
  outLongitude?: number | null;
  outLocationAddress?: string;
  geofenceName?: string;
};

export type BreakSession = {
  _id?: string;
  startTime: string;
  endTime?: string | null;
  type: "lunch" | "tea" | "personal" | "other";
  note?: string;
  startSelfieUrl?: string;
  endSelfieUrl?: string;
  latitude?: number | null;
  longitude?: number | null;
  locationAddress?: string;
  endLatitude?: number | null;
  endLongitude?: number | null;
  endLocationAddress?: string;
};

export type AttendanceRecord = {
  _id: string;
  workspaceId: string;
  employeeId: string;
  date: string;
  status: AttendanceStatus;
  checkIn?: string | null;
  checkOut?: string | null;
  punches?: PunchSession[];
  breaks?: BreakSession[];
  breakMinutes?: number;
  excessBreakMinutes?: number;
  lateMinutes?: number;
  earlyOutMinutes?: number;
  workMinutes: number;
  overtimeMinutes: number;
  overtimeAmount?: number;
  fineMinutes?: number;
  fineAmount?: number;
  fineReason?: string;
  onDuty?: boolean;
  dailyWorkEntry?: string;
  approvalStatus?: "approved" | "pending" | "rejected";
  source: "manual" | "web" | "mobile" | "biometric" | "import" | "auto_cutoff";
  remarks?: string;
  logs?: AttendanceLogEntry[];
};

export type AttendanceSummaryMetrics = {
  totalStaff: number;
  present: number;
  absent: number;
  halfDay: number;
  overtimeMinutes: number;
  fineMinutes: number;
  leave: number;
  punchedIn: number;
  punchedOut: number;
  pendingApprovals: number;
  otherDatesPendingCount: number;
};

export type AttendanceTemplate = {
  _id?: string;
  name: string;
  code: string;
  mode: "manual" | "web" | "geofence" | "biometric";
  enforceGeofence?: boolean;
  geofenceIds?: string[];
  requireSelfieOnCheckIn?: boolean;
  requireSelfieOnCheckOut?: boolean;
  allowHolidayPunch: boolean;
  allowWeekOffPunch: boolean;
  allowWebPunch?: boolean;
  allowMobilePunch?: boolean;
  defaultShiftId?: string | null;
  weeklyOffTemplateId?: string;
  requireSelfie: boolean;
  isDefault: boolean;
  isActive: boolean;
};

export type HolidayWeekOffRule = {
  _id?: string;
  name: string;
  onHolidayWork: "overtime" | "comp_off" | "paid_extra" | "no_pay";
  onWeekOffWork: "overtime" | "comp_off" | "paid_extra" | "no_pay";
  multiplier: number;
  isDefault: boolean;
};

export type AutomationRules = {
  trackLateEntry: boolean;
  lateGraceMinutes: number;
  trackEarlyOut: boolean;
  earlyOutGraceMinutes: number;
  trackBreaks: boolean;
  maxBreakMinutes: number;
  trackOvertime: boolean;
  overtimeThresholdMinutes: number;
  trackEarlyOvertime: boolean;
  autoMarkAbsentAfterCutoff: boolean;
  cutoffTime?: string;
  autoHalfDayOnShortHours?: boolean;
  halfDayThresholdMinutes?: number;
};

export type EmailAutomationRuleKey =
  | "lateArrivalAlert"
  | "earlyOutAlert"
  | "absentCutoffAlert"
  | "breakExceededAlert"
  | "overtimeLoggedAlert"
  | "regularisationRequestAlert"
  | "morningSummaryDigest"
  | "eveningSummaryDigest"
  | "dailySummaryDigest";

export type EmailRecipientType = "employee" | "manager" | "hr_admin" | "custom";

export type EmailAutomationRuleConfig = {
  enabled: boolean;
  minLateMinutes?: number;
  sendTime?: string;
  includeAbsentList?: boolean;
  includeLateList?: boolean;
  includeOvertimeList?: boolean;
  recipients: EmailRecipientType[];
  customEmails: string[];
  subjectTemplate: string;
  bodyTemplate: string;
};

export type EmailAutomationRules = {
  enabled: boolean;
  templateName?: "company_letterhead" | "default";
  senderName: string;
  hrSenderName?: string;
  hrSenderEmail?: string;
  replyHandlerName?: string;
  replyToEmail: string;
  ccEmails: string[];
  lateArrivalAlert: EmailAutomationRuleConfig;
  earlyOutAlert: EmailAutomationRuleConfig;
  absentCutoffAlert: EmailAutomationRuleConfig;
  breakExceededAlert: EmailAutomationRuleConfig;
  overtimeLoggedAlert: EmailAutomationRuleConfig;
  regularisationRequestAlert: EmailAutomationRuleConfig;
  morningSummaryDigest?: EmailAutomationRuleConfig;
  eveningSummaryDigest?: EmailAutomationRuleConfig;
  dailySummaryDigest: EmailAutomationRuleConfig;
};

export type EmailAutomationLog = {
  _id: string;
  workspaceId: string;
  employeeId?: { _id: string; name?: string; employeeCode?: string; email?: string } | string | null;
  date: string;
  ruleKey: EmailAutomationRuleKey;
  recipientEmail: string;
  subject: string;
  templateName?: string;
  status: "sent" | "failed" | "skipped";
  error?: string;
  triggeredAt: string;
};

export type WeeklyOffTemplate = {
  _id?: string;
  name: string;
  offDays: number[];
  alternateSaturdayRule: "none" | "2nd_4th" | "odd" | "even";
  isDefault: boolean;
};

export type GeofenceZone = {
  _id?: string;
  name: string;
  address?: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
  isActive: boolean;
};

export type GeofenceSettings = {
  enabled: boolean;
  locationName: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
};

export type AttendanceSettings = {
  _id: string;
  workspaceId: string;
  attendanceTemplates: AttendanceTemplate[];
  holidayWeekOffRules: HolidayWeekOffRule[];
  automationRules: AutomationRules;
  weeklyOffTemplates: WeeklyOffTemplate[];
  geofence: GeofenceSettings;
  geofences?: GeofenceZone[];
  fineRules: { perMinuteRate: number; fixedLateFine: number };
  overtimeRules: { perMinuteRate: number; multiplier: number };
  emailAutomationRules?: EmailAutomationRules;
};

export type RegularisationRequest = {
  _id: string;
  workspaceId: string;
  employeeId: Employee | string;
  date: string;
  requestedCheckIn?: string | null;
  requestedCheckOut?: string | null;
  requestedStatus: "present" | "half_day" | "late" | "on_leave";
  reason?: string;
  status: "pending" | "approved" | "rejected";
  createdAt?: string;
};

export type Holiday = {
  _id: string;
  workspaceId: string;
  date: string;
  name: string;
  type: "public" | "optional";
};

export type LeaveType = {
  _id: string;
  workspaceId: string;
  name: string;
  code: string;
  annualQuota: number;
  isPaid: boolean;
  isActive: boolean;
  accrualType?: "annual" | "monthly";
  carryForwardLimit?: number;
  encashable?: boolean;
  requiresApproval?: boolean;
  minNoticeDays?: number;
  maxConsecutiveDays?: number;
  description?: string;
};

export type LeaveRequest = {
  _id: string;
  workspaceId: string;
  employeeId: Employee | string;
  leaveTypeId: LeaveType | string;
  startDate: string;
  endDate: string;
  days: number;
  reason?: string;
  status: "pending" | "approved" | "rejected" | "cancelled";
  createdAt?: string;
};

export type PayrollRun = {
  _id: string;
  workspaceId: string;
  month: number;
  year: number;
  status: "draft" | "locked" | "paid";
  totalEmployees: number;
  totalGrossPay: number;
  totalDeductions: number;
  totalNetPay: number;
  createdAt?: string;
};

export type Payslip = {
  _id: string;
  workspaceId: string;
  payrollRunId: string;
  employeeId: Employee;
  month: number;
  year: number;
  workingDays: number;
  presentDays: number;
  halfDays: number;
  leaveDays: number;
  absentDays: number;
  holidayDays: number;
  payableDays: number;
  basic: number;
  hra: number;
  allowances: number;
  grossPay: number;
  deductions: number;
  netPay: number;
  status: "draft" | "locked" | "paid";
};

export type SalaryComponent = {
  _id: string;
  workspaceId: string;
  name: string;
  code: string;
  type: "earning" | "deduction" | "reimbursement";
  category: "basic" | "hra" | "allowance" | "statutory" | "bonus" | "other";
  calculationType: "fixed" | "percent_of_basic" | "percent_of_gross";
  defaultValue: number;
  isTaxable: boolean;
  isStatutory: boolean;
  showOnPayslip: boolean;
  isActive: boolean;
  description?: string;
};

export type SalaryRevisionApprover = {
  level: number;
  role: string;
  approverUserId?: string;
  approverName?: string;
};

export type SalaryRevisionPolicy = {
  _id?: string;
  workspaceId: string;
  enabled: boolean;
  requireApproval: boolean;
  approvalLevels: SalaryRevisionApprover[];
  effectiveDateRule: "immediate" | "next_month" | "custom";
  autoApplyArrears: boolean;
  minMonthsBetweenRevisions: number;
  notifyEmployeeOnApproval: boolean;
};

export type SalaryRevisionRequest = {
  _id: string;
  workspaceId: string;
  employeeId: Employee | string;
  currentCtc: number;
  proposedCtc: number;
  effectiveFrom: string;
  reason?: string;
  status: "pending" | "approved" | "rejected";
  approvedByName?: string;
  reviewedAt?: string;
  createdAt?: string;
};

export type SalaryTemplateItem = {
  componentId: SalaryComponent | string;
  calculationType: "fixed" | "percent_of_basic" | "percent_of_gross";
  value: number;
};

export type SalaryTemplate = {
  _id: string;
  workspaceId: string;
  name: string;
  code: string;
  description?: string;
  ctcBasis: "monthly" | "annual";
  items: SalaryTemplateItem[];
  isDefault: boolean;
  isActive: boolean;
};

export type PayslipConfig = {
  _id?: string;
  workspaceId: string;
  templateStyle: "classic" | "modern" | "compact";
  accentColor: string;
  showCompanyLogo: boolean;
  showCompanyAddress: boolean;
  showTaxIds: {
    pan: boolean;
    tan: boolean;
    gstin: boolean;
  };
  employeeFields: {
    employeeCode: boolean;
    department: boolean;
    designation: boolean;
    joiningDate: boolean;
    bankAccount: boolean;
    pan: boolean;
    uan: boolean;
  };
  showAttendanceSummary: boolean;
  showYtdColumns: boolean;
  showSignatory: boolean;
  footerNote: string;
};
