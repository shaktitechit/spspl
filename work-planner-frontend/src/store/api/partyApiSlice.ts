import { baseApi } from "./baseApi";
import { PARTY_SERVICE_URL } from "@/lib/env";
import type {
  PartyCityRecord,
  PartyCountryRecord,
  PartyDistrictRecord,
  PartyListParams,
  PartyListResponse,
  PartyRecord,
  PartyStateRecord,
  PartyShippingAddress,
  ZoneRecord,
  PartyCategoryRecord,
} from "@/types/party";

export type {
  PartyCityRecord,
  PartyCountryRecord,
  PartyDistrictRecord,
  PartyListParams,
  PartyListResponse,
  PartyRecord,
  PartyStateRecord,
  PartyShippingAddress,
  ZoneRecord,
  PartyCategoryRecord,
};

export type PartyDuplicateReason = "gst_exact" | "name_geo" | "name_exact" | "phone_exact";

export type PartyDuplicateMatch = {
  _id: string;
  party_name: string;
  party_type?: string;
  gst_no?: string;
  mobile?: string;
  contact_person?: string;
  state?: string;
  city?: string;
  deletedAt?: string | null;
  matchReasons: PartyDuplicateReason[];
  severity: "block" | "warn" | "deleted";
};

export type PartyDuplicateCheckResult = {
  hasHardBlock: boolean;
  hasDeletedMatch: boolean;
  hasWarning: boolean;
  matches: PartyDuplicateMatch[];
};

