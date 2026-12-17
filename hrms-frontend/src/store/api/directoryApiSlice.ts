import { baseApi } from "./baseApi";
import type { AuthDepartment, AuthDirectoryUser } from "@/types/hrms";

export const directoryApiSlice = baseApi.injectEndpoints({
  overrideExisting: true,
  endpoints: (builder) => ({
    getAuthUsers: builder.query<
      { success: boolean; data: AuthDirectoryUser[] },
      { search?: string; department?: string } | void
    >({
      query: (params) => ({
        url: "/hrms/directory/users",
        params: params
          ? {
              ...(params.search ? { search: params.search } : {}),
              ...(params.department && params.department !== "all"
                ? { department: params.department }
                : {}),
            }
          : undefined,
      }),
    }),
    getAuthDepartments: builder.query<{ success: boolean; data: AuthDepartment[] }, void>({
      query: () => "/hrms/directory/departments",
    }),
  }),
});

export const { useGetAuthUsersQuery, useGetAuthDepartmentsQuery } = directoryApiSlice;
