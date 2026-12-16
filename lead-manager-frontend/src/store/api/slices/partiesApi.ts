import { medicaApi } from "../baseApi";
import { unwrapEnvelope, type ApiEnvelope } from "../unwrap";
import { PARTY_SERVICE_URL } from "@/lib/env";
import type { GeoBulkCreateResult, GeoBulkDeleteResult } from "./partyGeoBulkTypes";

export type PartyCountryBulkInput = {
  name: string;
  iso_code?: string;
  phone_code?: string;
  currency?: string;
  description?: string;
  is_active?: boolean;
};

export type PartyStateBulkInput = {
  name: string;
  country?: string;
  country_name?: string;
  state_code?: string;
  description?: string;
  is_active?: boolean;
};

export type PartyDistrictBulkInput = {
  name: string;
  state?: string;
  state_name?: string;
  country_name?: string;
  code?: string;
  description?: string;
  is_active?: boolean;
};

export type PartyCityBulkInput = {
  name: string;
  state?: string;
  state_name?: string;
  district?: string | null;
  district_name?: string;
  country?: string;
  country_name?: string;
  locality_type?: "city" | "town" | "other";
  description?: string;
  is_active?: boolean;
};

export type PartyCountryRecord = {
  _id: string;
  id?: string;
  name: string;
  iso_code?: string;
  phone_code?: string;
  currency?: string;
  description?: string;
  status?: string;
  is_active?: boolean;
  createdAt?: string;
  updatedAt?: string;
};

export type PartyStateRecord = {
  _id: string;
  id?: string;
  country: string | PartyCountryRecord;
  name: string;
  state_code?: string;
  description?: string;
  status?: string;
  is_active?: boolean;
  createdAt?: string;
  updatedAt?: string;
};

export type PartyDistrictRecord = {
  _id: string;
  id?: string;
  state: string | PartyStateRecord;
  name: string;
  code?: string;
  description?: string;
  status?: string;
  is_active?: boolean;
  createdAt?: string;
  updatedAt?: string;
};

export type PartyCityRecord = {
  _id: string;
  id?: string;
  state: string | PartyStateRecord;
  district?: string | PartyDistrictRecord | null;
  locality_type?: "city" | "town" | "other";
  country?: string;
  name: string;
  description?: string;
  status?: string;
  is_active?: boolean;
  createdAt?: string;
  updatedAt?: string;
};

export type ZoneRecord = {
  _id: string;
  name: string;
  description?: string;
  is_active: boolean;
  parties?: any[];
  sales_persons?: any[];
  createdAt?: string;
  updatedAt?: string;
};

export type PartyCategoryRecord = {
  _id: string;
  name: string;
  description?: string;
  is_active: boolean;
  parties_count?: number;
  createdAt?: string;
  updatedAt?: string;
};

export type PartyShippingAddress = {
  _id?: string;
  id?: string;
  label?: string;
  recipient_name?: string;
  phone?: string;
  gst_no?: string;
  address_line_1?: string;
  address_line_2?: string;
  city?: string;
  district?: string;
  state?: string;
  pincode?: string;
  country?: string;
  is_default?: boolean;
};