export const partyApiSlice = baseApi.injectEndpoints({
  overrideExisting: true,
  endpoints: (builder) => ({
    getParties: builder.query<PartyRecord[], PartyListParams | void>({
      query: (params) => {
        const query = new URLSearchParams();
        if (params) {
          Object.entries(params).forEach(([k, v]) => {
            if (v !== undefined && v !== null && v !== "") query.append(k, String(v));
          });
        }
        const qStr = query.toString();
        const path = qStr ? `parties?${qStr}` : "parties";
        if (PARTY_SERVICE_URL && /^https?:\/\//i.test(PARTY_SERVICE_URL)) {
          return `${PARTY_SERVICE_URL.replace(/\/$/, "")}/api/${path}`;
        }
        return path;
      },
      transformResponse: (res: any) => {
        const rawData = res?.data ?? res;
        if (Array.isArray(rawData)) return rawData;
        if (rawData?.items && Array.isArray(rawData.items)) return rawData.items;
        if (rawData?.data && Array.isArray(rawData.data)) return rawData.data;
        return [];
      },
      providesTags: (result) =>
        result
          ? [
              ...result.map(({ _id, id }) => ({ type: "Party" as const, id: _id || id })),
              { type: "Party", id: "LIST" },
            ]
          : [{ type: "Party", id: "LIST" }],
    }),
    getPartyById: builder.query<PartyRecord, string>({
      query: (id) => {
        if (PARTY_SERVICE_URL && /^https?:\/\//i.test(PARTY_SERVICE_URL)) {
          return `${PARTY_SERVICE_URL.replace(/\/$/, "")}/api/parties/${id}`;
        }
        return `parties/${id}`;
      },
      transformResponse: (res: any) => res?.data ?? res,
      providesTags: (_result, _error, id) => [{ type: "Party", id }],
    }),
    getPartyCountries: builder.query<PartyCountryRecord[], { limit?: number; status?: string } | void>({
      query: (params) => {
        const query = new URLSearchParams();
        query.append("limit", String(params?.limit ?? 500));
        query.append("status", params?.status ?? "active");
        const path = `party-countries?${query.toString()}`;
        if (PARTY_SERVICE_URL && /^https?:\/\//i.test(PARTY_SERVICE_URL)) {
          return `${PARTY_SERVICE_URL.replace(/\/$/, "")}/api/${path}`;
        }
        return path;
      },
      transformResponse: (res: any) => {
        const raw = res?.data ?? res;
        if (Array.isArray(raw)) return raw;
        if (Array.isArray(raw?.data)) return raw.data;
        if (Array.isArray(raw?.items)) return raw.items;
        return [];
      },
      providesTags: ["Party" as const],
    }),
    getPartyStates: builder.query<
      PartyStateRecord[],
      { country_id?: string; limit?: number; status?: string } | void
    >({
      query: (params) => {
        const query = new URLSearchParams();
        if (params?.country_id) query.append("country_id", params.country_id);
        query.append("limit", String(params?.limit ?? 1000));
        query.append("status", params?.status ?? "active");
        const path = `party-states?${query.toString()}`;
        if (PARTY_SERVICE_URL && /^https?:\/\//i.test(PARTY_SERVICE_URL)) {
          return `${PARTY_SERVICE_URL.replace(/\/$/, "")}/api/${path}`;
        }
        return path;
      },
      transformResponse: (res: any) => {
        const raw = res?.data ?? res;
        if (Array.isArray(raw)) return raw;
        if (Array.isArray(raw?.data)) return raw.data;
        if (Array.isArray(raw?.items)) return raw.items;
        return [];
      },
      providesTags: ["Party" as const],
    }),
    getPartyDistricts: builder.query<
      PartyDistrictRecord[],
      { state_id?: string; country_id?: string; limit?: number; status?: string } | void
    >({
      query: (params) => {
        const query = new URLSearchParams();
        if (params?.state_id) query.append("state_id", params.state_id);
        if (params?.country_id) query.append("country_id", params.country_id);
        query.append("limit", String(params?.limit ?? 1000));
        query.append("status", params?.status ?? "active");
        const path = `party-districts?${query.toString()}`;
        if (PARTY_SERVICE_URL && /^https?:\/\//i.test(PARTY_SERVICE_URL)) {
          return `${PARTY_SERVICE_URL.replace(/\/$/, "")}/api/${path}`;
        }
        return path;
      },
      transformResponse: (res: any) => {
        const raw = res?.data ?? res;
        if (Array.isArray(raw)) return raw;
        if (Array.isArray(raw?.data)) return raw.data;
        if (Array.isArray(raw?.items)) return raw.items;
        return [];
      },
      providesTags: ["Party" as const],
    }),
    getPartyCities: builder.query<
      PartyCityRecord[],
      { state_id?: string; district_id?: string; country_id?: string; limit?: number; status?: string } | void
    >({
      query: (params) => {
        const query = new URLSearchParams();
        if (params?.state_id) query.append("state_id", params.state_id);
        if (params?.district_id) query.append("district_id", params.district_id);
        if (params?.country_id) query.append("country_id", params.country_id);
        query.append("limit", String(params?.limit ?? 5000));
        query.append("status", params?.status ?? "active");
        const path = `party-cities?${query.toString()}`;
        if (PARTY_SERVICE_URL && /^https?:\/\//i.test(PARTY_SERVICE_URL)) {
          return `${PARTY_SERVICE_URL.replace(/\/$/, "")}/api/${path}`;
        }
        return path;
      },
      transformResponse: (res: any) => {
        const raw = res?.data ?? res;
        if (Array.isArray(raw)) return raw;
        if (Array.isArray(raw?.data)) return raw.data;
        if (Array.isArray(raw?.items)) return raw.items;
        return [];
      },
      providesTags: ["Party" as const],
    }),
    createParty: builder.mutation<any, any>({
      query: (body) => ({
        url: PARTY_SERVICE_URL && /^https?:\/\//i.test(PARTY_SERVICE_URL)
          ? `${PARTY_SERVICE_URL.replace(/\/$/, "")}/api/parties`
          : "parties",
        method: "POST",
        body,
      }),
      transformResponse: (res: any) => res?.data ?? res,
      invalidatesTags: [{ type: "Party", id: "LIST" }],
    }),
    patchParty: builder.mutation<any, { id: string; patch: any }>({
      query: ({ id, patch }) => ({
        url: PARTY_SERVICE_URL && /^https?:\/\//i.test(PARTY_SERVICE_URL)
          ? `${PARTY_SERVICE_URL.replace(/\/$/, "")}/api/parties/${id}`
          : `parties/${id}`,
        method: "PATCH",
        body: patch,
      }),
      transformResponse: (res: any) => res?.data ?? res,
      invalidatesTags: (_result, _error, arg) => [
        { type: "Party", id: arg.id },
        { type: "Party", id: "LIST" },
      ],
    }),
    restoreParty: builder.mutation<any, string>({
      query: (id) => ({
        url: PARTY_SERVICE_URL && /^https?:\/\//i.test(PARTY_SERVICE_URL)
          ? `${PARTY_SERVICE_URL.replace(/\/$/, "")}/api/parties/${id}/restore`
          : `parties/${id}/restore`,
        method: "POST",
      }),
      transformResponse: (res: any) => res?.data ?? res,
      invalidatesTags: (_result, _error, id) => [
        { type: "Party", id },
        { type: "Party", id: "LIST" },
      ],
    }),
    checkPartyDuplicate: builder.mutation<PartyDuplicateCheckResult, Record<string, any>>({
      query: (body) => ({
        url: PARTY_SERVICE_URL && /^https?:\/\//i.test(PARTY_SERVICE_URL)
          ? `${PARTY_SERVICE_URL.replace(/\/$/, "")}/api/parties/check-duplicate`
          : "parties/check-duplicate",
        method: "POST",
        body,
      }),
      transformResponse: (res: any) => res?.data ?? res,
    }),
    getPartyCountry: builder.query<PartyCountryRecord, string>({
      query: (id) => {
        const path = `party-countries/${id}`;
        if (PARTY_SERVICE_URL && /^https?:\/\//i.test(PARTY_SERVICE_URL)) {
          return `${PARTY_SERVICE_URL.replace(/\/$/, "")}/api/${path}`;
        }
        return path;
      },
      transformResponse: (res: any) => res?.data ?? res,
      providesTags: (_r, _e, id) => [{ type: "Party" as const, id: `country-${id}` }],
    }),
    createPartyCountry: builder.mutation<PartyCountryRecord, Partial<PartyCountryRecord>>({
      query: (body) => ({
        url: PARTY_SERVICE_URL && /^https?:\/\//i.test(PARTY_SERVICE_URL)
          ? `${PARTY_SERVICE_URL.replace(/\/$/, "")}/api/party-countries`
          : "party-countries",
        method: "POST",
        body,
      }),
      transformResponse: (res: any) => res?.data ?? res,
      invalidatesTags: ["Party" as const],
    }),
    patchPartyCountry: builder.mutation<PartyCountryRecord, { id: string; patch: Partial<PartyCountryRecord> }>({
      query: ({ id, patch }) => ({
        url: PARTY_SERVICE_URL && /^https?:\/\//i.test(PARTY_SERVICE_URL)
          ? `${PARTY_SERVICE_URL.replace(/\/$/, "")}/api/party-countries/${id}`
          : `party-countries/${id}`,
        method: "PATCH",
        body: patch,
      }),
      transformResponse: (res: any) => res?.data ?? res,
      invalidatesTags: ["Party" as const],
    }),
    getPartyState: builder.query<PartyStateRecord, string>({
      query: (id) => {
        const path = `party-states/${id}`;
        if (PARTY_SERVICE_URL && /^https?:\/\//i.test(PARTY_SERVICE_URL)) {
          return `${PARTY_SERVICE_URL.replace(/\/$/, "")}/api/${path}`;
        }
        return path;
      },
      transformResponse: (res: any) => res?.data ?? res,
      providesTags: (_r, _e, id) => [{ type: "Party" as const, id: `state-${id}` }],
    }),
    createPartyState: builder.mutation<PartyStateRecord, Partial<PartyStateRecord>>({
      query: (body) => ({
        url: PARTY_SERVICE_URL && /^https?:\/\//i.test(PARTY_SERVICE_URL)
          ? `${PARTY_SERVICE_URL.replace(/\/$/, "")}/api/party-states`
          : "party-states",
        method: "POST",
        body,
      }),
      transformResponse: (res: any) => res?.data ?? res,
      invalidatesTags: ["Party" as const],
    }),
    patchPartyState: builder.mutation<PartyStateRecord, { id: string; patch: Partial<PartyStateRecord> }>({
      query: ({ id, patch }) => ({
        url: PARTY_SERVICE_URL && /^https?:\/\//i.test(PARTY_SERVICE_URL)
          ? `${PARTY_SERVICE_URL.replace(/\/$/, "")}/api/party-states/${id}`
          : `party-states/${id}`,
        method: "PATCH",
        body: patch,
      }),
      transformResponse: (res: any) => res?.data ?? res,
      invalidatesTags: ["Party" as const],
    }),
    getPartyDistrict: builder.query<PartyDistrictRecord, string>({
      query: (id) => {
        const path = `party-districts/${id}`;
        if (PARTY_SERVICE_URL && /^https?:\/\//i.test(PARTY_SERVICE_URL)) {
          return `${PARTY_SERVICE_URL.replace(/\/$/, "")}/api/${path}`;
        }
        return path;
      },
      transformResponse: (res: any) => res?.data ?? res,
      providesTags: (_r, _e, id) => [{ type: "Party" as const, id: `district-${id}` }],
    }),
    createPartyDistrict: builder.mutation<PartyDistrictRecord, Partial<PartyDistrictRecord>>({
      query: (body) => ({
        url: PARTY_SERVICE_URL && /^https?:\/\//i.test(PARTY_SERVICE_URL)
          ? `${PARTY_SERVICE_URL.replace(/\/$/, "")}/api/party-districts`
          : "party-districts",
        method: "POST",
        body,
      }),
      transformResponse: (res: any) => res?.data ?? res,
      invalidatesTags: ["Party" as const],
    }),
    patchPartyDistrict: builder.mutation<
      PartyDistrictRecord,
      { id: string; patch: Partial<PartyDistrictRecord> }
    >({
      query: ({ id, patch }) => ({
        url: PARTY_SERVICE_URL && /^https?:\/\//i.test(PARTY_SERVICE_URL)
          ? `${PARTY_SERVICE_URL.replace(/\/$/, "")}/api/party-districts/${id}`
          : `party-districts/${id}`,
        method: "PATCH",
        body: patch,
      }),
      transformResponse: (res: any) => res?.data ?? res,
      invalidatesTags: ["Party" as const],
    }),
    getPartyCity: builder.query<PartyCityRecord, string>({
      query: (id) => {
        const path = `party-cities/${id}`;
        if (PARTY_SERVICE_URL && /^https?:\/\//i.test(PARTY_SERVICE_URL)) {
          return `${PARTY_SERVICE_URL.replace(/\/$/, "")}/api/${path}`;
        }
        return path;
      },
      transformResponse: (res: any) => res?.data ?? res,
      providesTags: (_r, _e, id) => [{ type: "Party" as const, id: `city-${id}` }],
    }),
    createPartyCity: builder.mutation<PartyCityRecord, Partial<PartyCityRecord>>({
      query: (body) => ({
        url: PARTY_SERVICE_URL && /^https?:\/\//i.test(PARTY_SERVICE_URL)
          ? `${PARTY_SERVICE_URL.replace(/\/$/, "")}/api/party-cities`
          : "party-cities",
        method: "POST",
        body,
      }),
      transformResponse: (res: any) => res?.data ?? res,
      invalidatesTags: ["Party" as const],
    }),
    patchPartyCity: builder.mutation<PartyCityRecord, { id: string; patch: Partial<PartyCityRecord> }>({
      query: ({ id, patch }) => ({
        url: PARTY_SERVICE_URL && /^https?:\/\//i.test(PARTY_SERVICE_URL)
          ? `${PARTY_SERVICE_URL.replace(/\/$/, "")}/api/party-cities/${id}`
          : `party-cities/${id}`,
        method: "PATCH",
        body: patch,
      }),
      transformResponse: (res: any) => res?.data ?? res,
      invalidatesTags: ["Party" as const],
    }),
    listZones: builder.query<{ data: ZoneRecord[] } | ZoneRecord[], { limit?: number; status?: string } | void>({
      query: (params) => {
        const query = new URLSearchParams();
        if (params?.limit) query.append("limit", String(params.limit));
        if (params?.status) query.append("status", params.status);
        const path = `zones${query.toString() ? `?${query.toString()}` : ""}`;
        if (PARTY_SERVICE_URL && /^https?:\/\//i.test(PARTY_SERVICE_URL)) {
          return `${PARTY_SERVICE_URL.replace(/\/$/, "")}/api/${path}`;
        }
        return path;
      },
      transformResponse: (res: any) => {
        const raw = res?.data ?? res;
        if (Array.isArray(raw)) return raw;
        if (Array.isArray(raw?.data)) return raw.data;
        if (Array.isArray(raw?.items)) return raw.items;
        return [];
      },
      providesTags: ["Party" as const],
    }),
    listPartyCategories: builder.query<{ data: PartyCategoryRecord[] } | PartyCategoryRecord[], { limit?: number; status?: string } | void>({
      query: (params) => {
        const query = new URLSearchParams();
        if (params?.limit) query.append("limit", String(params.limit));
        if (params?.status) query.append("status", params.status);
        const path = `party-categories${query.toString() ? `?${query.toString()}` : ""}`;
        if (PARTY_SERVICE_URL && /^https?:\/\//i.test(PARTY_SERVICE_URL)) {
          return `${PARTY_SERVICE_URL.replace(/\/$/, "")}/api/${path}`;
        }
        return path;
      },
      transformResponse: (res: any) => {
        const raw = res?.data ?? res;
        if (Array.isArray(raw)) return raw;
        if (Array.isArray(raw?.data)) return raw.data;
        if (Array.isArray(raw?.items)) return raw.items;
        return [];
      },
      providesTags: ["Party" as const],
    }),
  }),
});

