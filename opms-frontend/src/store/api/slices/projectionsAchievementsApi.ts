import { medicaApi } from "../baseApi";
import { unwrapEnvelope, type ApiEnvelope } from "../unwrap";
import type {
  PartyReportRow,
  MonthColumn,
  ProductGroupColumn,
  ReportSummary,
} from "@/components/portal/shared/reports/types/projectionsAchievements.types";
import type { Party3DProjectionMatrix } from "@/components/portal/shared/reports/types/projectionsPlanner.types";
import type {
  RepPerformanceRow,
  Rep3DProjectionMatrix,
} from "@/components/portal/shared/reports/types/repReports.types";

export interface PartyPerformanceApiResponse {
  financialYear: string;
  activeMonthKey: string;
  months: MonthColumn[];
  productGroups: ProductGroupColumn[];
  rows: PartyReportRow[];
  summary?: ReportSummary;
}

export interface PartyProjectionsApiResponse {
  financialYear: string;
  productGroups: ProductGroupColumn[];
  matrices: Party3DProjectionMatrix[];
  summary?: ReportSummary;
}

export interface RepPerformanceApiResponse {
  financialYear: string;
  activeMonthKey: string;
  months: MonthColumn[];
  productGroups: ProductGroupColumn[];
  rows: RepPerformanceRow[];
  summary?: ReportSummary;
}

export interface RepProjectionsApiResponse {
  financialYear: string;
  productGroups: ProductGroupColumn[];
  matrices: Rep3DProjectionMatrix[];
  summary?: ReportSummary;
}

export interface UpdateProjectionCellPayload {
  financialYear?: string;
  partyId?: string;
  repId?: string;
  monthKey: string;
  productGroupId: string;
  quantity: number;
  value: number;
}

export const projectionsAchievementsApi = medicaApi.injectEndpoints({
  endpoints: (build) => ({
    // Sheet 1: Party Performance
    getPartyPerformanceReport: build.query<
      PartyPerformanceApiResponse,
      { financialYear?: string; city?: string; salesPersonId?: string; activeMonth?: string; search?: string; isFeatured?: string }
    >({
      query: (params) => ({
        url: "reports/projections-and-achievements/party-performance",
        params: {
          financial_year: params.financialYear,
          city: params.city && params.city !== "all" ? params.city : undefined,
          sales_person_id: params.salesPersonId && params.salesPersonId !== "all" ? params.salesPersonId : undefined,
          active_month: params.activeMonth,
          search: params.search || undefined,
          is_featured: params.isFeatured && params.isFeatured !== "all" ? params.isFeatured : undefined,
        },
      }),
      transformResponse: (raw: ApiEnvelope<PartyPerformanceApiResponse>) =>
        unwrapEnvelope(raw),
      providesTags: [{ type: "ProjectionsAchievements", id: "PARTY_PERFORMANCE" }],
    }),

    // Sheet 2: Party Projections Planner
    getPartyProjectionsMatrix: build.query<
      PartyProjectionsApiResponse,
      { financialYear?: string; city?: string; search?: string; isFeatured?: string }
    >({
      query: (params) => ({
        url: "reports/projections-and-achievements/party-projections",
        params: {
          financial_year: params.financialYear,
          city: params.city && params.city !== "all" ? params.city : undefined,
          search: params.search || undefined,
          is_featured: params.isFeatured && params.isFeatured !== "all" ? params.isFeatured : undefined,
        },
      }),
      transformResponse: (raw: ApiEnvelope<PartyProjectionsApiResponse>) =>
        unwrapEnvelope(raw),
      providesTags: [{ type: "ProjectionsAchievements", id: "PARTY_PROJECTIONS" }],
    }),

    // Sheet 2 mutation: Update Party Cell
    updatePartyProjectionCell: build.mutation<
      unknown,
      UpdateProjectionCellPayload
    >({
      query: (body) => ({
        url: "reports/projections-and-achievements/party-projections/cell",
        method: "PUT",
        body,
      }),
      invalidatesTags: [
        { type: "ProjectionsAchievements", id: "PARTY_PROJECTIONS" },
        { type: "ProjectionsAchievements", id: "PARTY_PERFORMANCE" },
      ],
    }),

    // Sheet 3: Sales Rep Performance
    getRepPerformanceReport: build.query<
      RepPerformanceApiResponse,
      { financialYear?: string; search?: string; activeMonth?: string }
    >({
      query: (params) => ({
        url: "reports/projections-and-achievements/rep-performance",
        params: {
          financial_year: params.financialYear,
          search: params.search || undefined,
          active_month: params.activeMonth,
        },
      }),
      transformResponse: (raw: ApiEnvelope<RepPerformanceApiResponse>) =>
        unwrapEnvelope(raw),
      providesTags: [{ type: "ProjectionsAchievements", id: "REP_PERFORMANCE" }],
    }),

    // Sheet 4: Sales Rep Projections Planner
    getRepProjectionsMatrix: build.query<
      RepProjectionsApiResponse,
      { financialYear?: string; search?: string }
    >({
      query: (params) => ({
        url: "reports/projections-and-achievements/rep-projections",
        params: {
          financial_year: params.financialYear,
          search: params.search || undefined,
        },
      }),
      transformResponse: (raw: ApiEnvelope<RepProjectionsApiResponse>) =>
        unwrapEnvelope(raw),
      providesTags: [{ type: "ProjectionsAchievements", id: "REP_PROJECTIONS" }],
    }),

    // Sheet 4 mutation: Update Rep Cell
    updateRepProjectionCell: build.mutation<
      unknown,
      UpdateProjectionCellPayload
    >({
      query: (body) => ({
        url: "reports/projections-and-achievements/rep-projections/cell",
        method: "PUT",
        body,
      }),
      invalidatesTags: [
        { type: "ProjectionsAchievements", id: "REP_PROJECTIONS" },
        { type: "ProjectionsAchievements", id: "REP_PERFORMANCE" },
      ],
    }),
  }),
});

export const {
  useGetPartyPerformanceReportQuery,
  useGetPartyProjectionsMatrixQuery,
  useUpdatePartyProjectionCellMutation,
  useGetRepPerformanceReportQuery,
  useGetRepProjectionsMatrixQuery,
  useUpdateRepProjectionCellMutation,
} = projectionsAchievementsApi;
