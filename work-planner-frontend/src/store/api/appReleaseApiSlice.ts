/**
 * @fileoverview RTK Query API Slice for Mobile App Releases module.
 * @module store/api/appReleaseApiSlice
 */

import { baseApi } from "./baseApi";
import type {
  MobileAppRelease,
  ListAppReleasesParams,
  ListAppReleasesResponse,
  LatestAppReleaseResult,
  CreateAppReleasePayload,
  UpdateAppReleasePayload,
} from "@/types/appRelease";

export const appReleaseApiSlice = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getAppReleases: builder.query<ListAppReleasesResponse, ListAppReleasesParams | void>({
      query: (params) => {
        const qp = new URLSearchParams();
        if (params?.platform && params.platform !== "all") qp.set("platform", params.platform);
        if (params?.channel && params.channel !== "all") qp.set("channel", params.channel);
        if (params?.is_active !== undefined && params.is_active !== "all") {
          qp.set("is_active", String(params.is_active));
        }
        if (params?.search) qp.set("search", params.search);
        if (params?.page) qp.set("page", String(params.page));
        if (params?.limit) qp.set("limit", String(params.limit));
        const qs = qp.toString();
        return `/app-releases${qs ? `?${qs}` : ""}`;
      },
      providesTags: (result) =>
        result?.data
          ? [
              ...result.data.map(({ _id }) => ({ type: "AppRelease" as const, id: _id })),
              { type: "AppRelease", id: "LIST" },
            ]
          : [{ type: "AppRelease", id: "LIST" }],
    }),

    getLatestAppRelease: builder.query<
      LatestAppReleaseResult,
      { platform: "android" | "ios"; channel?: "production" | "beta" | "internal" }
    >({
      query: ({ platform, channel = "production" }) =>
        `/app-releases/latest?platform=${platform}&channel=${channel}`,
      transformResponse: (res: { success: boolean; data: LatestAppReleaseResult }) => res.data,
      providesTags: [{ type: "AppRelease", id: "LATEST" }],
    }),

    createAppRelease: builder.mutation<MobileAppRelease, FormData | CreateAppReleasePayload>({
      query: (body) => ({
        url: "/app-releases",
        method: "POST",
        body,
      }),
      transformResponse: (res: { success: boolean; data: MobileAppRelease }) => res.data,
      invalidatesTags: [
        { type: "AppRelease", id: "LIST" },
        { type: "AppRelease", id: "LATEST" },
      ],
    }),

    updateAppRelease: builder.mutation<
      MobileAppRelease,
      { id: string; body: FormData | UpdateAppReleasePayload }
    >({
      query: ({ id, body }) => ({
        url: `/app-releases/${id}`,
        method: "PUT",
        body,
      }),
      transformResponse: (res: { success: boolean; data: MobileAppRelease }) => res.data,
      invalidatesTags: (_result, _error, { id }) => [
        { type: "AppRelease", id },
        { type: "AppRelease", id: "LIST" },
        { type: "AppRelease", id: "LATEST" },
      ],
    }),

    deleteAppRelease: builder.mutation<{ _id: string; deleted: boolean }, string>({
      query: (id) => ({
        url: `/app-releases/${id}`,
        method: "DELETE",
      }),
      transformResponse: (res: { success: boolean; data: { _id: string; deleted: boolean } }) =>
        res.data,
      invalidatesTags: (_result, _error, id) => [
        { type: "AppRelease", id },
        { type: "AppRelease", id: "LIST" },
        { type: "AppRelease", id: "LATEST" },
      ],
    }),
  }),
});

export const {
  useGetAppReleasesQuery,
  useGetLatestAppReleaseQuery,
  useCreateAppReleaseMutation,
  useUpdateAppReleaseMutation,
  useDeleteAppReleaseMutation,
} = appReleaseApiSlice;