export const {
  useGetPartiesQuery,
  useLazyGetPartiesQuery,
  useGetPartyByIdQuery,
  useLazyGetPartyByIdQuery,
  useGetPartyCountriesQuery,
  useLazyGetPartyCountriesQuery,
  useGetPartyStatesQuery,
  useLazyGetPartyStatesQuery,
  useGetPartyDistrictsQuery,
  useLazyGetPartyDistrictsQuery,
  useGetPartyCitiesQuery,
  useLazyGetPartyCitiesQuery,
  useCreatePartyMutation,
  usePatchPartyMutation,
  useRestorePartyMutation,
  useCheckPartyDuplicateMutation,
  useGetPartyCountryQuery,
  useCreatePartyCountryMutation,
  usePatchPartyCountryMutation,
  useGetPartyStateQuery,
  useCreatePartyStateMutation,
  usePatchPartyStateMutation,
  useGetPartyDistrictQuery,
  useCreatePartyDistrictMutation,
  usePatchPartyDistrictMutation,
  useGetPartyCityQuery,
  useCreatePartyCityMutation,
  usePatchPartyCityMutation,
  useListZonesQuery,
  useListPartyCategoriesQuery,
  useLazyListPartyCategoriesQuery,
} = partyApiSlice;

// Compatibility aliases matching lead-manager / opms hooks
export const useGetPartyQuery = useGetPartyByIdQuery;
export const useLazyGetPartyQuery = useLazyGetPartyByIdQuery;
export const useListPartiesQuery = useGetPartiesQuery;
export const useLazyListPartiesQuery = useLazyGetPartiesQuery;
export const useListPartyCountriesQuery = useGetPartyCountriesQuery;
export const useListPartyStatesQuery = useGetPartyStatesQuery;
export const useListPartyDistrictsQuery = useGetPartyDistrictsQuery;
export const useListPartyCitiesQuery = useGetPartyCitiesQuery;

