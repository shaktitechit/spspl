export type AttendanceWorkspaceMembership = {
  workspace: {
    _id: string;
    name: string;
    code: string;
    location?: string;
    timezone?: string;
    currency?: string;
  };
  employee: {
    _id: string;
    employeeCode: string;
    firstName: string;
    lastName?: string;
    designation?: string;
    department?: string;
  };
};

export type AttendanceEligibility = {
  hasWorkspace: boolean;
  defaultWorkspaceId: string | null;
  workspaces: AttendanceWorkspaceMembership[];
};

export type AttendancePunch = {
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

export type AttendanceBreak = {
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

export type EmployeeAttendanceRecord = {
  _id: string;
  date: string;
  status: "present" | "absent" | "half_day" | "late" | "on_leave" | "holiday" | "weekend";
  checkIn?: string | null;
  checkOut?: string | null;
  punches?: AttendancePunch[];
  breaks?: AttendanceBreak[];
  breakMinutes: number;
  workMinutes: number;
  overtimeMinutes: number;
  dailyWorkEntry?: string;
  remarks?: string;
};

export type TodayAttendanceStatus = {
  date: string;
  workspace: AttendanceWorkspaceMembership["workspace"];
  employee: AttendanceWorkspaceMembership["employee"];
  dayType?: "working" | "week_off" | "holiday";
  rosterNotes?: string;
  shift: {
    _id: string;
    name: string;
    code?: string;
    shiftType?: "fixed" | "rotational" | "open";
    startTime: string;
    endTime: string;
    targetWorkMinutes?: number;
    graceMinutes: number;
  } | null;
  holiday: { _id: string; name: string; type: string } | null;
  policy?: {
    templateId?: string | null;
    templateName: string;
    mode: string;
    enforceGeofence: boolean;
    allowedZones?: Array<{
      _id?: string;
      name: string;
      latitude: number;
      longitude: number;
      radiusMeters: number;
    }>;
    requireSelfieOnCheckIn: boolean;
    requireSelfieOnCheckOut: boolean;
    allowHolidayPunch: boolean;
    allowWeekOffPunch: boolean;
  };
  canPunchIn?: boolean;
  punchLimitReason?: string | null;
  maxPunchesToday?: number | null;
  geofence: {
    enabled: boolean;
    locationName?: string;
    latitude?: number;
    longitude?: number;
    radiusMeters?: number;
    zones?: Array<{ name: string; radiusMeters: number }>;
  };
  attendance: EmployeeAttendanceRecord | null;
  isPunchedIn: boolean;
  isOnBreak: boolean;
  isOnApprovedLeave?: boolean;
  approvedLeave?: {
    _id: string;
    startDate: string;
    endDate: string;
    leaveTypeId?: { name: string; code: string };
  } | null;
  liveTrackingEnabled?: boolean;
};

export type EmployeeRosterDay = {
  date: string;
  dayType: "working" | "week_off" | "holiday" | "on_leave";
  shift: TodayAttendanceStatus["shift"];
  holiday: { _id: string; name: string; type: string } | null;
  leave?: { name: string; code: string } | null;
  notes?: string;
};

export type EmployeeRosterResponse = {
  startDate: string;
  endDate: string;
  days: EmployeeRosterDay[];
};

export type AttendanceHistoryResponse = {
  month: number;
  year: number;
  summary: {
    present: number;
    late: number;
    halfDay: number;
    absent: number;
    onLeave: number;
    workMinutes: number;
  };
  records: EmployeeAttendanceRecord[];
};

export type EmployeeLeaveBalance = {
  leaveTypeId: string;
  name: string;
  code: string;
  isPaid: boolean;
  annualQuota: number;
  used: number;
  remaining: number;
};

export type EmployeeLeaveRequest = {
  _id: string;
  leaveTypeId: { _id: string; name: string; code: string; isPaid: boolean } | string;
  startDate: string;
  endDate: string;
  days: number;
  reason?: string;
  status: "pending" | "approved" | "rejected" | "cancelled";
  createdAt?: string;
};

export type EmployeeRegularisationRequest = {
  _id: string;
  date: string;
  requestedCheckIn?: string | null;
  requestedCheckOut?: string | null;
  requestedStatus: "present" | "half_day" | "late" | "on_leave";
  reason?: string;
  status: "pending" | "approved" | "rejected";
  createdAt?: string;
};
