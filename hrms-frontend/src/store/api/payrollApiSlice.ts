import { baseApi } from "./baseApi";
import type { PayrollRun, Payslip } from "@/types/hrms";

export const payrollApiSlice = baseApi.injectEndpoints({
  overrideExisting: true,
  endpoints: (builder) => ({
    getPayrollRuns: builder.query<{ success: boolean; data: PayrollRun[] }, string>({
      query: (workspaceId) => `/hrms/workspaces/${workspaceId}/payroll/runs`,
      providesTags: ["Payroll"],
    }),
    generatePayrollRun: builder.mutation<
      { success: boolean; data: PayrollRun },
      { workspaceId: string; body: { month: number; year: number } }
    >({
      query: ({ workspaceId, body }) => ({
        url: `/hrms/workspaces/${workspaceId}/payroll/runs/generate`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["Payroll"],
    }),
    getRunPayslips: builder.query<
      { success: boolean; data: { run: PayrollRun; payslips: Payslip[] } },
      { workspaceId: string; runId: string }
    >({
      query: ({ workspaceId, runId }) =>
        `/hrms/workspaces/${workspaceId}/payroll/runs/${runId}/payslips`,
      providesTags: ["Payroll"],
    }),
    updatePayrollStatus: builder.mutation<
      { success: boolean; data: PayrollRun },
      { workspaceId: string; runId: string; status: "draft" | "locked" | "paid" }
    >({
      query: ({ workspaceId, runId, status }) => ({
        url: `/hrms/workspaces/${workspaceId}/payroll/runs/${runId}/status`,
        method: "PATCH",
        body: { status },
      }),
      invalidatesTags: ["Payroll"],
    }),
  }),
});

export const {
  useGetPayrollRunsQuery,
  useGeneratePayrollRunMutation,
  useGetRunPayslipsQuery,
  useUpdatePayrollStatusMutation,
} = payrollApiSlice;
