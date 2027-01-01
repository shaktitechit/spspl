import {
  createApi,
  fetchBaseQuery,
  type BaseQueryFn,
  type FetchArgs,
  type FetchBaseQueryError,
} from "@reduxjs/toolkit/query/react";
import { createBaseQueryWithAuth } from "@session-auth/createBaseQueryWithAuth";
import { createServiceBaseQueryWithAuthProxy } from "@session-auth/createServiceBaseQueryWithAuthProxy";
import {
  ensureFreshAccessToken,
  invalidateLocalSession,
  readSessionFromStorage,
  refreshAccessToken,
  refreshAccessTokenDetailed,
} from "@/utils/authStorage";
import { AUTH_SERVICE_URL } from "@/lib/env";

// @ts-expect-error — shared helper accepts RTK fetchBaseQuery without importing RTK in session-auth-client
const rawBaseQuery = createServiceBaseQueryWithAuthProxy(fetchBaseQuery, {
  baseUrl: `${AUTH_SERVICE_URL}/api`,
  credentials: "include",
  prepareHeaders(headers) {
    const session = readSessionFromStorage();
    if (session?.token) {
      headers.set("Authorization", `Bearer ${session.token}`);
    }
    return headers;
  },
}) as BaseQueryFn<string | FetchArgs, unknown, FetchBaseQueryError>;

export { refreshAccessToken };

const baseQueryWithAuth = createBaseQueryWithAuth({
  rawBaseQuery,
  ensureFreshAccessToken,
  refreshAccessTokenDetailed,
  invalidateSession: () => invalidateLocalSession("/"),
}) as BaseQueryFn<string | FetchArgs, unknown, FetchBaseQueryError>;

export const baseApi = createApi({
  reducerPath: "api",
  baseQuery: baseQueryWithAuth,
  tagTypes: ["AuthSession", "Notifications"],
  endpoints: () => ({}),
});

export const medicaApi = baseApi;