/** Common write fields for create/patch/bulk party payloads. */
export type PartyWriteBody = {
  party_type?: string;
  party_name?: string;
  contact_person?: string;
  mobile?: string;
  email?: string;
  contacts?: unknown[];
  gst_no?: string;
  drug_license_no?: string;
  billing_address?: Record<string, unknown>;
  shipping_address?: Record<string, unknown>;
  shipping_addresses?: PartyShippingAddress[];
  district?: string;
  state?: string;
  city?: string;
  country?: string;
  country_id?: string | null;
  state_id?: string | null;
  district_id?: string | null;
  city_id?: string | null;
  zone_id?: string | null;
  category_id?: string | null;
  payment_terms?: string;
  is_active?: boolean;
  is_featured?: boolean;
  sra?: boolean;
  sra_from_date?: string | null;
  sra_to_date?: string | null;
  allowDuplicate?: boolean;
  ignoreDeleted?: boolean;
  [key: string]: unknown;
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

export type PartyListParams = {
  search?: string;
  type?: string;
  status?: string;
  /** Filter featured parties: `"true"` | `"false"` | `"all"` */
  is_featured?: string;
  paginate?: string;
  page?: string;
  limit?: string;
  [key: string]: string | undefined;
};

/** Party Service API — soft-delete + restore via RBAC. */
export const partiesApi = medicaApi.injectEndpoints({
  overrideExisting: true,
  endpoints: (build) => ({
    listParties: build.query<unknown, PartyListParams | void>({
      query: (params) => ({
        url: `${PARTY_SERVICE_URL}/api/parties`,
        params: { status: "all", ...params },
      }),
      transformResponse: (raw: ApiEnvelope<unknown>) => unwrapEnvelope(raw),
      providesTags: [{ type: "Parties", id: "LIST" }],
    }),
    listPartiesDeleted: build.query<unknown, PartyListParams | void>({
      query: (params) => ({
        url: `${PARTY_SERVICE_URL}/api/parties/deleted`,
        params: params ?? {},
      }),
      transformResponse: (raw: ApiEnvelope<unknown>) => unwrapEnvelope(raw),
      providesTags: [{ type: "Parties", id: "DELETED" }],
    }),
    getParty: build.query<unknown, string>({
      query: (id) => `${PARTY_SERVICE_URL}/api/parties/${id}`,
      transformResponse: (raw: ApiEnvelope<unknown>) => unwrapEnvelope(raw),
      providesTags: (_r, _e, id) => [{ type: "Parties", id }],
    }),
    createParty: build.mutation<unknown, PartyWriteBody>({
      query: (body) => ({ url: `${PARTY_SERVICE_URL}/api/parties`, method: "POST", body }),
      transformResponse: (raw: ApiEnvelope<unknown>) => unwrapEnvelope(raw),
      invalidatesTags: ["Parties"],
    }),
    patchParty: build.mutation<
      unknown,
      { id: string; patch: PartyWriteBody }
    >({
      query: ({ id, patch }) => ({
        url: `${PARTY_SERVICE_URL}/api/parties/${id}`,
        method: "PATCH",
        body: patch,
      }),
      transformResponse: (raw: ApiEnvelope<unknown>) => unwrapEnvelope(raw),
      invalidatesTags: (_r, _e, arg) => [
        "Parties",
        { type: "Parties", id: arg.id },
      ],
    }),
    deleteParty: build.mutation<unknown, string>({
      query: (id) => ({ url: `${PARTY_SERVICE_URL}/api/parties/${id}`, method: "DELETE" }),
      transformResponse: (raw: ApiEnvelope<unknown>) => unwrapEnvelope(raw),
      invalidatesTags: (_r, _e, id) => [
        "Parties",
        { type: "Parties", id },
        { type: "Parties", id: "LIST" },
        { type: "Parties", id: "DELETED" },
      ],
    }),
    restoreParty: build.mutation<unknown, string>({
      query: (id) => ({ url: `${PARTY_SERVICE_URL}/api/parties/${id}/restore`, method: "POST" }),
      transformResponse: (raw: ApiEnvelope<unknown>) => unwrapEnvelope(raw),
      invalidatesTags: (_r, _e, id) => [
        "Parties",
        { type: "Parties", id },
        { type: "Parties", id: "LIST" },
        { type: "Parties", id: "DELETED" },
      ],
    }),
    checkPartyDuplicate: build.mutation<
      PartyDuplicateCheckResult,
      PartyWriteBody & { excludeId?: string | null }
    >({
      query: (body) => ({
        url: `${PARTY_SERVICE_URL}/api/parties/check-duplicate`,
        method: "POST",
        body,
      }),
      transformResponse: (raw: ApiEnvelope<PartyDuplicateCheckResult>) => unwrapEnvelope(raw),
    }),
    bulkCreateParty: build.mutation<unknown, PartyWriteBody[]>({
      query: (body) => ({ url: `${PARTY_SERVICE_URL}/api/parties/bulk`, method: "POST", body }),
      transformResponse: (raw: ApiEnvelope<unknown>) => unwrapEnvelope(raw),
      invalidatesTags: ["Parties"],
    }),
    bulkDeleteParties: build.mutation<unknown, string[]>({
      query: (ids) => ({
        url: `${PARTY_SERVICE_URL}/api/parties/bulk-delete`,
        method: "POST",
        body: { ids },
      }),
      transformResponse: (raw: ApiEnvelope<unknown>) => unwrapEnvelope(raw),
      invalidatesTags: ["Parties"],
    }),
    bulkAssignPartyUsers: build.mutation<
      unknown,
      { partyIds: string[]; assigned_users: string[]; mode?: "replace" | "add" | "remove" }
    >({
      query: (body) => ({
        url: `${PARTY_SERVICE_URL}/api/parties/bulk-assign`,
        method: "POST",
        body,
      }),
      transformResponse: (raw: ApiEnvelope<unknown>) => unwrapEnvelope(raw),
      invalidatesTags: ["Parties"],
    }),
    getPartyCountries: build.query<
      PartyCountryRecord[],
      { limit?: number; status?: string } | void
    >({
      query: (params) => {
        const query = new URLSearchParams();
        query.append("limit", String(params?.limit ?? 500));
        query.append("status", params?.status ?? "active");
        return {
          url: `${PARTY_SERVICE_URL}/api/party-countries?${query.toString()}`,
        };
      },
      transformResponse: (res: any) => {
        const raw = unwrapEnvelope(res) ?? res;
        if (Array.isArray(raw)) return raw;
        if (Array.isArray(raw?.data)) return raw.data;
        if (Array.isArray(raw?.items)) return raw.items;
        return [];
      },
      providesTags: [{ type: "Parties", id: "COUNTRIES" }],
    }),
    getPartyStates: build.query<
      PartyStateRecord[],
      { country_id?: string; limit?: number; status?: string } | void
    >({
      query: (params) => {
        const query = new URLSearchParams();
        if (params?.country_id) query.append("country_id", params.country_id);
        query.append("limit", String(params?.limit ?? 1000));
        query.append("status", params?.status ?? "active");
        return {
          url: `${PARTY_SERVICE_URL}/api/party-states?${query.toString()}`,
        };
      },
      transformResponse: (res: any) => {
        const raw = unwrapEnvelope(res) ?? res;
        if (Array.isArray(raw)) return raw;
        if (Array.isArray(raw?.data)) return raw.data;
        if (Array.isArray(raw?.items)) return raw.items;
        return [];
      },
      providesTags: [{ type: "Parties", id: "STATES" }],
    }),
    getPartyDistricts: build.query<
      PartyDistrictRecord[],
      { state_id?: string; country_id?: string; limit?: number; status?: string } | void
    >({
      query: (params) => {
        const query = new URLSearchParams();
        if (params?.state_id) query.append("state_id", params.state_id);
        if (params?.country_id) query.append("country_id", params.country_id);
        query.append("limit", String(params?.limit ?? 1000));
        query.append("status", params?.status ?? "active");
        return {
          url: `${PARTY_SERVICE_URL}/api/party-districts?${query.toString()}`,
        };
      },
      transformResponse: (res: any) => {
        const raw = unwrapEnvelope(res) ?? res;
        if (Array.isArray(raw)) return raw;
        if (Array.isArray(raw?.data)) return raw.data;
        if (Array.isArray(raw?.items)) return raw.items;
        return [];
      },
      providesTags: [{ type: "Parties", id: "DISTRICTS" }],
    }),
    getPartyCities: build.query<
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
        return {
          url: `${PARTY_SERVICE_URL}/api/party-cities?${query.toString()}`,
        };
      },
      transformResponse: (res: any) => {
        const raw = unwrapEnvelope(res) ?? res;
        if (Array.isArray(raw)) return raw;
        if (Array.isArray(raw?.data)) return raw.data;
        if (Array.isArray(raw?.items)) return raw.items;
        return [];
      },
      providesTags: [{ type: "Parties", id: "CITIES" }],
    }),
    listPartyCountries: build.query<
      { data: PartyCountryRecord[]; total: number; page: number; limit: number; pages: number },
      Record<string, string | number | undefined> | void
    >({
      query: (params) => ({
        url: `${PARTY_SERVICE_URL}/api/party-countries`,
        params: params ?? {},
      }),
      transformResponse: (raw: ApiEnvelope<any>) => unwrapEnvelope(raw),
      providesTags: [
        { type: "PartyCountries", id: "LIST" },
        { type: "Parties", id: "COUNTRIES" },
      ],
    }),
    getPartyCountry: build.query<PartyCountryRecord, string>({
      query: (id) => `${PARTY_SERVICE_URL}/api/party-countries/${id}`,
      transformResponse: (raw: ApiEnvelope<PartyCountryRecord>) =>
        unwrapEnvelope(raw) as PartyCountryRecord,
      providesTags: (_r, _e, id) => [{ type: "PartyCountries", id }],
    }),
    createPartyCountry: build.mutation<PartyCountryRecord, Partial<PartyCountryRecord>>({
      query: (body) => ({
        url: `${PARTY_SERVICE_URL}/api/party-countries`,
        method: "POST",
        body,
      }),
      transformResponse: (raw: ApiEnvelope<PartyCountryRecord>) =>
        unwrapEnvelope(raw) as PartyCountryRecord,
      invalidatesTags: [
        { type: "PartyCountries", id: "LIST" },
        { type: "Parties", id: "COUNTRIES" },
      ],
    }),
    patchPartyCountry: build.mutation<
      PartyCountryRecord,
      { id: string; patch: Partial<PartyCountryRecord> }
    >({
      query: ({ id, patch }) => ({
        url: `${PARTY_SERVICE_URL}/api/party-countries/${id}`,
        method: "PATCH",
        body: patch,
      }),
      transformResponse: (raw: ApiEnvelope<PartyCountryRecord>) =>
        unwrapEnvelope(raw) as PartyCountryRecord,
      invalidatesTags: (_r, _e, arg) => [
        "PartyCountries",
        { type: "PartyCountries", id: arg.id },
        { type: "PartyCountries", id: "LIST" },
        { type: "Parties", id: "COUNTRIES" },
      ],
    }),
    deletePartyCountry: build.mutation<{ success: boolean }, string>({
      query: (id) => ({
        url: `${PARTY_SERVICE_URL}/api/party-countries/${id}`,
        method: "DELETE",
      }),
      transformResponse: (raw: ApiEnvelope<any>) => unwrapEnvelope(raw),
      invalidatesTags: (_r, _e, id) => [
        "PartyCountries",
        { type: "PartyCountries", id },
        { type: "PartyCountries", id: "LIST" },
        { type: "Parties", id: "COUNTRIES" },
      ],
    }),
    listPartyStates: build.query<
      { data: PartyStateRecord[]; total: number; page: number; limit: number; pages: number },
      Record<string, string | number | undefined> | void
    >({
      query: (params) => ({
        url: `${PARTY_SERVICE_URL}/api/party-states`,
        params: params ?? {},
      }),
      transformResponse: (raw: ApiEnvelope<any>) => unwrapEnvelope(raw),
      providesTags: [
        { type: "PartyStates", id: "LIST" },
        { type: "Parties", id: "STATES" },
      ],
    }),
    getPartyState: build.query<PartyStateRecord, string>({
      query: (id) => `${PARTY_SERVICE_URL}/api/party-states/${id}`,
      transformResponse: (raw: ApiEnvelope<PartyStateRecord>) =>
        unwrapEnvelope(raw) as PartyStateRecord,
      providesTags: (_r, _e, id) => [{ type: "PartyStates", id }],
    }),
    createPartyState: build.mutation<
      PartyStateRecord,
      Partial<PartyStateRecord> & { country: string }
    >({
      query: (body) => ({
        url: `${PARTY_SERVICE_URL}/api/party-states`,
        method: "POST",
        body,
      }),
      transformResponse: (raw: ApiEnvelope<PartyStateRecord>) =>
        unwrapEnvelope(raw) as PartyStateRecord,
      invalidatesTags: [
        { type: "PartyStates", id: "LIST" },
        { type: "Parties", id: "STATES" },
      ],
    }),
    patchPartyState: build.mutation<
      PartyStateRecord,
      { id: string; patch: Partial<PartyStateRecord> & { country?: string } }
    >({
      query: ({ id, patch }) => ({
        url: `${PARTY_SERVICE_URL}/api/party-states/${id}`,
        method: "PATCH",
        body: patch,
      }),
      transformResponse: (raw: ApiEnvelope<PartyStateRecord>) =>
        unwrapEnvelope(raw) as PartyStateRecord,
      invalidatesTags: (_r, _e, arg) => [
        "PartyStates",
        { type: "PartyStates", id: arg.id },
        { type: "PartyStates", id: "LIST" },
        { type: "Parties", id: "STATES" },
      ],
    }),
    deletePartyState: build.mutation<{ success: boolean }, string>({
      query: (id) => ({
        url: `${PARTY_SERVICE_URL}/api/party-states/${id}`,
        method: "DELETE",
      }),
      transformResponse: (raw: ApiEnvelope<any>) => unwrapEnvelope(raw),
      invalidatesTags: (_r, _e, id) => [
        "PartyStates",
        { type: "PartyStates", id },
        { type: "PartyStates", id: "LIST" },
        { type: "Parties", id: "STATES" },
      ],
    }),
    listPartyDistricts: build.query<
      { data: PartyDistrictRecord[]; total: number; page: number; limit: number; pages: number },
      Record<string, string | number | undefined> | void
    >({
      query: (params) => ({
        url: `${PARTY_SERVICE_URL}/api/party-districts`,
        params: params ?? {},
      }),
      transformResponse: (raw: ApiEnvelope<any>) => unwrapEnvelope(raw),
      providesTags: [
        { type: "PartyDistricts", id: "LIST" },
        { type: "Parties", id: "DISTRICTS" },
      ],
    }),
    getPartyDistrict: build.query<PartyDistrictRecord, string>({
      query: (id) => `${PARTY_SERVICE_URL}/api/party-districts/${id}`,
      transformResponse: (raw: ApiEnvelope<PartyDistrictRecord>) =>
        unwrapEnvelope(raw) as PartyDistrictRecord,
      providesTags: (_r, _e, id) => [{ type: "PartyDistricts", id }],
    }),
    createPartyDistrict: build.mutation<
      PartyDistrictRecord,
      Partial<PartyDistrictRecord> & { state: string }
    >({
      query: (body) => ({
        url: `${PARTY_SERVICE_URL}/api/party-districts`,
        method: "POST",
        body,
      }),
      transformResponse: (raw: ApiEnvelope<PartyDistrictRecord>) =>
        unwrapEnvelope(raw) as PartyDistrictRecord,
      invalidatesTags: [
        { type: "PartyDistricts", id: "LIST" },
        { type: "Parties", id: "DISTRICTS" },
      ],
    }),
    patchPartyDistrict: build.mutation<
      PartyDistrictRecord,
      { id: string; patch: Partial<PartyDistrictRecord> & { state?: string } }
    >({
      query: ({ id, patch }) => ({
        url: `${PARTY_SERVICE_URL}/api/party-districts/${id}`,
        method: "PATCH",
        body: patch,
      }),
      transformResponse: (raw: ApiEnvelope<PartyDistrictRecord>) =>
        unwrapEnvelope(raw) as PartyDistrictRecord,
      invalidatesTags: (_r, _e, arg) => [
        "PartyDistricts",
        { type: "PartyDistricts", id: arg.id },
        { type: "PartyDistricts", id: "LIST" },
        { type: "Parties", id: "DISTRICTS" },
      ],
    }),
    deletePartyDistrict: build.mutation<{ success: boolean }, string>({
      query: (id) => ({
        url: `${PARTY_SERVICE_URL}/api/party-districts/${id}`,
        method: "DELETE",
      }),
      transformResponse: (raw: ApiEnvelope<any>) => unwrapEnvelope(raw),
      invalidatesTags: (_r, _e, id) => [
        "PartyDistricts",
        { type: "PartyDistricts", id },
        { type: "PartyDistricts", id: "LIST" },
        { type: "Parties", id: "DISTRICTS" },
      ],
    }),
    listPartyCities: build.query<
      { data: PartyCityRecord[]; total: number; page: number; limit: number; pages: number },
      Record<string, string | number | undefined> | void
    >({
      query: (params) => ({
        url: `${PARTY_SERVICE_URL}/api/party-cities`,
        params: params ?? {},
      }),
      transformResponse: (raw: ApiEnvelope<any>) => unwrapEnvelope(raw),
      providesTags: [
        { type: "PartyCities", id: "LIST" },
        { type: "Parties", id: "CITIES" },
      ],
    }),
    getPartyCity: build.query<PartyCityRecord, string>({
      query: (id) => `${PARTY_SERVICE_URL}/api/party-cities/${id}`,
      transformResponse: (raw: ApiEnvelope<PartyCityRecord>) =>
        unwrapEnvelope(raw) as PartyCityRecord,
      providesTags: (_r, _e, id) => [{ type: "PartyCities", id }],
    }),
    createPartyCity: build.mutation<
      PartyCityRecord,
      Partial<Omit<PartyCityRecord, "state" | "district">> & { state: string; district?: string | null }
    >({
      query: (body) => ({
        url: `${PARTY_SERVICE_URL}/api/party-cities`,
        method: "POST",
        body,
      }),
      transformResponse: (raw: ApiEnvelope<PartyCityRecord>) =>
        unwrapEnvelope(raw) as PartyCityRecord,
      invalidatesTags: [
        { type: "PartyCities", id: "LIST" },
        { type: "Parties", id: "CITIES" },
      ],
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
        url: `${PARTY_SERVICE_URL}/api/party-cities/${id}`,
        method: "PATCH",
        body: patch,
      }),
      transformResponse: (raw: ApiEnvelope<PartyCityRecord>) =>
        unwrapEnvelope(raw) as PartyCityRecord,
      invalidatesTags: (_r, _e, arg) => [
        "PartyCities",
        { type: "PartyCities", id: arg.id },
        { type: "PartyCities", id: "LIST" },
        { type: "Parties", id: "CITIES" },
      ],
    }),
    deletePartyCity: build.mutation<{ success: boolean }, string>({
      query: (id) => ({
        url: `${PARTY_SERVICE_URL}/api/party-cities/${id}`,
        method: "DELETE",
      }),
      transformResponse: (raw: ApiEnvelope<any>) => unwrapEnvelope(raw),
      invalidatesTags: (_r, _e, id) => [
        "PartyCities",
        { type: "PartyCities", id },
        { type: "PartyCities", id: "LIST" },
        { type: "Parties", id: "CITIES" },
      ],
    }),
    listZones: build.query<
      { data: ZoneRecord[]; total: number; page: number; limit: number; pages: number },
      Record<string, string | number | undefined> | void
    >({
      query: (params) => ({
        url: `${PARTY_SERVICE_URL}/api/zones`,
        params: params ?? {},
      }),
      transformResponse: (raw: ApiEnvelope<any>) => unwrapEnvelope(raw),
      providesTags: [{ type: "Zones", id: "LIST" }],
    }),
    getZone: build.query<ZoneRecord, string>({
      query: (id) => `${PARTY_SERVICE_URL}/api/zones/${id}`,
      transformResponse: (raw: ApiEnvelope<ZoneRecord>) =>
        unwrapEnvelope(raw) as ZoneRecord,
      providesTags: (_r, _e, id) => [{ type: "Zones", id }],
    }),
    createZone: build.mutation<ZoneRecord, Partial<ZoneRecord>>({
      query: (body) => ({ url: `${PARTY_SERVICE_URL}/api/zones`, method: "POST", body }),
      transformResponse: (raw: ApiEnvelope<ZoneRecord>) =>
        unwrapEnvelope(raw) as ZoneRecord,
      invalidatesTags: [{ type: "Zones", id: "LIST" }],
    }),
    patchZone: build.mutation<
      ZoneRecord,
      { id: string; patch: Partial<ZoneRecord> }
    >({
      query: ({ id, patch }) => ({
        url: `${PARTY_SERVICE_URL}/api/zones/${id}`,
        method: "PATCH",
        body: patch,
      }),
      transformResponse: (raw: ApiEnvelope<ZoneRecord>) =>
        unwrapEnvelope(raw) as ZoneRecord,
      invalidatesTags: (_r, _e, arg) => [
        "Zones",
        { type: "Zones", id: arg.id },
        { type: "Zones", id: "LIST" },
      ],
    }),
    deleteZone: build.mutation<{ success: boolean }, string>({
      query: (id) => ({ url: `${PARTY_SERVICE_URL}/api/zones/${id}`, method: "DELETE" }),
      transformResponse: (raw: ApiEnvelope<any>) => unwrapEnvelope(raw),
      invalidatesTags: (_r, _e, id) => [
        "Zones",
        { type: "Zones", id },
        { type: "Zones", id: "LIST" },
      ],
    }),
    getZoneParties: build.query<any[], string>({
      query: (id) => `${PARTY_SERVICE_URL}/api/zones/${id}/parties`,
      transformResponse: (raw: ApiEnvelope<any[]>) => unwrapEnvelope(raw) ?? [],
      providesTags: (_r, _e, id) => [{ type: "Zones", id: `${id}-parties` }, "Parties"],
    }),
    associateZoneParties: build.mutation<
      { success: boolean; count: number },
      { id: string; partyIds: string[] }
    >({
      query: ({ id, partyIds }) => ({
        url: `${PARTY_SERVICE_URL}/api/zones/${id}/parties`,
        method: "POST",
        body: { partyIds },
      }),
      transformResponse: (raw: ApiEnvelope<any>) => unwrapEnvelope(raw),
      invalidatesTags: (_r, _e, arg) => [
        "Parties",
        { type: "Parties", id: "LIST" },
        { type: "Zones", id: `${arg.id}-parties` },
        { type: "Zones", id: arg.id },
        { type: "Zones", id: "LIST" },
      ],
    }),
    getZoneSalesPersons: build.query<any[], string>({
      query: (id) => `${PARTY_SERVICE_URL}/api/zones/${id}/sales-persons`,
      transformResponse: (raw: ApiEnvelope<any[]>) => unwrapEnvelope(raw) ?? [],
      providesTags: (_r, _e, id) => [{ type: "Zones", id: `${id}-sales-persons` }, "Users"],
    }),
    associateZoneSalesPersons: build.mutation<
      { success: boolean; count: number },
      { id: string; salesPersonIds: string[] }
    >({
      query: ({ id, salesPersonIds }) => ({
        url: `${PARTY_SERVICE_URL}/api/zones/${id}/sales-persons`,
        method: "POST",
        body: { salesPersonIds },
      }),
      transformResponse: (raw: ApiEnvelope<any>) => unwrapEnvelope(raw),
      invalidatesTags: (_r, _e, arg) => [
        "Users",
        { type: "Zones", id: `${arg.id}-sales-persons` },
        { type: "Zones", id: arg.id },
        { type: "Zones", id: "LIST" },
      ],
    }),
    listPartyCategories: build.query<
      { data: PartyCategoryRecord[]; total: number; page: number; limit: number; pages: number },
      Record<string, string | number | undefined> | void
    >({
      query: (params) => ({
        url: `${PARTY_SERVICE_URL}/api/party-categories`,
        params: params ?? {},
      }),
      transformResponse: (raw: ApiEnvelope<any>) => unwrapEnvelope(raw),
      providesTags: [{ type: "PartyCategories", id: "LIST" }],
    }),
    getPartyCategory: build.query<PartyCategoryRecord, string>({
      query: (id) => `${PARTY_SERVICE_URL}/api/party-categories/${id}`,
      transformResponse: (raw: ApiEnvelope<PartyCategoryRecord>) =>
        unwrapEnvelope(raw) as PartyCategoryRecord,
      providesTags: (_r, _e, id) => [{ type: "PartyCategories", id }],
    }),
    createPartyCategory: build.mutation<
      PartyCategoryRecord,
      Partial<PartyCategoryRecord>
    >({
      query: (body) => ({ url: `${PARTY_SERVICE_URL}/api/party-categories`, method: "POST", body }),
      transformResponse: (raw: ApiEnvelope<PartyCategoryRecord>) =>
        unwrapEnvelope(raw) as PartyCategoryRecord,
      invalidatesTags: [{ type: "PartyCategories", id: "LIST" }],
    }),
    patchPartyCategory: build.mutation<
      PartyCategoryRecord,
      { id: string; patch: Partial<PartyCategoryRecord> }
    >({
      query: ({ id, patch }) => ({
        url: `${PARTY_SERVICE_URL}/api/party-categories/${id}`,
        method: "PATCH",
        body: patch,
      }),
      transformResponse: (raw: ApiEnvelope<PartyCategoryRecord>) =>
        unwrapEnvelope(raw) as PartyCategoryRecord,
      invalidatesTags: (_r, _e, arg) => [
        "PartyCategories",
        "Parties",
        { type: "PartyCategories", id: arg.id },
        { type: "PartyCategories", id: "LIST" },
      ],
    }),
    deletePartyCategory: build.mutation<{ success: boolean }, string>({
      query: (id) => ({ url: `${PARTY_SERVICE_URL}/api/party-categories/${id}`, method: "DELETE" }),
      transformResponse: (raw: ApiEnvelope<any>) => unwrapEnvelope(raw),
      invalidatesTags: (_r, _e, id) => [
        "PartyCategories",
        "Parties",
        { type: "PartyCategories", id },
        { type: "PartyCategories", id: "LIST" },
      ],
    }),
    getPartyCategoryParties: build.query<any[], string>({
      query: (id) => `${PARTY_SERVICE_URL}/api/party-categories/${id}/parties`,
      transformResponse: (raw: ApiEnvelope<any[]>) => unwrapEnvelope(raw) ?? [],
      providesTags: (_r, _e, id) => [
        { type: "PartyCategories", id: `${id}-parties` },
        "Parties",
      ],
    }),
    associatePartyCategoryParties: build.mutation<
      { success: boolean; count: number },
      { id: string; partyIds: string[] }
    >({
      query: ({ id, partyIds }) => ({
        url: `${PARTY_SERVICE_URL}/api/party-categories/${id}/parties`,
        method: "POST",
        body: { partyIds },
      }),
      transformResponse: (raw: ApiEnvelope<any>) => unwrapEnvelope(raw),
      invalidatesTags: (_r, _e, arg) => [
        "Parties",
        { type: "Parties", id: "LIST" },
        { type: "PartyCategories", id: `${arg.id}-parties` },
        { type: "PartyCategories", id: arg.id },
        { type: "PartyCategories", id: "LIST" },
      ],
    }),
    bulkCreatePartyCountries: build.mutation<
      GeoBulkCreateResult<PartyCountryRecord>,
      PartyCountryBulkInput[]
    >({
      query: (body) => ({ url: `${PARTY_SERVICE_URL}/api/party-countries/bulk`, method: "POST", body }),
      transformResponse: (raw: ApiEnvelope<GeoBulkCreateResult<PartyCountryRecord>>) =>
        unwrapEnvelope(raw) as GeoBulkCreateResult<PartyCountryRecord>,
      invalidatesTags: ["PartyCountries", { type: "PartyCountries", id: "LIST" }, { type: "Parties", id: "COUNTRIES" }],
    }),
    bulkDeletePartyCountries: build.mutation<GeoBulkDeleteResult, string[]>({
      query: (ids) => ({
        url: `${PARTY_SERVICE_URL}/api/party-countries/bulk-delete`,
        method: "POST",
        body: { ids },
      }),
      transformResponse: (raw: ApiEnvelope<GeoBulkDeleteResult>) =>
        unwrapEnvelope(raw) as GeoBulkDeleteResult,
      invalidatesTags: [
        "PartyCountries",
        { type: "PartyCountries", id: "LIST" },
        { type: "Parties", id: "COUNTRIES" },
        "PartyStates",
        "PartyDistricts",
        "PartyCities",
        "Parties",
      ],
    }),
    bulkCreatePartyStates: build.mutation<
      GeoBulkCreateResult<PartyStateRecord>,
      PartyStateBulkInput[]
    >({
      query: (body) => ({ url: `${PARTY_SERVICE_URL}/api/party-states/bulk`, method: "POST", body }),
      transformResponse: (raw: ApiEnvelope<GeoBulkCreateResult<PartyStateRecord>>) =>
        unwrapEnvelope(raw) as GeoBulkCreateResult<PartyStateRecord>,
      invalidatesTags: ["PartyStates", { type: "PartyStates", id: "LIST" }, { type: "Parties", id: "STATES" }],
    }),
    bulkDeletePartyStates: build.mutation<GeoBulkDeleteResult, string[]>({
      query: (ids) => ({
        url: `${PARTY_SERVICE_URL}/api/party-states/bulk-delete`,
        method: "POST",
        body: { ids },
      }),
      transformResponse: (raw: ApiEnvelope<GeoBulkDeleteResult>) =>
        unwrapEnvelope(raw) as GeoBulkDeleteResult,
      invalidatesTags: [
        "PartyStates",
        { type: "PartyStates", id: "LIST" },
        { type: "Parties", id: "STATES" },
        "PartyDistricts",
        "PartyCities",
        "Parties",
      ],
    }),
    bulkCreatePartyDistricts: build.mutation<
      GeoBulkCreateResult<PartyDistrictRecord>,
      PartyDistrictBulkInput[]
    >({
      query: (body) => ({ url: `${PARTY_SERVICE_URL}/api/party-districts/bulk`, method: "POST", body }),
      transformResponse: (raw: ApiEnvelope<GeoBulkCreateResult<PartyDistrictRecord>>) =>
        unwrapEnvelope(raw) as GeoBulkCreateResult<PartyDistrictRecord>,
      invalidatesTags: ["PartyDistricts", { type: "PartyDistricts", id: "LIST" }, { type: "Parties", id: "DISTRICTS" }],
    }),
    bulkDeletePartyDistricts: build.mutation<GeoBulkDeleteResult, string[]>({
      query: (ids) => ({
        url: `${PARTY_SERVICE_URL}/api/party-districts/bulk-delete`,
        method: "POST",
        body: { ids },
      }),
      transformResponse: (raw: ApiEnvelope<GeoBulkDeleteResult>) =>
        unwrapEnvelope(raw) as GeoBulkDeleteResult,
      invalidatesTags: [
        "PartyDistricts",
        { type: "PartyDistricts", id: "LIST" },
        { type: "Parties", id: "DISTRICTS" },
        "PartyCities",
        "Parties",
      ],
    }),
    bulkCreatePartyCities: build.mutation<
      GeoBulkCreateResult<PartyCityRecord>,
      PartyCityBulkInput[]
    >({
      query: (body) => ({ url: `${PARTY_SERVICE_URL}/api/party-cities/bulk`, method: "POST", body }),
      transformResponse: (raw: ApiEnvelope<GeoBulkCreateResult<PartyCityRecord>>) =>
        unwrapEnvelope(raw) as GeoBulkCreateResult<PartyCityRecord>,
      invalidatesTags: ["PartyCities", { type: "PartyCities", id: "LIST" }, { type: "Parties", id: "CITIES" }],
    }),
    bulkDeletePartyCities: build.mutation<GeoBulkDeleteResult, string[]>({
      query: (ids) => ({
        url: `${PARTY_SERVICE_URL}/api/party-cities/bulk-delete`,
        method: "POST",
        body: { ids },
      }),
      transformResponse: (raw: ApiEnvelope<GeoBulkDeleteResult>) =>
        unwrapEnvelope(raw) as GeoBulkDeleteResult,
      invalidatesTags: [
        "PartyCities",
        { type: "PartyCities", id: "LIST" },
        { type: "Parties", id: "CITIES" },
        "Parties",
      ],
    }),
  }),
});

