import { baseApi } from "./baseApi";
import type { LeaveRequest, LeaveType } from "@/types/hrms";

export const leaveApiSlice = baseApi.injectEndpoints({
  overrideExisting: true,
  endpoints: (builder) => ({
    getLeaveTypes: builder.query<{ success: boolean; data: LeaveType[] }, string>({
      query: (workspaceId) => `/hrms/workspaces/${workspaceId}/leaves/types`,
      providesTags: ["Leave"],
    }),
    createLeaveType: builder.mutation<
      { success: boolean; data: LeaveType },
      { workspaceId: string; body: Partial<LeaveType> }
    >({
      query: ({ workspaceId, body }) => ({
        url: `/hrms/workspaces/${workspaceId}/leaves/types`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["Leave"],
    }),
    updateLeaveType: builder.mutation<
      { success: boolean; data: LeaveType },
      { workspaceId: string; leaveTypeId: string; body: Partial<LeaveType> }
    >({
      query: ({ workspaceId, leaveTypeId, body }) => ({
        url: `/hrms/workspaces/${workspaceId}/leaves/types/${leaveTypeId}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: ["Leave"],
    }),
    deleteLeaveType: builder.mutation<
      { success: boolean },
      { workspaceId: string; leaveTypeId: string }
    >({
      query: ({ workspaceId, leaveTypeId }) => ({
        url: `/hrms/workspaces/${workspaceId}/leaves/types/${leaveTypeId}`,
        method: "DELETE",
      }),
      invalidatesTags: ["Leave"],
    }),
    getLeaveRequests: builder.query<
      { success: boolean; data: LeaveRequest[] },
      { workspaceId: string; status?: string }
    >({
      query: ({ workspaceId, status }) => ({
        url: `/hrms/workspaces/${workspaceId}/leaves/requests`,
        params: status ? { status } : undefined,
      }),
      providesTags: ["Leave"],
    }),
    createLeaveRequest: builder.mutation<
      { success: boolean; data: LeaveRequest },
      {
        workspaceId: string;
        body: {
          employeeId: string;
          leaveTypeId: string;
          startDate: string;
          endDate: string;
          reason?: string;
        };
      }
    >({
      query: ({ workspaceId, body }) => ({
        url: `/hrms/workspaces/${workspaceId}/leaves/requests`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["Leave", "WorkspaceSummary"],
    }),
    updateLeaveStatus: builder.mutation<
      { success: boolean; data: LeaveRequest },
      {
        workspaceId: string;
        requestId: string;
        body: { status: "approved" | "rejected" | "cancelled"; comment?: string };
      }
    >({
      query: ({ workspaceId, requestId, body }) => ({
        url: `/hrms/workspaces/${workspaceId}/leaves/requests/${requestId}/status`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: ["Leave", "Attendance", "WorkspaceSummary"],
    }),
  }),
});

export const {
  useGetLeaveTypesQuery,
  useCreateLeaveTypeMutation,
  useUpdateLeaveTypeMutation,
  useDeleteLeaveTypeMutation,
  useGetLeaveRequestsQuery,
  useCreateLeaveRequestMutation,
  useUpdateLeaveStatusMutation,
} = leaveApiSlice;
