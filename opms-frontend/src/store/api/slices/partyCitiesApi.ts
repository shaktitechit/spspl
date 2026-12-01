import { medicaApi } from "../baseApi";
import { unwrapEnvelope, type ApiEnvelope } from "../unwrap";
import type { PartyStateRecord } from "./partyStatesApi";
import type { PartyDistrictRecord } from "./partyDistrictsApi";
import type { GeoBulkCreateResult, GeoBulkDeleteResult } from "./partyGeoBulkTypes";

export type PartyCityBulkInput = {
  name: string;
  state?: string;
  district?: string | null;
  country?: string;
  locality_type?: "city" | "town" | "other";
  description?: string;
  is_active?: boolean;
};

export type PartyCityRecord = {
  _id: string;
  name: string;
  state: string | PartyStateRecord;
  district?: string | PartyDistrictRecord | null;
  locality_type?: "city" | "town" | "other";
  description?: string;
  is_active: boolean;
  createdAt?: string;
  updatedAt?: string;
};

export const partyCitiesApi = medicaApi.injectEndpoints({
  endpoints: (build) => ({
    listPartyCities: build.query<
      { data: PartyCityRecord[]; total: number; page: number; limit: number; pages: number },
      Record<string, string | number | undefined> | void
    >({
      query: (params) => ({
        url: "party-cities",
        params: params ?? {},
      }),
      transformResponse: (raw: ApiEnvelope<any>) => unwrapEnvelope(raw),
      providesTags: [{ type: "PartyCities", id: "LIST" }],
    }),
    getPartyCity: build.query<PartyCityRecord, string>({
      query: (id) => `party-cities/${id}`,
      transformResponse: (raw: ApiEnvelope<PartyCityRecord>) =>
        unwrapEnvelope(raw) as PartyCityRecord,
      providesTags: (_r, _e, id) => [{ type: "PartyCities", id }],
    }),
    createPartyCity: build.mutation<
      PartyCityRecord,
      Partial<Omit<PartyCityRecord, "state" | "district">> & {
        state: string;
        district?: string | null;
      }
    >({
      query: (body) => ({ url: "party-cities", method: "POST", body }),
      transformResponse: (raw: ApiEnvelope<PartyCityRecord>) =>
        unwrapEnvelope(raw) as PartyCityRecord,
      invalidatesTags: [{ type: "PartyCities", id: "LIST" }],
    }),
    patchPartyCity: build.mutation<
      PartyCityRecord,
      {
        id: string;
        patch: Partial<Omit<PartyCityRecord, "state" | "district">> & {
          state?: string;
          district?: string | null;
        };
      }
    >({
      query: ({ id, patch }) => ({
        url: `party-cities/${id}`,
        method: "PATCH",
        body: patch,
      }),
      transformResponse: (raw: ApiEnvelope<PartyCityRecord>) =>
        unwrapEnvelope(raw) as PartyCityRecord,
      invalidatesTags: (_r, _e, arg) => [
        "PartyCities",
        { type: "PartyCities", id: arg.id },
        { type: "PartyCities", id: "LIST" },
      ],
    }),
    deletePartyCity: build.mutation<{ success: boolean }, string>({
      query: (id) => ({ url: `party-cities/${id}`, method: "DELETE" }),
      transformResponse: (raw: ApiEnvelope<any>) => unwrapEnvelope(raw),
      invalidatesTags: (_r, _e, id) => [
        "PartyCities",
        { type: "PartyCities", id },
        { type: "PartyCities", id: "LIST" },
        "Parties",
      ],
    }),
    bulkCreatePartyCities: build.mutation<
      GeoBulkCreateResult<PartyCityRecord>,
      PartyCityBulkInput[]
    >({
      query: (body) => ({ url: "party-cities/bulk", method: "POST", body }),
      transformResponse: (raw: ApiEnvelope<GeoBulkCreateResult<PartyCityRecord>>) =>
        unwrapEnvelope(raw) as GeoBulkCreateResult<PartyCityRecord>,
      invalidatesTags: ["PartyCities", { type: "PartyCities", id: "LIST" }],
    }),
    bulkDeletePartyCities: build.mutation<GeoBulkDeleteResult, string[]>({
      query: (ids) => ({
        url: "party-cities/bulk-delete",
        method: "POST",
        body: { ids },
      }),
      transformResponse: (raw: ApiEnvelope<GeoBulkDeleteResult>) =>
        unwrapEnvelope(raw) as GeoBulkDeleteResult,
      invalidatesTags: ["PartyCities", { type: "PartyCities", id: "LIST" }, "Parties"],
    }),
  }),
});

export const {
  useListPartyCitiesQuery,
  useLazyListPartyCitiesQuery,
  useGetPartyCityQuery,
  useCreatePartyCityMutation,
  usePatchPartyCityMutation,
  useDeletePartyCityMutation,
  useBulkCreatePartyCitiesMutation,
  useBulkDeletePartyCitiesMutation,
} = partyCitiesApi;
