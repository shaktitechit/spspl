import { baseApi } from "./baseApi";
import type {
  AttendanceRecord,
  Department,
  Employee,
  EmployeeAsset,
  EmployeeAuditLog,
  EmployeeDocument,
  EmployeeLiveLocation,
  LeaveRequest,
  Payslip,
  SalaryRevisionRequest,
} from "@/types/hrms";

export const employeeApiSlice = baseApi.injectEndpoints({
  overrideExisting: true,
  endpoints: (builder) => ({
    getDepartments: builder.query<{ success: boolean; data: Department[] }, string>({
      query: (workspaceId) => `/hrms/workspaces/${workspaceId}/employees/departments`,
      providesTags: ["Department"],
    }),
    createDepartment: builder.mutation<
      { success: boolean; data: Department },
      { workspaceId: string; body: Partial<Department> }
    >({
      query: ({ workspaceId, body }) => ({
        url: `/hrms/workspaces/${workspaceId}/employees/departments`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["Department", "WorkspaceSummary"],
    }),
    deleteDepartment: builder.mutation<
      { success: boolean },
      { workspaceId: string; departmentId: string }
    >({
      query: ({ workspaceId, departmentId }) => ({
        url: `/hrms/workspaces/${workspaceId}/employees/departments/${departmentId}`,
        method: "DELETE",
      }),
      invalidatesTags: ["Department", "Employee", "WorkspaceSummary"],
    }),
    getEmployees: builder.query<
      { success: boolean; data: Employee[] },
      { workspaceId: string; search?: string; status?: string; department?: string }
    >({
      query: ({ workspaceId, search, status, department }) => ({
        url: `/hrms/workspaces/${workspaceId}/employees`,
        params: {
          ...(search ? { search } : {}),
          ...(status ? { status } : {}),
          ...(department ? { department } : {}),
        },
      }),
      providesTags: ["Employee"],
    }),
    getOtherWorkspaceUsers: builder.query<
      {
        success: boolean;
        data: Array<{
          userId: string | null;
          email: string | null;
          workspaceId: string;
          workspaceName: string;
        }>;
      },
      string
    >({
      query: (workspaceId) => `/hrms/workspaces/${workspaceId}/employees/other-workspace-users`,
      providesTags: ["Employee"],
    }),
    getEmployee: builder.query<
      { success: boolean; data: Employee },
      { workspaceId: string; employeeId: string }
    >({
      query: ({ workspaceId, employeeId }) =>
        `/hrms/workspaces/${workspaceId}/employees/${employeeId}`,
      providesTags: ["Employee"],
    }),
    importFromAuthUsers: builder.mutation<
      {
        success: boolean;
        data: {
          createdCount: number;
          skippedCount: number;
          skippedOtherWorkspace?: number;
          skippedOtherWorkspaceDetails?: Array<{
            userId: string;
            name: string;
            workspaceName: string;
          }>;
        };
      },
      {
        workspaceId: string;
        body: {
          userIds: string[];
          shiftId?: string;
          employmentType?: Employee["employmentType"];
          designation?: string;
          salaryStructure?: Employee["salaryStructure"];
        };
      }
    >({
      query: ({ workspaceId, body }) => ({
        url: `/hrms/workspaces/${workspaceId}/employees/from-users`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["Employee", "Department", "Workspace", "WorkspaceSummary", "Attendance"],
    }),
    createEmployee: builder.mutation<
      { success: boolean; data: Employee },
      { workspaceId: string; body: Partial<Employee> }
    >({
      query: ({ workspaceId, body }) => ({
        url: `/hrms/workspaces/${workspaceId}/employees`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["Employee", "Workspace", "WorkspaceSummary", "Attendance"],
    }),
    updateEmployee: builder.mutation<
      { success: boolean; data: Employee },
      { workspaceId: string; employeeId: string; body: Partial<Employee> }
    >({
      query: ({ workspaceId, employeeId, body }) => ({
        url: `/hrms/workspaces/${workspaceId}/employees/${employeeId}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: ["Employee", "Workspace", "WorkspaceSummary", "Attendance", "EmployeeAudit"],
    }),
    deleteEmployee: builder.mutation<
      { success: boolean },
      { workspaceId: string; employeeId: string }
    >({
      query: ({ workspaceId, employeeId }) => ({
        url: `/hrms/workspaces/${workspaceId}/employees/${employeeId}`,
        method: "DELETE",
      }),
      invalidatesTags: ["Employee", "WorkspaceSummary", "Attendance"],
    }),
    shiftEmployeeWorkspace: builder.mutation<
      {
        success: boolean;
        data: {
          sourceEmployee: Employee;
          targetEmployee: Employee;
          targetWorkspace: { _id: string; name: string };
        };
      },
      {
        workspaceId: string;
        employeeId: string;
        body: { targetWorkspaceId: string; targetShiftId?: string; reason?: string };
      }
    >({
      query: ({ workspaceId, employeeId, body }) => ({
        url: `/hrms/workspaces/${workspaceId}/employees/${employeeId}/shift-workspace`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["Employee", "Workspace", "WorkspaceSummary", "Attendance", "EmployeeAudit"],
    }),
    getEmployeeAttendance: builder.query<
      {
        success: boolean;
        data: {
          summary: {
            month: number;
            year: number;
            totalMarked: number;
            present: number;
            late: number;
            halfDay: number;
            absent: number;
            onLeave: number;
            workMinutes: number;
            overtimeMinutes: number;
          };
          records: AttendanceRecord[];
        };
      },
      { workspaceId: string; employeeId: string; month?: number; year?: number }
    >({
      query: ({ workspaceId, employeeId, month, year }) => ({
        url: `/hrms/workspaces/${workspaceId}/employees/${employeeId}/attendance`,
        params: { ...(month ? { month } : {}), ...(year ? { year } : {}) },
      }),
      providesTags: ["Attendance"],
    }),
    getEmployeeSalaryOverview: builder.query<
      {
        success: boolean;
        data: {
          salaryStructure: Employee["salaryStructure"];
          latestPayslip: Payslip | null;
          payslips: Payslip[];
          revisions: SalaryRevisionRequest[];
        };
      },
      { workspaceId: string; employeeId: string }
    >({
      query: ({ workspaceId, employeeId }) =>
        `/hrms/workspaces/${workspaceId}/employees/${employeeId}/salary-overview`,
      providesTags: ["Employee", "Payroll", "SalaryRevision"],
    }),
    getEmployeeYtdStatement: builder.query<
      {
        success: boolean;
        data: {
          year: number;
          totals: {
            basic: number;
            hra: number;
            allowances: number;
            grossPay: number;
            deductions: number;
            netPay: number;
            payableDays: number;
          };
          monthly: Payslip[];
        };
      },
      { workspaceId: string; employeeId: string; year?: number }
    >({
      query: ({ workspaceId, employeeId, year }) => ({
        url: `/hrms/workspaces/${workspaceId}/employees/${employeeId}/ytd-statement`,
        params: year ? { year } : undefined,
      }),
      providesTags: ["Payroll"],
    }),
    getEmployeeLeaves: builder.query<
      {
        success: boolean;
        data: {
          balances: Array<{
            leaveTypeId: string;
            name: string;
            code: string;
            isPaid: boolean;
            annualQuota: number;
            used: number;
            remaining: number;
          }>;
          requests: LeaveRequest[];
        };
      },
      { workspaceId: string; employeeId: string }
    >({
      query: ({ workspaceId, employeeId }) =>
        `/hrms/workspaces/${workspaceId}/employees/${employeeId}/leaves`,
      providesTags: ["Leave"],
    }),
    getEmployeeDocuments: builder.query<
      { success: boolean; data: EmployeeDocument[] },
      { workspaceId: string; employeeId: string }
    >({
      query: ({ workspaceId, employeeId }) =>
        `/hrms/workspaces/${workspaceId}/employees/${employeeId}/documents`,
      providesTags: ["EmployeeDocument"],
    }),
    addEmployeeDocument: builder.mutation<
      { success: boolean; data: EmployeeDocument },
      { workspaceId: string; employeeId: string; body: Partial<EmployeeDocument> | FormData }
    >({
      query: ({ workspaceId, employeeId, body }) => ({
        url: `/hrms/workspaces/${workspaceId}/employees/${employeeId}/documents`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["EmployeeDocument", "EmployeeAudit"],
    }),
    updateEmployeeDocument: builder.mutation<
      { success: boolean; data: EmployeeDocument },
      { workspaceId: string; employeeId: string; docId: string; body: Partial<EmployeeDocument> }
    >({
      query: ({ workspaceId, employeeId, docId, body }) => ({
        url: `/hrms/workspaces/${workspaceId}/employees/${employeeId}/documents/${docId}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: ["EmployeeDocument", "EmployeeAudit"],
    }),
    deleteEmployeeDocument: builder.mutation<
      { success: boolean },
      { workspaceId: string; employeeId: string; docId: string }
    >({
      query: ({ workspaceId, employeeId, docId }) => ({
        url: `/hrms/workspaces/${workspaceId}/employees/${employeeId}/documents/${docId}`,
        method: "DELETE",
      }),
      invalidatesTags: ["EmployeeDocument", "EmployeeAudit"],
    }),
    getEmployeeAssets: builder.query<
      { success: boolean; data: EmployeeAsset[] },
      { workspaceId: string; employeeId: string }
    >({
      query: ({ workspaceId, employeeId }) =>
        `/hrms/workspaces/${workspaceId}/employees/${employeeId}/assets`,
      providesTags: ["EmployeeAsset"],
    }),
    addEmployeeAsset: builder.mutation<
      { success: boolean; data: EmployeeAsset },
      { workspaceId: string; employeeId: string; body: Partial<EmployeeAsset> | FormData }
    >({
      query: ({ workspaceId, employeeId, body }) => ({
        url: `/hrms/workspaces/${workspaceId}/employees/${employeeId}/assets`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["EmployeeAsset", "EmployeeAudit"],
    }),
    updateEmployeeAsset: builder.mutation<
      { success: boolean; data: EmployeeAsset },
      { workspaceId: string; employeeId: string; assetId: string; body: Partial<EmployeeAsset> | FormData }
    >({
      query: ({ workspaceId, employeeId, assetId, body }) => ({
        url: `/hrms/workspaces/${workspaceId}/employees/${employeeId}/assets/${assetId}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: ["EmployeeAsset", "EmployeeAudit"],
    }),
    deleteEmployeeAsset: builder.mutation<
      { success: boolean },
      { workspaceId: string; employeeId: string; assetId: string }
    >({
      query: ({ workspaceId, employeeId, assetId }) => ({
        url: `/hrms/workspaces/${workspaceId}/employees/${employeeId}/assets/${assetId}`,
        method: "DELETE",
      }),
      invalidatesTags: ["EmployeeAsset", "EmployeeAudit"],
    }),
    getEmployeeLiveLocation: builder.query<
      { success: boolean; data: EmployeeLiveLocation },
      { workspaceId: string; employeeId: string; date?: string }
    >({
      query: ({ workspaceId, employeeId, date }) => ({
        url: `/hrms/workspaces/${workspaceId}/employees/${employeeId}/live-location`,
        params: date ? { date } : undefined,
      }),
    }),
    getEmployeeAuditLogs: builder.query<
      { success: boolean; data: EmployeeAuditLog[] },
      { workspaceId: string; employeeId: string; category?: string }
    >({
      query: ({ workspaceId, employeeId, category }) => ({
        url: `/hrms/workspaces/${workspaceId}/employees/${employeeId}/audit-logs`,
        params: category && category !== "all" ? { category } : undefined,
      }),
      providesTags: ["EmployeeAudit"],
    }),
  }),
});

export const {
  useGetDepartmentsQuery,
  useCreateDepartmentMutation,
  useDeleteDepartmentMutation,
  useGetEmployeesQuery,
  useGetOtherWorkspaceUsersQuery,
  useGetEmployeeQuery,
  useImportFromAuthUsersMutation,
  useCreateEmployeeMutation,
  useUpdateEmployeeMutation,
  useDeleteEmployeeMutation,
  useShiftEmployeeWorkspaceMutation,
  useGetEmployeeAttendanceQuery,
  useGetEmployeeSalaryOverviewQuery,
  useGetEmployeeYtdStatementQuery,
  useGetEmployeeLeavesQuery,
  useGetEmployeeDocumentsQuery,
  useAddEmployeeDocumentMutation,
  useUpdateEmployeeDocumentMutation,
  useDeleteEmployeeDocumentMutation,
  useGetEmployeeAssetsQuery,
  useAddEmployeeAssetMutation,
  useUpdateEmployeeAssetMutation,
  useDeleteEmployeeAssetMutation,
  useGetEmployeeLiveLocationQuery,
  useGetEmployeeAuditLogsQuery,
} = employeeApiSlice;
