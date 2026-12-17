import { baseApi } from "./baseApi";
import type {
  AttendanceRecord,
  AttendanceSettings,
  AttendanceStatus,
  AttendanceSummaryMetrics,
  BreakSession,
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
      invalidatesTags: ["Shift"],
    }),
    deleteShift: builder.mutation<
      { success: boolean },
      { workspaceId: string; shiftId: string }
    >({
      query: ({ workspaceId, shiftId }) => ({
        url: `/hrms/workspaces/${workspaceId}/attendance/shifts/${shiftId}`,
        method: "DELETE",
      }),
      invalidatesTags: ["Shift"],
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
      { workspaceId: string; body: Partial<AttendanceSettings> }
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
  }),
});

export const {
  useGetShiftsQuery,
  useCreateShiftMutation,
  useDeleteShiftMutation,
  useGetHolidaysQuery,
  useCreateHolidayMutation,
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
  useGetMonthlyAttendanceSummaryQuery,
} = attendanceApiSlice;
