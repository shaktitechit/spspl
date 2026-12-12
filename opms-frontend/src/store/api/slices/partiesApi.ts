import { medicaApi } from "../baseApi";
import { unwrapEnvelope, type ApiEnvelope } from "../unwrap";

export type PartyAssignedUser = {
  _id?: string;
  id?: string;
  name?: string;
  email?: string;
  department?: string;
  is_active?: boolean;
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
  country_id?: string | null;
  state_id?: string | null;
  district_id?: string | null;
  city_id?: string | null;
  zone_id?: string | null;
  payment_terms?: string;
  is_active?: boolean;
  is_featured?: boolean;
  sra?: boolean;
  sra_from_date?: string | null;
  sra_to_date?: string | null;
  assigned_users?: string[];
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

export type BulkCreatePartiesResult = {
  created: unknown[];
  skipped: Array<{
    index: number;
    party_name?: string;
    gst_no?: string;
    mobile?: string;
    reason: string;
    existingPartyId?: string;
  }>;
  summary: {
    total: number;
    createdCount: number;
    skippedCount: number;
  };
};

export type PartyListParams = {
  search?: string;
  type?: string;
  status?: string;
  assigned_user?: string;
  /** Filter featured parties: `"true"` | `"false"` | `"all"` */
  is_featured?: string;
  paginate?: string;
  page?: string;
  limit?: string;
  [key: string]: string | undefined;
};

/** `/api/parties` — soft-delete + restore via RBAC. */
export const partiesApi = medicaApi.injectEndpoints({
  endpoints: (build) => ({
    listParties: build.query<unknown, PartyListParams | void>({
      query: (params) => ({
        url: "parties",
        params: { status: "all", ...params },
      }),
      transformResponse: (raw: ApiEnvelope<unknown>) => unwrapEnvelope(raw),
      providesTags: [{ type: "Parties", id: "LIST" }],
    }),
    listPartiesDeleted: build.query<unknown, PartyListParams | void>({
      query: (params) => ({
        url: "parties/deleted",
        params: params ?? {},
      }),
      transformResponse: (raw: ApiEnvelope<unknown>) => unwrapEnvelope(raw),
      providesTags: [{ type: "Parties", id: "DELETED" }],
    }),
    getParty: build.query<unknown, string>({
      query: (id) => `parties/${id}`,
      transformResponse: (raw: ApiEnvelope<unknown>) => unwrapEnvelope(raw),
      providesTags: (_r, _e, id) => [{ type: "Parties", id }],
    }),
    createParty: build.mutation<unknown, PartyWriteBody>({
      query: (body) => ({ url: "parties", method: "POST", body }),
      transformResponse: (raw: ApiEnvelope<unknown>) => unwrapEnvelope(raw),
      invalidatesTags: ["Parties"],
    }),
    patchParty: build.mutation<
      unknown,
      { id: string; patch: PartyWriteBody }
    >({
      query: ({ id, patch }) => ({
        url: `parties/${id}`,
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
      query: (id) => ({ url: `parties/${id}`, method: "DELETE" }),
      transformResponse: (raw: ApiEnvelope<unknown>) => unwrapEnvelope(raw),
      invalidatesTags: (_r, _e, id) => [
        "Parties",
        { type: "Parties", id },
        { type: "Parties", id: "LIST" },
        { type: "Parties", id: "DELETED" },
      ],
    }),
    restoreParty: build.mutation<unknown, string>({
      query: (id) => ({ url: `parties/${id}/restore`, method: "POST" }),
      transformResponse: (raw: ApiEnvelope<unknown>) => unwrapEnvelope(raw),
      invalidatesTags: (_r, _e, id) => [
        "Parties",
        { type: "Parties", id },
        { type: "Parties", id: "LIST" },
        { type: "Parties", id: "DELETED" },
      ],
    }),
    bulkCreateParty: build.mutation<BulkCreatePartiesResult, PartyWriteBody[]>({
      query: (body) => ({ url: "parties/bulk", method: "POST", body }),
      transformResponse: (raw: ApiEnvelope<BulkCreatePartiesResult>) => unwrapEnvelope(raw),
      invalidatesTags: ["Parties"],
    }),
    checkPartyDuplicate: build.mutation<
      PartyDuplicateCheckResult,
      PartyWriteBody & { excludeId?: string | null }
    >({
      query: (body) => ({ url: "parties/check-duplicate", method: "POST", body }),
      transformResponse: (raw: ApiEnvelope<PartyDuplicateCheckResult>) => unwrapEnvelope(raw),
    }),
    bulkDeleteParties: build.mutation<unknown, string[]>({
      query: (ids) => ({
        url: "parties/bulk-delete",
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
        url: "parties/bulk-assign",
        method: "POST",
        body,
      }),
      transformResponse: (raw: ApiEnvelope<unknown>) => unwrapEnvelope(raw),
      invalidatesTags: ["Parties"],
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
  useBulkCreatePartyMutation,
  useCheckPartyDuplicateMutation,
  useBulkDeletePartiesMutation,
  useBulkAssignPartyUsersMutation,
} = partiesApi;
