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

export type Shift = {
  _id: string;
  workspaceId: string;
  name: string;
  startTime: string;
  endTime: string;
  graceMinutes: number;
  halfDayMinutes: number;
  fullDayMinutes: number;
  weeklyOffDays: number[];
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
  joiningDate?: string;
  employmentType: "full_time" | "part_time" | "contract" | "intern";
  status: "active" | "on_leave" | "resigned" | "terminated";
  salaryStructure: {
    basic: number;
    hra: number;
    allowances: number;
    deductions: number;
  };
  notes?: string;
};

export type AttendanceStatus =
  | "present"
  | "absent"
  | "half_day"
  | "late"
  | "on_leave"
  | "holiday"
  | "weekend";

export type RosterDayType = "working" | "week_off" | "holiday";

export type RosterEntry = {
  _id: string;
  workspaceId: string;
  employeeId: string;
  date: string;
  shiftId: Shift | string | null;
  dayType: RosterDayType;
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
};

export type BreakSession = {
  _id?: string;
  startTime: string;
  endTime?: string | null;
  type: "lunch" | "tea" | "personal" | "other";
  note?: string;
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
  workMinutes: number;
  overtimeMinutes: number;
  overtimeAmount?: number;
  fineMinutes?: number;
  fineAmount?: number;
  fineReason?: string;
  onDuty?: boolean;
  dailyWorkEntry?: string;
  approvalStatus?: "approved" | "pending" | "rejected";
  source: "manual" | "web" | "biometric" | "import";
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
  allowHolidayPunch: boolean;
  allowWeekOffPunch: boolean;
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
};

export type WeeklyOffTemplate = {
  _id?: string;
  name: string;
  offDays: number[];
  alternateSaturdayRule: "none" | "2nd_4th" | "odd" | "even";
  isDefault: boolean;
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
  fineRules: { perMinuteRate: number; fixedLateFine: number };
  overtimeRules: { perMinuteRate: number; multiplier: number };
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
