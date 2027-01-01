import {
  createApi,
  fetchBaseQuery,
  type BaseQueryFn,
  type FetchArgs,
  type FetchBaseQueryError,
} from "@reduxjs/toolkit/query/react";
import { createBaseQueryWithAuth } from "@session-auth/createBaseQueryWithAuth";
import { createServiceBaseQueryWithAuthProxy } from "@session-auth/createServiceBaseQueryWithAuthProxy";
import { API_BASE } from "@/utils/apiHelpers";
import {
  ensureFreshAccessToken,
  invalidateLocalSession,
  readSessionFromStorage,
  refreshAccessToken,
  refreshAccessTokenDetailed,
} from "@/utils/authStorage";
const apiRoot = API_BASE.replace(/\/+$/, "");

// @ts-expect-error — shared helper accepts RTK fetchBaseQuery without importing RTK in session-auth-client
const rawBaseQuery = createServiceBaseQueryWithAuthProxy(fetchBaseQuery, {
  baseUrl: apiRoot.endsWith("/api") ? apiRoot : `${apiRoot}/api`,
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
  tagTypes: ["AuthSession", "CompanyInfo", "Branch", "User", "Portal", "Department", "Role", "Notifications"],
  endpoints: () => ({}),
});
