import { baseApi } from "./baseApi";
import type { AuthUser } from "@/types/hrms";

export const hrmsApiSlice = baseApi.injectEndpoints({
  overrideExisting: true,
  endpoints: (builder) => ({
    pingHrms: builder.query<{ success: boolean; service: string; timestamp: string }, void>({
      query: () => "/hrms/ping",
      providesTags: ["HrmsHealth"],
    }),
    getHrmsMe: builder.query<{ success: boolean; data: AuthUser }, void>({
      query: () => "/hrms/me",
      providesTags: ["AuthSession"],
    }),
  }),
});

export const { usePingHrmsQuery, useGetHrmsMeQuery } = hrmsApiSlice;
