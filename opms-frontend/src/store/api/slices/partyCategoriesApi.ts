import { medicaApi } from "../baseApi";
import { unwrapEnvelope, type ApiEnvelope } from "../unwrap";

export type PartyCategoryRecord = {
  _id: string;
  name: string;
  description?: string;
  is_active: boolean;
  parties_count?: number;
  createdAt?: string;
  updatedAt?: string;
};

export const partyCategoriesApi = medicaApi.injectEndpoints({
  endpoints: (build) => ({
    listPartyCategories: build.query<
      {
        data: PartyCategoryRecord[];
        total: number;
        page: number;
        limit: number;
        pages: number;
      },
      Record<string, string | number | undefined> | void
    >({
      query: (params) => ({
        url: "party-categories",
        params: params ?? {},
      }),
      transformResponse: (raw: ApiEnvelope<any>) => unwrapEnvelope(raw),
      providesTags: [{ type: "PartyCategories", id: "LIST" }],
    }),
    getPartyCategory: build.query<PartyCategoryRecord, string>({
      query: (id) => `party-categories/${id}`,
      transformResponse: (raw: ApiEnvelope<PartyCategoryRecord>) =>
        unwrapEnvelope(raw) as PartyCategoryRecord,
      providesTags: (_r, _e, id) => [{ type: "PartyCategories", id }],
    }),
    createPartyCategory: build.mutation<
      PartyCategoryRecord,
      Partial<PartyCategoryRecord>
    >({
      query: (body) => ({ url: "party-categories", method: "POST", body }),
      transformResponse: (raw: ApiEnvelope<PartyCategoryRecord>) =>
        unwrapEnvelope(raw) as PartyCategoryRecord,
      invalidatesTags: [{ type: "PartyCategories", id: "LIST" }],
    }),
    patchPartyCategory: build.mutation<
      PartyCategoryRecord,
      { id: string; patch: Partial<PartyCategoryRecord> }
    >({
      query: ({ id, patch }) => ({
        url: `party-categories/${id}`,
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
      query: (id) => ({ url: `party-categories/${id}`, method: "DELETE" }),
      transformResponse: (raw: ApiEnvelope<any>) => unwrapEnvelope(raw),
      invalidatesTags: (_r, _e, id) => [
        "PartyCategories",
        "Parties",
        { type: "PartyCategories", id },
        { type: "PartyCategories", id: "LIST" },
      ],
    }),
    getPartyCategoryParties: build.query<any[], string>({
      query: (id) => `party-categories/${id}/parties`,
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
        url: `party-categories/${id}/parties`,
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
  }),
});

export const {
  useListPartyCategoriesQuery,
  useGetPartyCategoryQuery,
  useCreatePartyCategoryMutation,
  usePatchPartyCategoryMutation,
  useDeletePartyCategoryMutation,
  useGetPartyCategoryPartiesQuery,
  useAssociatePartyCategoryPartiesMutation,
} = partyCategoriesApi;
