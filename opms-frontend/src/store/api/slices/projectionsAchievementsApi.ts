import { medicaApi } from "../baseApi";
import { unwrapEnvelope, type ApiEnvelope } from "../unwrap";
import type {
  PartyReportRow,
  MonthColumn,
  ProductGroupColumn,
  EligibleProjectionProductGroup,
  ReportSummary,
  ProjectionMode,
  ProjectionDataType,
  ProjectionGstMode,
  SalesAttributionMode,
  ReportDateFilterMeta,
} from "@/components/portal/shared/reports/types/projectionsAchievements.types";
import type {
  Party3DProjectionMatrix,
  EligibleProjectionParty,
} from "@/components/portal/shared/reports/types/projectionsPlanner.types";
import type {
  RepPerformanceRow,
  Rep3DProjectionMatrix,
  EligibleRepUser,
} from "@/components/portal/shared/reports/types/repReports.types";

export interface PartyPerformanceApiResponse {
  financialYear: string;
  projectionMode: ProjectionMode;
  dataType: ProjectionDataType;
  gstMode: ProjectionGstMode;
  attributionMode?: SalesAttributionMode;
  dateFilter?: ReportDateFilterMeta;
  activeMonthKey: string;
  months: MonthColumn[];
  productGroups: ProductGroupColumn[];
  rows: PartyReportRow[];
  summary?: ReportSummary;
}

export interface PartyProjectionsApiResponse {
  financialYear: string;
  projectionMode: ProjectionMode;
  dataType: ProjectionDataType;
  gstMode: ProjectionGstMode;
  productGroups: ProductGroupColumn[];
  matrices: Party3DProjectionMatrix[];
  summary?: ReportSummary;
}

export interface RepPerformanceApiResponse {
  financialYear: string;
  projectionMode: ProjectionMode;
  dataType: ProjectionDataType;
  gstMode: ProjectionGstMode;
  attributionMode?: SalesAttributionMode;
  dateFilter?: ReportDateFilterMeta;
  activeMonthKey: string;
  months: MonthColumn[];
  productGroups: ProductGroupColumn[];
  rows: RepPerformanceRow[];
  summary?: ReportSummary;
}

export interface RepProjectionsApiResponse {
  financialYear: string;
  projectionMode: ProjectionMode;
  dataType: ProjectionDataType;
  gstMode: ProjectionGstMode;
  productGroups: ProductGroupColumn[];
  matrices: Rep3DProjectionMatrix[];
  summary?: ReportSummary;
}

export interface EligibleProjectionPartiesApiResponse {
  financialYear: string;
  parties: EligibleProjectionParty[];
}

export interface AddPartyProjectionPartiesPayload {
  financialYear: string;
  partyIds: string[];
}

export interface RemovePartyProjectionPartyPayload {
  financialYear: string;
  partyId: string;
}

export interface EligibleRepUsersApiResponse {
  financialYear: string;
  users: EligibleRepUser[];
}

export interface AddRepProjectionUsersPayload {
  financialYear: string;
  userIds: string[];
}

export interface RemoveRepProjectionUserPayload {
  financialYear: string;
  repId: string;
}

export interface EligibleProjectionProductGroupsApiResponse {
  financialYear: string;
  scope: "party" | "rep";
  productGroups: EligibleProjectionProductGroup[];
}

export interface AddProjectionProductGroupsPayload {
  financialYear: string;
  productGroupIds: string[];
}

export interface RemoveProjectionProductGroupPayload {
  financialYear: string;
  productGroupId: string;
}

export interface UpdateProjectionConfigPayload {
  financialYear: string;
  projectionMode?: ProjectionMode;
  dataType?: ProjectionDataType;
  gstMode?: ProjectionGstMode;
}

export interface UpdateProjectionConfigResponse {
  financialYear: string;
  scope: "party" | "rep";
  projectionMode: ProjectionMode;
  dataType: ProjectionDataType;
  gstMode: ProjectionGstMode;
}

