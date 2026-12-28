import { baseApi } from "./baseApi";
import type {
  PayslipConfig,
  SalaryComponent,
  SalaryRevisionPolicy,
  SalaryRevisionRequest,
  SalaryTemplate,
} from "@/types/hrms";

export const salaryApiSlice = baseApi.injectEndpoints({
  overrideExisting: true,
  endpoints: (builder) => ({
    getSalaryComponents: builder.query<{ success: boolean; data: SalaryComponent[] }, string>({
      query: (workspaceId) => `/hrms/workspaces/${workspaceId}/salary/components`,
      providesTags: ["SalaryComponent"],
    }),
    createSalaryComponent: builder.mutation<
      { success: boolean; data: SalaryComponent },
      { workspaceId: string; body: Partial<SalaryComponent> }
    >({
      query: ({ workspaceId, body }) => ({
        url: `/hrms/workspaces/${workspaceId}/salary/components`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["SalaryComponent"],
    }),
    updateSalaryComponent: builder.mutation<
      { success: boolean; data: SalaryComponent },
      { workspaceId: string; id: string; body: Partial<SalaryComponent> }
    >({
      query: ({ workspaceId, id, body }) => ({
        url: `/hrms/workspaces/${workspaceId}/salary/components/${id}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: ["SalaryComponent"],
    }),
    deleteSalaryComponent: builder.mutation<
      { success: boolean },
      { workspaceId: string; id: string }
    >({
      query: ({ workspaceId, id }) => ({
        url: `/hrms/workspaces/${workspaceId}/salary/components/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: ["SalaryComponent"],
    }),

    getSalaryRevisionPolicy: builder.query<
      { success: boolean; data: SalaryRevisionPolicy },
      string
    >({
      query: (workspaceId) => `/hrms/workspaces/${workspaceId}/salary/revision-policy`,
      providesTags: ["SalaryRevisionPolicy"],
    }),
    updateSalaryRevisionPolicy: builder.mutation<
      { success: boolean; data: SalaryRevisionPolicy },
      { workspaceId: string; body: Partial<SalaryRevisionPolicy> }
    >({
      query: ({ workspaceId, body }) => ({
        url: `/hrms/workspaces/${workspaceId}/salary/revision-policy`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: ["SalaryRevisionPolicy"],
    }),

    getSalaryRevisions: builder.query<{ success: boolean; data: SalaryRevisionRequest[] }, string>({
      query: (workspaceId) => `/hrms/workspaces/${workspaceId}/salary/revisions`,
      providesTags: ["SalaryRevision"],
    }),
    createSalaryRevision: builder.mutation<
      { success: boolean; data: SalaryRevisionRequest },
      { workspaceId: string; body: Partial<SalaryRevisionRequest> }
    >({
      query: ({ workspaceId, body }) => ({
        url: `/hrms/workspaces/${workspaceId}/salary/revisions`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["SalaryRevision"],
    }),
    decideSalaryRevision: builder.mutation<
      { success: boolean; data: SalaryRevisionRequest },
      { workspaceId: string; id: string; status: "approved" | "rejected" }
    >({
      query: ({ workspaceId, id, status }) => ({
        url: `/hrms/workspaces/${workspaceId}/salary/revisions/${id}/decision`,
        method: "PATCH",
        body: { status },
      }),
      invalidatesTags: ["SalaryRevision"],
    }),

    getSalaryTemplates: builder.query<{ success: boolean; data: SalaryTemplate[] }, string>({
      query: (workspaceId) => `/hrms/workspaces/${workspaceId}/salary/templates`,
      providesTags: ["SalaryTemplate"],
    }),
    createSalaryTemplate: builder.mutation<
      { success: boolean; data: SalaryTemplate },
      { workspaceId: string; body: Partial<SalaryTemplate> }
    >({
      query: ({ workspaceId, body }) => ({
        url: `/hrms/workspaces/${workspaceId}/salary/templates`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["SalaryTemplate"],
    }),
    updateSalaryTemplate: builder.mutation<
      { success: boolean; data: SalaryTemplate },
      { workspaceId: string; id: string; body: Partial<SalaryTemplate> }
    >({
      query: ({ workspaceId, id, body }) => ({
        url: `/hrms/workspaces/${workspaceId}/salary/templates/${id}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: ["SalaryTemplate"],
    }),
    deleteSalaryTemplate: builder.mutation<
      { success: boolean },
      { workspaceId: string; id: string }
    >({
      query: ({ workspaceId, id }) => ({
        url: `/hrms/workspaces/${workspaceId}/salary/templates/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: ["SalaryTemplate"],
    }),

    getPayslipConfig: builder.query<{ success: boolean; data: PayslipConfig }, string>({
      query: (workspaceId) => `/hrms/workspaces/${workspaceId}/salary/payslip-config`,
      providesTags: ["PayslipConfig"],
    }),
    updatePayslipConfig: builder.mutation<
      { success: boolean; data: PayslipConfig },
      { workspaceId: string; body: Partial<PayslipConfig> }
    >({
      query: ({ workspaceId, body }) => ({
        url: `/hrms/workspaces/${workspaceId}/salary/payslip-config`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: ["PayslipConfig"],
    }),
  }),
});

export const {
  useGetSalaryComponentsQuery,
  useCreateSalaryComponentMutation,
  useUpdateSalaryComponentMutation,
  useDeleteSalaryComponentMutation,
  useGetSalaryRevisionPolicyQuery,
  useUpdateSalaryRevisionPolicyMutation,
  useGetSalaryRevisionsQuery,
  useCreateSalaryRevisionMutation,
  useDecideSalaryRevisionMutation,
  useGetSalaryTemplatesQuery,
  useCreateSalaryTemplateMutation,
  useUpdateSalaryTemplateMutation,
  useDeleteSalaryTemplateMutation,
  useGetPayslipConfigQuery,
  useUpdatePayslipConfigMutation,
} = salaryApiSlice;
