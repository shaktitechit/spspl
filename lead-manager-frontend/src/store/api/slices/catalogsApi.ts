/**
 * @fileoverview RTK Query API slice for Catalog Documents management (PDFs, Images, Brochures).
 * @module store/api/slices/catalogsApi
 */
import { medicaApi } from "../baseApi";
import { unwrapEnvelope, type ApiEnvelope } from "../unwrap";

export type CatalogCategory =
  | "full_catalog"
  | "brochure"
  | "datasheet"
  | "price_list"
  | "certificate"
  | "other";

export type ApplicableProduct = {
  _id: string;
  product_name: string;
  sku?: string;
  mrp?: number;
  unit?: string;
};

export type CatalogDocumentRecord = {
  _id: string;
  title: string;
  code?: string;
  category: CatalogCategory;
  description?: string;
  tags: string[];
  file_id: string;
  filename: string;
  original_name: string;
  mime_type: string;
  size: number;
  original_size?: number;
  compression_ratio?: number;
  thumbnail_url?: string;
  url: string;
  download_url?: string;
  applicable_products?: ApplicableProduct[];
  department?: string;
  is_active: boolean;
  is_featured: boolean;
  sort_order: number;
  download_count: number;
  created_by?: {
    _id: string;
    name?: string;
    email?: string;
  };
  updated_by?: string;
  createdAt?: string;
  updatedAt?: string;
};

export type ListCatalogsParams = {
  category?: string;
  search?: string;
  product_id?: string;
  is_active?: boolean;
  is_featured?: boolean;
  page?: number;
  limit?: number;
};

export type ListCatalogsResponse = {
  catalogs: CatalogDocumentRecord[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
};

export const catalogsApi = medicaApi.injectEndpoints({
  overrideExisting: false,
  endpoints: (build) => ({
    listCatalogs: build.query<ListCatalogsResponse, ListCatalogsParams | void>({
      query: (params) => ({
        url: "/catalogs",
        params: params || undefined,
      }),
      transformResponse: (raw: ApiEnvelope<ListCatalogsResponse>) =>
        unwrapEnvelope(raw),
      providesTags: (result) =>
        result?.catalogs
          ? [
              ...result.catalogs.map(({ _id }) => ({
                type: "Catalogs" as const,
                id: _id,
              })),
              { type: "Catalogs", id: "LIST" },
            ]
          : [{ type: "Catalogs", id: "LIST" }],
    }),

    getCatalogById: build.query<CatalogDocumentRecord, string>({
      query: (id) => `/catalogs/${id}`,
      transformResponse: (res: ApiEnvelope<CatalogDocumentRecord>) =>
        unwrapEnvelope(res),
      providesTags: (_result, _err, id) => [{ type: "Catalogs", id }],
    }),

    createCatalog: build.mutation<CatalogDocumentRecord, FormData>({
      query: (body) => ({
        url: "/catalogs",
        method: "POST",
        body,
      }),
      transformResponse: (res: ApiEnvelope<CatalogDocumentRecord>) =>
        unwrapEnvelope(res),
      invalidatesTags: [{ type: "Catalogs", id: "LIST" }],
    }),

    updateCatalog: build.mutation<
      CatalogDocumentRecord,
      { id: string; body: FormData }
    >({
      query: ({ id, body }) => ({
        url: `/catalogs/${id}`,
        method: "PUT",
        body,
      }),
      transformResponse: (res: ApiEnvelope<CatalogDocumentRecord>) =>
        unwrapEnvelope(res),
      invalidatesTags: (_res, _err, { id }) => [
        { type: "Catalogs", id },
        { type: "Catalogs", id: "LIST" },
      ],
    }),

    deleteCatalog: build.mutation<{ message: string }, string>({
      query: (id) => ({
        url: `/catalogs/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: (_res, _err, id) => [
        { type: "Catalogs", id },
        { type: "Catalogs", id: "LIST" },
      ],
    }),

    restoreCatalog: build.mutation<{ message: string }, string>({
      query: (id) => ({
        url: `/catalogs/${id}/restore`,
        method: "POST",
      }),
      invalidatesTags: [{ type: "Catalogs", id: "LIST" }],
    }),

    trackCatalogDownload: build.mutation<
      { download_count: number },
      string
    >({
      query: (id) => ({
        url: `/catalogs/${id}/track-download`,
        method: "POST",
      }),
      transformResponse: (res: ApiEnvelope<{ download_count: number }>) =>
        unwrapEnvelope(res),
    }),
  }),
});

export const {
  useListCatalogsQuery,
  useGetCatalogByIdQuery,
  useCreateCatalogMutation,
  useUpdateCatalogMutation,
  useDeleteCatalogMutation,
  useRestoreCatalogMutation,
  useTrackCatalogDownloadMutation,
} = catalogsApi;
