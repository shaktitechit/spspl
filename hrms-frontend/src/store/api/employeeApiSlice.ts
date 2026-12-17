import { baseApi } from "./baseApi";
import type { Department, Employee } from "@/types/hrms";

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
    importFromAuthUsers: builder.mutation<
      { success: boolean; data: { createdCount: number; skippedCount: number } },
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
      invalidatesTags: ["Employee", "Workspace", "WorkspaceSummary", "Attendance"],
    }),
    deleteEmployee: builder.mutation<
      { success: boolean },
      { workspaceId: string; employeeId: string }
    >({
      query: ({ workspaceId, employeeId }) => ({
        url: `/hrms/workspaces/${workspaceId}/employees/${employeeId}`,
        method: "DELETE",
      }),
      invalidatesTags: ["Employee", "Workspace", "WorkspaceSummary", "Attendance"],
    }),
  }),
});

export const {
  useGetDepartmentsQuery,
  useCreateDepartmentMutation,
  useDeleteDepartmentMutation,
  useGetEmployeesQuery,
  useImportFromAuthUsersMutation,
  useCreateEmployeeMutation,
  useUpdateEmployeeMutation,
  useDeleteEmployeeMutation,
} = employeeApiSlice;
