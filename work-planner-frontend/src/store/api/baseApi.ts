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
import { WORK_PLANNER_SERVICE_URL } from "@/lib/env";

// @ts-expect-error — shared helper accepts RTK fetchBaseQuery without importing RTK in session-auth-client
const rawBaseQuery = createServiceBaseQueryWithAuthProxy(fetchBaseQuery, {
  baseUrl: `${WORK_PLANNER_SERVICE_URL}/api`,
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
  tagTypes: [
    "AuthSession",
    "CompanyInfo",
    "WorkPlan",
    "WorkPlannerStats",
    "WorkPlannerTeam",
    "Expense",
    "TourAdvance",
    "ExpenseSettlement",
    "ExecutiveBalance",
    "ExecutivePassbook",
    "Product",
    "Party",
    "Lead",
    "PowerFacility",
    "PowerEnquiry",
    "Notifications",
    "WorkPlanDraft",
    "SeniorRemarks",
    "UserNotes",
    "HelpDesk",
    "UserEmailPreferences",
    "EmployeeAttendance",
    "AppRelease",
  ],
  endpoints: () => ({}),
});
