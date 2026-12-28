import { baseApi } from "./baseApi";
import type {
  AttendanceEligibility,
  AttendanceHistoryResponse,
  EmployeeAttendanceRecord,
  EmployeeLeaveBalance,
  EmployeeLeaveRequest,
  EmployeeRegularisationRequest,
  EmployeeRosterResponse,
  TodayAttendanceStatus,
} from "@/types/attendance";

function getClientDateTime() {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    clientDate: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
    clientTime: `${pad(now.getHours())}:${pad(now.getMinutes())}`,
    clientTimezone: Intl.DateTimeFormat().resolvedOptions().timeZone || undefined,
  };
}

export const attendanceApiSlice = baseApi.injectEndpoints({
  overrideExisting: true,
  endpoints: (builder) => ({
    getAttendanceEligibility: builder.query<{ success: boolean; data: AttendanceEligibility }, void>({
      query: () => "/attendance/eligibility",
      providesTags: ["EmployeeAttendance"],
    }),
    getTodayAttendance: builder.query<
      { success: boolean; data: TodayAttendanceStatus },
      string | undefined
    >({
      query: (workspaceId) => ({
        url: "/attendance/today",
        params: {
          ...(workspaceId ? { workspaceId } : {}),
          ...getClientDateTime(),
        },
      }),
      providesTags: ["EmployeeAttendance"],
    }),
    getMyRoster: builder.query<
      { success: boolean; data: EmployeeRosterResponse },
      { workspaceId?: string; startDate?: string; endDate?: string }
    >({
      query: ({ workspaceId, startDate, endDate }) => ({
        url: "/attendance/roster",
        params: {
          ...(workspaceId ? { workspaceId } : {}),
          ...(startDate ? { startDate } : {}),
          ...(endDate ? { endDate } : {}),
          clientTimezone: getClientDateTime().clientTimezone,
        },
      }),
      providesTags: ["EmployeeAttendance"],
    }),
    punchIn: builder.mutation<
      { success: boolean; data: EmployeeAttendanceRecord },
      {
        workspaceId?: string;
        latitude?: number;
        longitude?: number;
        note?: string;
        selfieDataUrl?: string;
      }
    >({
      query: (body) => ({
        url: "/attendance/punch-in",
        method: "POST",
        body: { ...body, ...getClientDateTime() },
      }),
      invalidatesTags: ["EmployeeAttendance"],
    }),
    punchOut: builder.mutation<
      { success: boolean; data: EmployeeAttendanceRecord },
      {
        workspaceId?: string;
        dailyWorkEntry?: string;
        latitude?: number;
        longitude?: number;
        selfieDataUrl?: string;
      }
    >({
      query: (body) => ({
        url: "/attendance/punch-out",
        method: "POST",
        body: { ...body, ...getClientDateTime() },
      }),
      invalidatesTags: ["EmployeeAttendance"],
    }),
    startBreak: builder.mutation<
      { success: boolean; data: EmployeeAttendanceRecord },
      {
        workspaceId?: string;
        type?: "lunch" | "tea" | "personal" | "other";
        note?: string;
        latitude?: number;
        longitude?: number;
        selfieDataUrl?: string;
      }
    >({
      query: (body) => ({
        url: "/attendance/break-start",
        method: "POST",
        body: { ...body, ...getClientDateTime() },
      }),
      invalidatesTags: ["EmployeeAttendance"],
    }),
    endBreak: builder.mutation<
      { success: boolean; data: EmployeeAttendanceRecord },
      { workspaceId?: string; latitude?: number; longitude?: number; selfieDataUrl?: string }
    >({
      query: (body) => ({
        url: "/attendance/break-end",
        method: "POST",
        body: { ...body, ...getClientDateTime() },
      }),
      invalidatesTags: ["EmployeeAttendance"],
    }),
    getAttendanceHistory: builder.query<
      { success: boolean; data: AttendanceHistoryResponse },
      { workspaceId?: string; month?: number; year?: number }
    >({
      query: ({ workspaceId, month, year }) => ({
        url: "/attendance/history",
        params: {
          ...(workspaceId ? { workspaceId } : {}),
          ...(month ? { month } : {}),
          ...(year ? { year } : {}),
        },
      }),
      providesTags: ["EmployeeAttendance"],
    }),
    getMyLeaves: builder.query<
      {
        success: boolean;
        data: { balances: EmployeeLeaveBalance[]; requests: EmployeeLeaveRequest[] };
      },
      string | undefined
    >({
      query: (workspaceId) => ({
        url: "/attendance/leaves",
        params: workspaceId ? { workspaceId } : undefined,
      }),
      providesTags: ["EmployeeAttendance"],
    }),
    applyLeave: builder.mutation<
      { success: boolean; data: EmployeeLeaveRequest },
      {
        workspaceId?: string;
        leaveTypeId: string;
        startDate: string;
        endDate: string;
        reason?: string;
      }
    >({
      query: (body) => ({
        url: "/attendance/leaves",
        method: "POST",
        body,
      }),
      invalidatesTags: ["EmployeeAttendance"],
    }),
    cancelLeave: builder.mutation<
      { success: boolean; data: EmployeeLeaveRequest },
      { requestId: string; workspaceId?: string; comment?: string }
    >({
      query: ({ requestId, ...body }) => ({
        url: `/attendance/leaves/${requestId}/cancel`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["EmployeeAttendance"],
    }),
    getMyRegularisations: builder.query<
      { success: boolean; data: EmployeeRegularisationRequest[] },
      string | undefined
    >({
      query: (workspaceId) => ({
        url: "/attendance/regularisations",
        params: workspaceId ? { workspaceId } : undefined,
      }),
      providesTags: ["EmployeeAttendance"],
    }),
    createRegularisation: builder.mutation<
      { success: boolean; data: EmployeeRegularisationRequest },
      {
        workspaceId?: string;
        date: string;
        requestedCheckIn?: string;
        requestedCheckOut?: string;
        requestedStatus?: "present" | "half_day" | "late" | "on_leave";
        reason?: string;
      }
    >({
      query: (body) => ({
        url: "/attendance/regularisations",
        method: "POST",
        body,
      }),
      invalidatesTags: ["EmployeeAttendance"],
    }),
    sendLiveLocationPing: builder.mutation<
      { success: boolean; data: { tracked: boolean; reason?: string } },
      {
        workspaceId?: string;
        latitude: number;
        longitude: number;
        accuracy?: number;
        speed?: number;
        source?: "web" | "mobile";
        date?: string;
        time?: string;
      }
    >({
      query: (body) => ({
        url: "/attendance/live-location",
        method: "POST",
        body,
      }),
    }),
  }),
});

export const {
  useGetAttendanceEligibilityQuery,
  useGetTodayAttendanceQuery,
  useGetMyRosterQuery,
  usePunchInMutation,
  usePunchOutMutation,
  useStartBreakMutation,
  useEndBreakMutation,
  useGetAttendanceHistoryQuery,
  useGetMyLeavesQuery,
  useApplyLeaveMutation,
  useCancelLeaveMutation,
  useGetMyRegularisationsQuery,
  useCreateRegularisationMutation,
  useSendLiveLocationPingMutation,
} = attendanceApiSlice;