export interface ProjectionBlockCellUpdate {
  monthKey: string;
  productGroupId: string;
  quantity?: number;
  value?: number;
}

export interface UpdatePartyProjectionBlockPayload {
  financialYear: string;
  partyId: string;
  projectionMode: ProjectionMode;
  cells: ProjectionBlockCellUpdate[];
}

export interface UpdateRepProjectionBlockPayload {
  financialYear: string;
  repId: string;
  projectionMode: ProjectionMode;
  cells: ProjectionBlockCellUpdate[];
}

export interface UpdateProjectionCellPayload {
  financialYear?: string;
  partyId?: string;
  repId?: string;
  monthKey: string;
  productGroupId: string;
  quantity?: number;
  value?: number;
}

export const projectionsAchievementsApi = medicaApi.injectEndpoints({
  endpoints: (build) => ({
    // Sheet 1: Party Performance
    getPartyPerformanceReport: build.query<
      PartyPerformanceApiResponse,
      {
        financialYear?: string;
        city?: string;
        salesPersonId?: string;
        activeMonth?: string;
        search?: string;
        dateFrom?: string;
        dateTo?: string;
        attributionMode?: SalesAttributionMode;
      }
    >({
      query: (params) => ({
        url: "reports/projections-and-achievements/party-performance",
        params: {
          financial_year: params.financialYear,
          city: params.city && params.city !== "all" ? params.city : undefined,
          sales_person_id:
            params.salesPersonId && params.salesPersonId !== "all"
              ? params.salesPersonId
              : undefined,
          active_month: params.activeMonth,
          search: params.search || undefined,
          date_from: params.dateFrom || undefined,
          date_to: params.dateTo || undefined,
          attribution_mode: params.attributionMode || undefined,
        },
      }),
      transformResponse: (raw: ApiEnvelope<PartyPerformanceApiResponse>) =>
        unwrapEnvelope(raw),
      providesTags: [{ type: "ProjectionsAchievements", id: "PARTY_PERFORMANCE" }],
    }),

    // Sheet 2: Party Projections Planner
    getPartyProjectionsMatrix: build.query<
      PartyProjectionsApiResponse,
      { financialYear?: string; city?: string; search?: string }
    >({
      query: (params) => ({
        url: "reports/projections-and-achievements/party-projections",
        params: {
          financial_year: params.financialYear,
          city: params.city && params.city !== "all" ? params.city : undefined,
          search: params.search || undefined,
        },
      }),
      transformResponse: (raw: ApiEnvelope<PartyProjectionsApiResponse>) =>
        unwrapEnvelope(raw),
      providesTags: [{ type: "ProjectionsAchievements", id: "PARTY_PROJECTIONS" }],
    }),

    // Sheet 2 query: Eligible Active Parties to Add for a given FY
    getEligibleProjectionParties: build.query<
      EligibleProjectionPartiesApiResponse,
      { financialYear?: string; city?: string; search?: string }
    >({
      query: (params) => ({
        url: "reports/projections-and-achievements/party-projections/eligible-parties",
        params: {
          financial_year: params.financialYear,
          city: params.city && params.city !== "all" ? params.city : undefined,
          search: params.search || undefined,
        },
      }),
      transformResponse: (raw: ApiEnvelope<EligibleProjectionPartiesApiResponse>) =>
        unwrapEnvelope(raw),
      providesTags: [{ type: "ProjectionsAchievements", id: "PARTY_ELIGIBLE_PARTIES" }],
    }),

    // Sheet 2 mutation: Add Parties to Party Projections & Performance
    addPartyProjectionParties: build.mutation<
      {
        ok: boolean;
        financialYear: string;
        addedCount: number;
        restoredCount: number;
        skippedCount: number;
      },
      AddPartyProjectionPartiesPayload
    >({
      query: (body) => ({
        url: "reports/projections-and-achievements/party-projections/parties",
        method: "POST",
        body,
      }),
      invalidatesTags: [
        { type: "ProjectionsAchievements", id: "PARTY_PROJECTIONS" },
        { type: "ProjectionsAchievements", id: "PARTY_PERFORMANCE" },
        { type: "ProjectionsAchievements", id: "PARTY_ELIGIBLE_PARTIES" },
      ],
    }),

    // Sheet 2 mutation: Remove Party from Party Projections & Performance
    removePartyProjectionParty: build.mutation<
      { ok: boolean; financialYear: string; partyId: string },
      RemovePartyProjectionPartyPayload
    >({
      query: ({ partyId, financialYear }) => ({
        url: `reports/projections-and-achievements/party-projections/parties/${partyId}`,
        method: "DELETE",
        params: { financial_year: financialYear },
      }),
      invalidatesTags: [
        { type: "ProjectionsAchievements", id: "PARTY_PROJECTIONS" },
        { type: "ProjectionsAchievements", id: "PARTY_PERFORMANCE" },
        { type: "ProjectionsAchievements", id: "PARTY_ELIGIBLE_PARTIES" },
      ],
    }),

    // Sheet 2 query: Eligible Product Groups for Party Projections (horizontal columns)
    getEligiblePartyProductGroups: build.query<
      EligibleProjectionProductGroupsApiResponse,
      { financialYear?: string; search?: string }
    >({
      query: (params) => ({
        url: "reports/projections-and-achievements/party-projections/eligible-product-groups",
        params: {
          financial_year: params.financialYear,
          search: params.search || undefined,
        },
      }),
      transformResponse: (raw: ApiEnvelope<EligibleProjectionProductGroupsApiResponse>) =>
        unwrapEnvelope(raw),
      providesTags: [{ type: "ProjectionsAchievements", id: "PARTY_ELIGIBLE_PGS" }],
    }),

    // Sheet 2 mutation: Add Product Groups horizontally to Party Projections & Performance
    addPartyProjectionProductGroups: build.mutation<
      {
        ok: boolean;
        financialYear: string;
        scope: "party";
        addedCount: number;
        skippedCount: number;
      },
      AddProjectionProductGroupsPayload
    >({
      query: (body) => ({
        url: "reports/projections-and-achievements/party-projections/product-groups",
        method: "POST",
        body,
      }),
      invalidatesTags: [
        { type: "ProjectionsAchievements", id: "PARTY_PROJECTIONS" },
        { type: "ProjectionsAchievements", id: "PARTY_PERFORMANCE" },
        { type: "ProjectionsAchievements", id: "PARTY_ELIGIBLE_PGS" },
      ],
    }),

    // Sheet 2 mutation: Remove Product Group column from Party Projections & Performance
    removePartyProjectionProductGroup: build.mutation<
      { ok: boolean; financialYear: string; scope: "party"; productGroupId: string },
      RemoveProjectionProductGroupPayload
    >({
      query: ({ productGroupId, financialYear }) => ({
        url: `reports/projections-and-achievements/party-projections/product-groups/${productGroupId}`,
        method: "DELETE",
        params: { financial_year: financialYear },
      }),
      invalidatesTags: [
        { type: "ProjectionsAchievements", id: "PARTY_PROJECTIONS" },
        { type: "ProjectionsAchievements", id: "PARTY_PERFORMANCE" },
        { type: "ProjectionsAchievements", id: "PARTY_ELIGIBLE_PGS" },
      ],
    }),

    // Sheet 2 mutation: Update Party Projection Mode Config
    updatePartyProjectionConfig: build.mutation<
      UpdateProjectionConfigResponse,
      UpdateProjectionConfigPayload
    >({
      query: (body) => ({
        url: "reports/projections-and-achievements/party-projections/config",
        method: "PUT",
        body,
      }),
      transformResponse: (raw: ApiEnvelope<UpdateProjectionConfigResponse>) =>
        unwrapEnvelope(raw),
      invalidatesTags: [
        { type: "ProjectionsAchievements", id: "PARTY_PROJECTIONS" },
        { type: "ProjectionsAchievements", id: "PARTY_PERFORMANCE" },
      ],
    }),

    // Sheet 2 mutation: Update Party Block (atomic 12-month × PG save for 1 party)
    updatePartyProjectionBlock: build.mutation<
      unknown,
      UpdatePartyProjectionBlockPayload
    >({
      query: (body) => ({
        url: "reports/projections-and-achievements/party-projections/block",
        method: "PUT",
        body,
      }),
      invalidatesTags: [
        { type: "ProjectionsAchievements", id: "PARTY_PROJECTIONS" },
        { type: "ProjectionsAchievements", id: "PARTY_PERFORMANCE" },
      ],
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
      {
        financialYear?: string;
        search?: string;
        activeMonth?: string;
        dateFrom?: string;
        dateTo?: string;
        attributionMode?: SalesAttributionMode;
      }
    >({
      query: (params) => ({
        url: "reports/projections-and-achievements/rep-performance",
        params: {
          financial_year: params.financialYear,
          search: params.search || undefined,
          active_month: params.activeMonth,
          date_from: params.dateFrom || undefined,
          date_to: params.dateTo || undefined,
          attribution_mode: params.attributionMode || undefined,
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

    // Sheet 4 query: Eligible Active Users to Add for a given FY
    getEligibleRepUsers: build.query<
      EligibleRepUsersApiResponse,
      { financialYear?: string; search?: string; department?: string }
    >({
      query: (params) => ({
        url: "reports/projections-and-achievements/rep-projections/eligible-users",
        params: {
          financial_year: params.financialYear,
          search: params.search || undefined,
          department:
            params.department && params.department !== "all"
              ? params.department
              : undefined,
        },
      }),
      transformResponse: (raw: ApiEnvelope<EligibleRepUsersApiResponse>) =>
        unwrapEnvelope(raw),
      providesTags: [{ type: "ProjectionsAchievements", id: "REP_ELIGIBLE_USERS" }],
    }),

    // Sheet 4 mutation: Add Users to Sales Rep Projections & Performance
    addRepProjectionUsers: build.mutation<
      {
        ok: boolean;
        financialYear: string;
        addedCount: number;
        restoredCount: number;
        skippedCount: number;
      },
      AddRepProjectionUsersPayload
    >({
      query: (body) => ({
        url: "reports/projections-and-achievements/rep-projections/users",
        method: "POST",
        body,
      }),
      invalidatesTags: [
        { type: "ProjectionsAchievements", id: "REP_PROJECTIONS" },
        { type: "ProjectionsAchievements", id: "REP_PERFORMANCE" },
        { type: "ProjectionsAchievements", id: "REP_ELIGIBLE_USERS" },
      ],
    }),

    // Sheet 4 mutation: Remove User from Sales Rep Projections & Performance
    removeRepProjectionUser: build.mutation<
      { ok: boolean; financialYear: string; repId: string },
      RemoveRepProjectionUserPayload
    >({
      query: ({ repId, financialYear }) => ({
        url: `reports/projections-and-achievements/rep-projections/users/${repId}`,
        method: "DELETE",
        params: { financial_year: financialYear },
      }),
      invalidatesTags: [
        { type: "ProjectionsAchievements", id: "REP_PROJECTIONS" },
        { type: "ProjectionsAchievements", id: "REP_PERFORMANCE" },
        { type: "ProjectionsAchievements", id: "REP_ELIGIBLE_USERS" },
      ],
    }),

    // Sheet 4 query: Eligible Product Groups for Sales Rep Projections (horizontal columns)
    getEligibleRepProductGroups: build.query<
      EligibleProjectionProductGroupsApiResponse,
      { financialYear?: string; search?: string }
    >({
      query: (params) => ({
        url: "reports/projections-and-achievements/rep-projections/eligible-product-groups",
        params: {
          financial_year: params.financialYear,
          search: params.search || undefined,
        },
      }),
      transformResponse: (raw: ApiEnvelope<EligibleProjectionProductGroupsApiResponse>) =>
        unwrapEnvelope(raw),
      providesTags: [{ type: "ProjectionsAchievements", id: "REP_ELIGIBLE_PGS" }],
    }),

    // Sheet 4 mutation: Add Product Groups horizontally to Sales Rep Projections & Performance
    addRepProjectionProductGroups: build.mutation<
      {
        ok: boolean;
        financialYear: string;
        scope: "rep";
        addedCount: number;
        skippedCount: number;
      },
      AddProjectionProductGroupsPayload
    >({
      query: (body) => ({
        url: "reports/projections-and-achievements/rep-projections/product-groups",
        method: "POST",
        body,
      }),
      invalidatesTags: [
        { type: "ProjectionsAchievements", id: "REP_PROJECTIONS" },
        { type: "ProjectionsAchievements", id: "REP_PERFORMANCE" },
        { type: "ProjectionsAchievements", id: "REP_ELIGIBLE_PGS" },
      ],
    }),

    // Sheet 4 mutation: Remove Product Group column from Sales Rep Projections & Performance
    removeRepProjectionProductGroup: build.mutation<
      { ok: boolean; financialYear: string; scope: "rep"; productGroupId: string },
      RemoveProjectionProductGroupPayload
    >({
      query: ({ productGroupId, financialYear }) => ({
        url: `reports/projections-and-achievements/rep-projections/product-groups/${productGroupId}`,
        method: "DELETE",
        params: { financial_year: financialYear },
      }),
      invalidatesTags: [
        { type: "ProjectionsAchievements", id: "REP_PROJECTIONS" },
        { type: "ProjectionsAchievements", id: "REP_PERFORMANCE" },
        { type: "ProjectionsAchievements", id: "REP_ELIGIBLE_PGS" },
      ],
    }),

    // Sheet 4 mutation: Update Sales Rep Projection Mode Config
    updateRepProjectionConfig: build.mutation<
      UpdateProjectionConfigResponse,
      UpdateProjectionConfigPayload
    >({
      query: (body) => ({
        url: "reports/projections-and-achievements/rep-projections/config",
        method: "PUT",
        body,
      }),
      transformResponse: (raw: ApiEnvelope<UpdateProjectionConfigResponse>) =>
        unwrapEnvelope(raw),
      invalidatesTags: [
        { type: "ProjectionsAchievements", id: "REP_PROJECTIONS" },
        { type: "ProjectionsAchievements", id: "REP_PERFORMANCE" },
      ],
    }),

    // Sheet 4 mutation: Update Sales Rep Block (atomic 12-month × PG save for 1 rep)
    updateRepProjectionBlock: build.mutation<
      unknown,
      UpdateRepProjectionBlockPayload
    >({
      query: (body) => ({
        url: "reports/projections-and-achievements/rep-projections/block",
        method: "PUT",
        body,
      }),
      invalidatesTags: [
        { type: "ProjectionsAchievements", id: "REP_PROJECTIONS" },
        { type: "ProjectionsAchievements", id: "REP_PERFORMANCE" },
      ],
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
  useGetEligibleProjectionPartiesQuery,
  useAddPartyProjectionPartiesMutation,
  useRemovePartyProjectionPartyMutation,
  useGetEligiblePartyProductGroupsQuery,
  useAddPartyProjectionProductGroupsMutation,
  useRemovePartyProjectionProductGroupMutation,
  useUpdatePartyProjectionConfigMutation,
  useUpdatePartyProjectionBlockMutation,
  useUpdatePartyProjectionCellMutation,
  useGetRepPerformanceReportQuery,
  useGetRepProjectionsMatrixQuery,
  useGetEligibleRepUsersQuery,
  useAddRepProjectionUsersMutation,
  useRemoveRepProjectionUserMutation,
  useGetEligibleRepProductGroupsQuery,
  useAddRepProjectionProductGroupsMutation,
  useRemoveRepProjectionProductGroupMutation,
  useUpdateRepProjectionConfigMutation,
  useUpdateRepProjectionBlockMutation,
  useUpdateRepProjectionCellMutation,
} = projectionsAchievementsApi;
