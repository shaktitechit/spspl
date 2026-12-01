import { medicaApi } from "../baseApi";
import { unwrapEnvelope, type ApiEnvelope } from "../unwrap";
import type { PartyStateRecord } from "./partyStatesApi";
import type { GeoBulkCreateResult, GeoBulkDeleteResult } from "./partyGeoBulkTypes";

export type PartyDistrictBulkInput = {
  name: string;
  state: string;
  country?: string;
  code?: string;
  description?: string;
  is_active?: boolean;
};

export type PartyDistrictRecord = {
  _id: string;
  name: string;
  state: string | PartyStateRecord;
  code?: string;
  description?: string;
  is_active: boolean;
  createdAt?: string;
  updatedAt?: string;
};

export const partyDistrictsApi = medicaApi.injectEndpoints({
  endpoints: (build) => ({
    listPartyDistricts: build.query<
      { data: PartyDistrictRecord[]; total: number; page: number; limit: number; pages: number },
      Record<string, string | number | undefined> | void
    >({
      query: (params) => ({
        url: "party-districts",
        params: params ?? {},
      }),
      transformResponse: (raw: ApiEnvelope<any>) => unwrapEnvelope(raw),
      providesTags: [{ type: "PartyDistricts", id: "LIST" }],
    }),
    getPartyDistrict: build.query<PartyDistrictRecord, string>({
      query: (id) => `party-districts/${id}`,
      transformResponse: (raw: ApiEnvelope<PartyDistrictRecord>) =>
        unwrapEnvelope(raw) as PartyDistrictRecord,
      providesTags: (_r, _e, id) => [{ type: "PartyDistricts", id }],
    }),
    createPartyDistrict: build.mutation<
      PartyDistrictRecord,
      Partial<PartyDistrictRecord> & { state: string }
    >({
      query: (body) => ({ url: "party-districts", method: "POST", body }),
      transformResponse: (raw: ApiEnvelope<PartyDistrictRecord>) =>
        unwrapEnvelope(raw) as PartyDistrictRecord,
      invalidatesTags: [{ type: "PartyDistricts", id: "LIST" }],
    }),
    patchPartyDistrict: build.mutation<
      PartyDistrictRecord,
      { id: string; patch: Partial<PartyDistrictRecord> & { state?: string } }
    >({
      query: ({ id, patch }) => ({
        url: `party-districts/${id}`,
        method: "PATCH",
        body: patch,
      }),
      transformResponse: (raw: ApiEnvelope<PartyDistrictRecord>) =>
        unwrapEnvelope(raw) as PartyDistrictRecord,
      invalidatesTags: (_r, _e, arg) => [
        "PartyDistricts",
        { type: "PartyDistricts", id: arg.id },
        { type: "PartyDistricts", id: "LIST" },
      ],
    }),
    deletePartyDistrict: build.mutation<{ success: boolean }, string>({
      query: (id) => ({ url: `party-districts/${id}`, method: "DELETE" }),
      transformResponse: (raw: ApiEnvelope<any>) => unwrapEnvelope(raw),
      invalidatesTags: (_r, _e, id) => [
        "PartyDistricts",
        { type: "PartyDistricts", id },
        { type: "PartyDistricts", id: "LIST" },
        "PartyCities",
        "Parties",
      ],
    }),
    bulkCreatePartyDistricts: build.mutation<
      GeoBulkCreateResult<PartyDistrictRecord>,
      PartyDistrictBulkInput[]
    >({
      query: (body) => ({ url: "party-districts/bulk", method: "POST", body }),
      transformResponse: (raw: ApiEnvelope<GeoBulkCreateResult<PartyDistrictRecord>>) =>
        unwrapEnvelope(raw) as GeoBulkCreateResult<PartyDistrictRecord>,
      invalidatesTags: ["PartyDistricts", { type: "PartyDistricts", id: "LIST" }],
    }),
    bulkDeletePartyDistricts: build.mutation<GeoBulkDeleteResult, string[]>({
      query: (ids) => ({
        url: "party-districts/bulk-delete",
        method: "POST",
        body: { ids },
      }),
      transformResponse: (raw: ApiEnvelope<GeoBulkDeleteResult>) =>
        unwrapEnvelope(raw) as GeoBulkDeleteResult,
      invalidatesTags: [
        "PartyDistricts",
        { type: "PartyDistricts", id: "LIST" },
        "PartyCities",
        "Parties",
      ],
    }),
  }),
});

export const {
  useListPartyDistrictsQuery,
  useLazyListPartyDistrictsQuery,
  useGetPartyDistrictQuery,
  useCreatePartyDistrictMutation,
  usePatchPartyDistrictMutation,
  useDeletePartyDistrictMutation,
  useBulkCreatePartyDistrictsMutation,
  useBulkDeletePartyDistrictsMutation,
} = partyDistrictsApi;
