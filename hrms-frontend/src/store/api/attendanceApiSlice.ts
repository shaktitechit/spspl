import { baseApi } from "./baseApi";
import type {
  AttendanceRecord,
  AttendanceSettings,
  AttendanceStatus,
  AttendanceSummaryMetrics,
  AutomationRules,
  BreakSession,
  EmailAutomationLog,
  EmailAutomationRuleKey,
  EmailAutomationRules,
  Employee,
  Holiday,
  PunchSession,
  RegularisationRequest,
  RosterDayType,
  RosterEntry,
  Shift,
} from "@/types/hrms";

export type AttendanceSettingsResponse = {
  settings: AttendanceSettings;
  counts: {
    shiftsCount: number;
    holidaysCount: number;
    leaveTypesCount: number;
    attendanceTemplatesCount: number;
    holidayWeekOffRulesCount: number;
    weeklyOffTemplatesCount: number;
  };
};

export type DailyAttendanceRow = {
  employee: Employee;
  attendance: AttendanceRecord | null;
  roster?: {
    dayType: RosterDayType;
    shift: Shift | null;
  };
  effectiveShift?: Shift | null;
};

export type RosterGridRow = {
  employee: Employee;
  days: Record<string, RosterEntry>;
};

export type MonthlySummaryRow = {
  employee: Employee;
  counts: {
    present: number;
    late: number;
    half_day: number;
    absent: number;
    on_leave: number;
    holiday: number;
    weekend: number;
  };
  days: Record<string, AttendanceStatus>;
};

