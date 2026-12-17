import { baseApi } from "./baseApi";
import type { Workspace, WorkspaceMember, WorkspaceSummary } from "@/types/hrms";

export const workspaceApiSlice = baseApi.injectEndpoints({
  overrideExisting: true,
  endpoints: (builder) => ({
    getWorkspaces: builder.query<{ success: boolean; data: Workspace[] }, { includeArchived?: boolean } | void>({
      query: (params) => ({
        url: "/hrms/workspaces",
        params: params?.includeArchived ? { includeArchived: "true" } : undefined,
      }),
      providesTags: ["Workspace"],
    }),
    getWorkspace: builder.query<{ success: boolean; data: Workspace }, string>({
      query: (workspaceId) => `/hrms/workspaces/${workspaceId}`,
      providesTags: (_res, _err, id) => [{ type: "Workspace", id }],
    }),
    getWorkspaceSummary: builder.query<{ success: boolean; data: WorkspaceSummary }, string>({
      query: (workspaceId) => `/hrms/workspaces/${workspaceId}/summary`,
      providesTags: ["WorkspaceSummary"],
    }),
    createWorkspace: builder.mutation<
      { success: boolean; data: Workspace },
      Partial<Workspace>
    >({
      query: (body) => ({
        url: "/hrms/workspaces",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Workspace"],
    }),
    updateWorkspace: builder.mutation<
      { success: boolean; data: Workspace },
      { workspaceId: string; body: Partial<Workspace> }
    >({
      query: ({ workspaceId, body }) => ({
        url: `/hrms/workspaces/${workspaceId}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: ["Workspace", "WorkspaceSummary"],
    }),
    getWorkspaceMembers: builder.query<{ success: boolean; data: WorkspaceMember[] }, string>({
      query: (workspaceId) => `/hrms/workspaces/${workspaceId}/members`,
      providesTags: ["WorkspaceMember"],
    }),
    upsertWorkspaceMember: builder.mutation<
      { success: boolean; data: WorkspaceMember },
      { workspaceId: string; body: Partial<WorkspaceMember> }
    >({
      query: ({ workspaceId, body }) => ({
        url: `/hrms/workspaces/${workspaceId}/members`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["WorkspaceMember"],
    }),
    removeWorkspaceMember: builder.mutation<
      { success: boolean },
      { workspaceId: string; memberId: string }
    >({
      query: ({ workspaceId, memberId }) => ({
        url: `/hrms/workspaces/${workspaceId}/members/${memberId}`,
        method: "DELETE",
      }),
      invalidatesTags: ["WorkspaceMember"],
    }),
  }),
});

export const {
  useGetWorkspacesQuery,
  useGetWorkspaceQuery,
  useGetWorkspaceSummaryQuery,
  useCreateWorkspaceMutation,
  useUpdateWorkspaceMutation,
  useGetWorkspaceMembersQuery,
  useUpsertWorkspaceMemberMutation,
  useRemoveWorkspaceMemberMutation,
} = workspaceApiSlice;