export const {
  useListPartiesQuery,
  useLazyListPartiesQuery,
  useListPartiesDeletedQuery,
  useLazyListPartiesDeletedQuery,
  useGetPartyQuery,
  useLazyGetPartyQuery,
  useCreatePartyMutation,
  usePatchPartyMutation,
  useDeletePartyMutation,
  useRestorePartyMutation,
  useCheckPartyDuplicateMutation,
  useBulkCreatePartyMutation,
  useBulkDeletePartiesMutation,
  useBulkAssignPartyUsersMutation,
  useGetPartyCountriesQuery,
  useLazyGetPartyCountriesQuery,
  useGetPartyStatesQuery,
  useLazyGetPartyStatesQuery,
  useGetPartyDistrictsQuery,
  useLazyGetPartyDistrictsQuery,
  useGetPartyCitiesQuery,
  useLazyGetPartyCitiesQuery,
  useListPartyCountriesQuery,
  useLazyListPartyCountriesQuery,
  useGetPartyCountryQuery,
  useCreatePartyCountryMutation,
  usePatchPartyCountryMutation,
  useDeletePartyCountryMutation,
  useBulkCreatePartyCountriesMutation,
  useBulkDeletePartyCountriesMutation,
  useListPartyStatesQuery,
  useLazyListPartyStatesQuery,
  useGetPartyStateQuery,
  useCreatePartyStateMutation,
  usePatchPartyStateMutation,
  useDeletePartyStateMutation,
  useBulkCreatePartyStatesMutation,
  useBulkDeletePartyStatesMutation,
  useListPartyDistrictsQuery,
  useLazyListPartyDistrictsQuery,
  useGetPartyDistrictQuery,
  useCreatePartyDistrictMutation,
  usePatchPartyDistrictMutation,
  useDeletePartyDistrictMutation,
  useBulkCreatePartyDistrictsMutation,
  useBulkDeletePartyDistrictsMutation,
  useListPartyCitiesQuery,
  useLazyListPartyCitiesQuery,
  useGetPartyCityQuery,
  useCreatePartyCityMutation,
  usePatchPartyCityMutation,
  useDeletePartyCityMutation,
  useBulkCreatePartyCitiesMutation,
  useBulkDeletePartyCitiesMutation,
  useListZonesQuery,
  useLazyListZonesQuery,
  useGetZoneQuery,
  useLazyGetZoneQuery,
  useCreateZoneMutation,
  usePatchZoneMutation,
  useDeleteZoneMutation,
  useGetZonePartiesQuery,
  useLazyGetZonePartiesQuery,
  useAssociateZonePartiesMutation,
  useGetZoneSalesPersonsQuery,
  useLazyGetZoneSalesPersonsQuery,
  useAssociateZoneSalesPersonsMutation,
  useListPartyCategoriesQuery,
  useLazyListPartyCategoriesQuery,
  useGetPartyCategoryQuery,
  useCreatePartyCategoryMutation,
  usePatchPartyCategoryMutation,
  useDeletePartyCategoryMutation,
  useGetPartyCategoryPartiesQuery,
  useAssociatePartyCategoryPartiesMutation,
} = partiesApi;

export const useGetPartiesQuery = useListPartiesQuery;
export const useGetPartyByIdQuery = useGetPartyQuery;
export const useLazyGetPartyByIdQuery = useLazyGetPartyQuery;