export const attendanceApiSlice = baseApi.injectEndpoints({
  overrideExisting: true,
  endpoints: (builder) => ({
    getShifts: builder.query<{ success: boolean; data: Shift[] }, string>({
      query: (workspaceId) => `/hrms/workspaces/${workspaceId}/attendance/shifts`,
      providesTags: ["Shift"],
    }),
    createShift: builder.mutation<
      { success: boolean; data: Shift },
      { workspaceId: string; body: Partial<Shift> }
    >({
      query: ({ workspaceId, body }) => ({
        url: `/hrms/workspaces/${workspaceId}/attendance/shifts`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["Shift", "Roster"],
    }),
    updateShift: builder.mutation<
      { success: boolean; data: Shift },
      { workspaceId: string; shiftId: string; body: Partial<Shift> }
    >({
      query: ({ workspaceId, shiftId, body }) => ({
        url: `/hrms/workspaces/${workspaceId}/attendance/shifts/${shiftId}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: ["Shift", "Roster", "Attendance"],
    }),
    deleteShift: builder.mutation<
      { success: boolean },
      { workspaceId: string; shiftId: string }
    >({
      query: ({ workspaceId, shiftId }) => ({
        url: `/hrms/workspaces/${workspaceId}/attendance/shifts/${shiftId}`,
        method: "DELETE",
      }),
      invalidatesTags: ["Shift", "Roster", "Attendance"],
    }),
    getHolidays: builder.query<
      { success: boolean; data: Holiday[] },
      { workspaceId: string; year?: number }
    >({
      query: ({ workspaceId, year }) => ({
        url: `/hrms/workspaces/${workspaceId}/attendance/holidays`,
        params: year ? { year } : undefined,
      }),
      providesTags: ["Holiday"],
    }),
    createHoliday: builder.mutation<
      { success: boolean; data: Holiday },
      { workspaceId: string; body: Partial<Holiday> }
    >({
      query: ({ workspaceId, body }) => ({
        url: `/hrms/workspaces/${workspaceId}/attendance/holidays`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["Holiday", "Attendance"],
    }),
    updateHoliday: builder.mutation<
      { success: boolean; data: Holiday },
      { workspaceId: string; holidayId: string; body: Partial<Holiday> }
    >({
      query: ({ workspaceId, holidayId, body }) => ({
        url: `/hrms/workspaces/${workspaceId}/attendance/holidays/${holidayId}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: ["Holiday", "Attendance"],
    }),
    bulkCreateHolidays: builder.mutation<
      { success: boolean; data: { upsertedCount: number; skippedCount: number } },
      { workspaceId: string; body: { holidays: Array<Partial<Holiday>> } }
    >({
      query: ({ workspaceId, body }) => ({
        url: `/hrms/workspaces/${workspaceId}/attendance/holidays/bulk`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["Holiday", "Attendance"],
    }),
    deleteHoliday: builder.mutation<
      { success: boolean },
      { workspaceId: string; holidayId: string }
    >({
      query: ({ workspaceId, holidayId }) => ({
        url: `/hrms/workspaces/${workspaceId}/attendance/holidays/${holidayId}`,
        method: "DELETE",
      }),
      invalidatesTags: ["Holiday", "Attendance"],
    }),
    getRosterGrid: builder.query<
      {
        success: boolean;
        data: {
          startDate: string;
          endDate: string;
          dates: string[];
          holidays: Holiday[];
          rows: RosterGridRow[];
        };
      },
      { workspaceId: string; startDate: string; endDate: string; department?: string }
    >({
      query: ({ workspaceId, startDate, endDate, department }) => ({
        url: `/hrms/workspaces/${workspaceId}/attendance/roster`,
        params: {
          startDate,
          endDate,
          ...(department && department !== "all" ? { department } : {}),
        },
      }),
      providesTags: ["Roster"],
    }),
    assignRosterCell: builder.mutation<
      { success: boolean; data: RosterEntry },
      {
        workspaceId: string;
        body: {
          employeeId: string;
          date: string;
          shiftId?: string | null;
          dayType?: RosterDayType;
          notes?: string;
        };
      }
    >({
      query: ({ workspaceId, body }) => ({
        url: `/hrms/workspaces/${workspaceId}/attendance/roster/assign`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["Roster", "Attendance"],
    }),
    bulkAssignRoster: builder.mutation<
      {
        success: boolean;
        data: { employeesCount: number; daysCount: number };
      },
      {
        workspaceId: string;
        body: {
          employeeIds?: string[];
          department?: string;
          startDate: string;
          endDate: string;
          shiftId?: string;
          weeklyOffDays?: number[];
        };
      }
    >({
      query: ({ workspaceId, body }) => ({
        url: `/hrms/workspaces/${workspaceId}/attendance/roster/bulk-assign`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["Roster", "Attendance"],
    }),
    copyRosterWeek: builder.mutation<
      { success: boolean; data: { copiedEntries: number; targetStartDate: string } },
      {
        workspaceId: string;
        body: { sourceStartDate: string; targetStartDate: string };
      }
    >({
      query: ({ workspaceId, body }) => ({
        url: `/hrms/workspaces/${workspaceId}/attendance/roster/copy-week`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["Roster", "Attendance"],
    }),
    getAttendanceSettings: builder.query<
      { success: boolean; data: AttendanceSettingsResponse },
      string
    >({
      query: (workspaceId) => `/hrms/workspaces/${workspaceId}/attendance/settings`,
      providesTags: ["AttendanceSettings", "Shift", "Holiday", "Leave"],
    }),
    updateAttendanceSettings: builder.mutation<
      { success: boolean; data: AttendanceSettingsResponse },
      {
        workspaceId: string;
        body: Partial<Omit<AttendanceSettings, "automationRules" | "emailAutomationRules">> & {
          automationRules?: Partial<AutomationRules>;
          emailAutomationRules?: Partial<EmailAutomationRules>;
        };
      }
    >({
      query: ({ workspaceId, body }) => ({
        url: `/hrms/workspaces/${workspaceId}/attendance/settings`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: ["AttendanceSettings", "Attendance"],
    }),
    getDailyAttendance: builder.query<
      {
        success: boolean;
        data: {
          date: string;
          holiday: Holiday | null;
          summary: AttendanceSummaryMetrics;
          rows: DailyAttendanceRow[];
        };
      },
      { workspaceId: string; date: string; department?: string }
    >({
      query: ({ workspaceId, date, department }) => ({
        url: `/hrms/workspaces/${workspaceId}/attendance/daily`,
        params: { date, ...(department && department !== "all" ? { department } : {}) },
      }),
      providesTags: ["Attendance"],
    }),
    markAttendance: builder.mutation<
      { success: boolean; data: AttendanceRecord },
      {
        workspaceId: string;
        body: {
          employeeId: string;
          date: string;
          status?: AttendanceStatus;
          checkIn?: string;
          checkOut?: string;
          punches?: PunchSession[];
          breaks?: BreakSession[];
          punchAction?: "punch_in" | "punch_out" | "break_in" | "break_out";
          time?: string;
          breakType?: BreakSession["type"];
          remarks?: string;
          autoEvaluate?: boolean;
          fineMinutes?: number;
          fineAmount?: number;
          fineReason?: string;
          overtimeMinutes?: number;
          overtimeAmount?: number;
          onDuty?: boolean;
          dailyWorkEntry?: string;
          approvalStatus?: "approved" | "pending" | "rejected";
          actionLabel?: string;
        };
      }
    >({
      query: ({ workspaceId, body }) => ({
        url: `/hrms/workspaces/${workspaceId}/attendance/mark`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["Attendance", "Workspace", "WorkspaceSummary"],
    }),
    getPendingApprovals: builder.query<
      {
        success: boolean;
        data: {
          attendancePending: Array<AttendanceRecord & { employeeId: Employee }>;
          regularisationPending: RegularisationRequest[];
        };
      },
      string
    >({
      query: (workspaceId) => `/hrms/workspaces/${workspaceId}/attendance/pending-approvals`,
      providesTags: ["Attendance", "Regularisation"],
    }),
    updateAttendanceApproval: builder.mutation<
      { success: boolean; data: AttendanceRecord },
      { workspaceId: string; attendanceId: string; approvalStatus: "approved" | "rejected" }
    >({
      query: ({ workspaceId, attendanceId, approvalStatus }) => ({
        url: `/hrms/workspaces/${workspaceId}/attendance/${attendanceId}/approval`,
        method: "PATCH",
        body: { approvalStatus },
      }),
      invalidatesTags: ["Attendance", "Regularisation"],
    }),
    getRegularisationRequests: builder.query<
      { success: boolean; data: RegularisationRequest[] },
      { workspaceId: string; status?: string }
    >({
      query: ({ workspaceId, status }) => ({
        url: `/hrms/workspaces/${workspaceId}/attendance/regularisation`,
        params: status ? { status } : undefined,
      }),
      providesTags: ["Regularisation"],
    }),
    createRegularisationRequest: builder.mutation<
      { success: boolean; data: RegularisationRequest },
      {
        workspaceId: string;
        body: {
          employeeId: string;
          date: string;
          requestedCheckIn?: string;
          requestedCheckOut?: string;
          requestedStatus?: "present" | "half_day" | "late" | "on_leave";
          reason?: string;
        };
      }
    >({
      query: ({ workspaceId, body }) => ({
        url: `/hrms/workspaces/${workspaceId}/attendance/regularisation`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["Regularisation", "Attendance"],
    }),
    updateRegularisationStatus: builder.mutation<
      { success: boolean; data: RegularisationRequest },
      {
        workspaceId: string;
        requestId: string;
        body: { status: "approved" | "rejected"; comment?: string };
      }
    >({
      query: ({ workspaceId, requestId, body }) => ({
        url: `/hrms/workspaces/${workspaceId}/attendance/regularisation/${requestId}/status`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: ["Regularisation", "Attendance"],
    }),
    bulkMarkAttendance: builder.mutation<
      { success: boolean },
      {
        workspaceId: string;
        body: {
          date: string;
          entries: Array<{
            employeeId: string;
            status: AttendanceStatus;
            checkIn?: string;
            checkOut?: string;
            remarks?: string;
          }>;
        };
      }
    >({
      query: ({ workspaceId, body }) => ({
        url: `/hrms/workspaces/${workspaceId}/attendance/bulk-mark`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["Attendance", "Workspace", "WorkspaceSummary"],
    }),
    bulkUploadAttendance: builder.mutation<
      {
        success: boolean;
        data: {
          importedCount: number;
          skippedCount: number;
          errors: Array<{ row: number; reason: string }>;
        };
      },
      {
        workspaceId: string;
        body: {
          autoEvaluate?: boolean;
          rows: Array<{
            employeeCode: string;
            date: string;
            status?: string;
            checkIn?: string;
            checkOut?: string;
            remarks?: string;
          }>;
        };
      }
    >({
      query: ({ workspaceId, body }) => ({
        url: `/hrms/workspaces/${workspaceId}/attendance/bulk-upload`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["Attendance", "Workspace", "WorkspaceSummary"],
    }),
    getMonthlyAttendanceSummary: builder.query<
      {
        success: boolean;
        data: { month: number; year: number; holidays: Holiday[]; summary: MonthlySummaryRow[] };
      },
      { workspaceId: string; month: number; year: number }
    >({
      query: ({ workspaceId, month, year }) => ({
        url: `/hrms/workspaces/${workspaceId}/attendance/monthly-summary`,
        params: { month, year },
      }),
      providesTags: ["Attendance"],
    }),
    searchGeoPlaces: builder.query<
      { success: boolean; data: Array<{ placeId: string; description: string }> },
      string
    >({
      query: (input) => ({
        url: `/hrms/geolocation/places/autocomplete`,
        params: { input },
      }),
    }),
    getGeoPlaceDetails: builder.query<
      {
        success: boolean;
        data: { latitude: number; longitude: number; formattedAddress?: string; name?: string };
      },
      string
    >({
      query: (placeId) => ({
        url: `/hrms/geolocation/places/details`,
        params: { placeId },
      }),
    }),
    reverseGeocode: builder.mutation<
      { success: boolean; data: { formattedAddress?: string } },
      { latitude: number; longitude: number }
    >({
      query: (body) => ({
        url: `/hrms/geolocation/reverse-geocode`,
        method: "POST",
        body,
      }),
    }),
    assignTemplateToEmployees: builder.mutation<
      { success: boolean; data: { updatedCount: number } },
      { workspaceId: string; templateId: string; employeeIds: string[] }
    >({
      query: ({ workspaceId, templateId, employeeIds }) => ({
        url: `/hrms/workspaces/${workspaceId}/attendance/templates/${templateId}/assign`,
        method: "POST",
        body: { employeeIds },
      }),
      invalidatesTags: ["Employee", "AttendanceSettings"],
    }),
    shiftAttendanceTemplate: builder.mutation<
      {
        success: boolean;
        data: { updatedCount: number; targetTemplate: { _id: string; name: string } };
      },
      {
        workspaceId: string;
        employeeIds: string[];
        targetTemplateId: string;
        reason?: string;
      }
    >({
      query: ({ workspaceId, ...body }) => ({
        url: `/hrms/workspaces/${workspaceId}/attendance/templates/shift`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["Employee", "AttendanceSettings", "EmployeeAudit"],
    }),
    unassignTemplateFromEmployees: builder.mutation<
      { success: boolean; data: { updatedCount: number } },
      { workspaceId: string; templateId: string; employeeIds: string[] }
    >({
      query: ({ workspaceId, templateId, employeeIds }) => ({
        url: `/hrms/workspaces/${workspaceId}/attendance/templates/${templateId}/unassign`,
        method: "POST",
        body: { employeeIds },
      }),
      invalidatesTags: ["Employee", "AttendanceSettings"],
    }),
    testEmailAutomation: builder.mutation<
      { success: boolean; data: EmailAutomationLog | null },
      { workspaceId: string; ruleKey: EmailAutomationRuleKey; testEmail: string }
    >({
      query: ({ workspaceId, ruleKey, testEmail }) => ({
        url: `/hrms/workspaces/${workspaceId}/attendance/automation-rules/test-email`,
        method: "POST",
        body: { ruleKey, testEmail },
      }),
    }),
    getEmailAutomationLogs: builder.query<
      {
        success: boolean;
        data: {
          logs: EmailAutomationLog[];
          pagination: { page: number; limit: number; total: number; totalPages: number };
        };
      },
      { workspaceId: string; page?: number; limit?: number; ruleKey?: string; status?: string }
    >({
      query: ({ workspaceId, page = 1, limit = 15, ruleKey, status }) => ({
        url: `/hrms/workspaces/${workspaceId}/attendance/automation-rules/email-logs`,
        params: {
          page,
          limit,
          ...(ruleKey ? { ruleKey } : {}),
          ...(status ? { status } : {}),
        },
      }),
    }),
  }),
});

export const {
  useGetShiftsQuery,
  useCreateShiftMutation,
  useUpdateShiftMutation,
  useDeleteShiftMutation,
  useGetHolidaysQuery,
  useCreateHolidayMutation,
  useUpdateHolidayMutation,
  useBulkCreateHolidaysMutation,
  useDeleteHolidayMutation,
  useGetRosterGridQuery,
  useAssignRosterCellMutation,
  useBulkAssignRosterMutation,
  useCopyRosterWeekMutation,
  useGetAttendanceSettingsQuery,
  useUpdateAttendanceSettingsMutation,
  useGetDailyAttendanceQuery,
  useMarkAttendanceMutation,
  useGetPendingApprovalsQuery,
  useUpdateAttendanceApprovalMutation,
  useGetRegularisationRequestsQuery,
  useCreateRegularisationRequestMutation,
  useUpdateRegularisationStatusMutation,
  useBulkMarkAttendanceMutation,
  useBulkUploadAttendanceMutation,
  useGetMonthlyAttendanceSummaryQuery,
  useLazySearchGeoPlacesQuery,
  useLazyGetGeoPlaceDetailsQuery,
  useReverseGeocodeMutation,
  useAssignTemplateToEmployeesMutation,
  useShiftAttendanceTemplateMutation,
  useUnassignTemplateFromEmployeesMutation,
  useTestEmailAutomationMutation,
  useGetEmailAutomationLogsQuery,
} = attendanceApiSlice;
