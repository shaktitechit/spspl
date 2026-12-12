import { medicaApi } from "../baseApi";
import { unwrapEnvelope, type ApiEnvelope } from "../unwrap";

export type ProductType = "individual" | "kit";

/** Common write fields for create/patch/bulk product payloads. */
export type ProductWriteBody = {
  product_name?: string;
  product_type?: ProductType;
  generic_name?: string | null;
  aliases?: string[];
  sku?: string | null;
  hsn_code?: string | null;
  product_group?: string | null;
  product_categories?: string[];
  brand?: string | null;
  manufacturer?: string | null;
  unit?: string;
  base_price?: number;
  minimum_sale_rate?: number;
  mrp?: number | null;
  gst_percent?: number;
  warranty_months?: number;
  description?: string;
  tags?: string[];
  is_active?: boolean;
  is_featured?: boolean;
  /** null = inherit group default */
  show_in_unbilled_order_list?: boolean | null;
  /** Net weight per sale unit (kg) for transport planning */
  unit_weight_kg?: number | null;
  /** Sale units per packed box */
  units_per_box?: number | null;
  [key: string]: unknown;
};

export type ProductListParams = {
  search?: string;
  group?: string;
  category?: string;
  sales_only?: "true" | "false";
  status?: string;
  /** Filter featured products: `"true"` | `"false"` | `"all"` */
  is_featured?: string;
  /** Filter by product type: `"individual"` | `"kit"` | `"all"` */
  product_type?: string;
  paginate?: string;
  page?: string;
  limit?: string;
  /** Comma-separated product ObjectIds */
  ids?: string;
  /** Comma-separated SKUs (uppercase-insensitive match) */
  skus?: string;
  /** Comma-separated HSN codes (uppercase-insensitive match) */
  hsn_codes?: string;
  [key: string]: string | undefined;
};

/** `/api/products` — manage catalog + trash. */
export const productsApi = medicaApi.injectEndpoints({
  endpoints: (build) => ({
    listProducts: build.query<unknown, ProductListParams | void>({
      query: (params) => ({
        url: "products",
        params: params ?? {},
      }),
      transformResponse: (raw: ApiEnvelope<unknown>) => unwrapEnvelope(raw),
      providesTags: [{ type: "Products", id: "LIST" }],
    }),
    listProductsDeleted: build.query<
      unknown,
      ProductListParams | void
    >({
      query: (params) => ({
        url: "products/deleted",
        params: params ?? {},
      }),
      transformResponse: (raw: ApiEnvelope<unknown>) => unwrapEnvelope(raw),
      providesTags: [{ type: "Products", id: "DELETED" }],
    }),
    getProduct: build.query<unknown, string>({
      query: (id) => `products/${id}`,
      transformResponse: (raw: ApiEnvelope<unknown>) => unwrapEnvelope(raw),
      providesTags: (_r, _e, id) => [{ type: "Products", id }],
    }),
    getProductMetaOptions: build.query<{
      groups: { _id: string; name: string }[];
      categories: { _id: string; name: string }[];
      brands: { _id: string; name: string }[];
      manufacturers: { _id: string; name: string }[];
      units: { _id: string; name: string; is_default?: boolean }[];
    }, void>({
      query: () => "products/meta-options",
      transformResponse: (raw: ApiEnvelope<any>) => unwrapEnvelope(raw),
      providesTags: ["Products"],
    }),
    createProduct: build.mutation<unknown, ProductWriteBody>({
      query: (body) => ({ url: "products", method: "POST", body }),
      transformResponse: (raw: ApiEnvelope<unknown>) => unwrapEnvelope(raw),
      invalidatesTags: [
        "Products",
        "ProductGroups",
        "ProductCategories",
        "ProductBrands",
        "ProductManufacturers",
      ],
    }),
    patchProduct: build.mutation<
      unknown,
      { id: string; patch: ProductWriteBody }
    >({
      query: ({ id, patch }) => ({
        url: `products/${id}`,
        method: "PATCH",
        body: patch,
      }),
      transformResponse: (raw: ApiEnvelope<unknown>) => unwrapEnvelope(raw),
      invalidatesTags: (_r, _e, arg) => [
        "Products",
        { type: "Products", id: arg.id },
        "ProductGroups",
        "ProductCategories",
        "ProductBrands",
        "ProductManufacturers",
      ],
    }),
    deleteProduct: build.mutation<unknown, string>({
      query: (id) => ({ url: `products/${id}`, method: "DELETE" }),
      transformResponse: (raw: ApiEnvelope<unknown>) => unwrapEnvelope(raw),
      invalidatesTags: (_r, _e, id) => [
        "Products",
        { type: "Products", id },
        { type: "Products", id: "LIST" },
        { type: "Products", id: "DELETED" },
      ],
    }),
    restoreProduct: build.mutation<unknown, string>({
      query: (id) => ({ url: `products/${id}/restore`, method: "POST" }),
      transformResponse: (raw: ApiEnvelope<unknown>) => unwrapEnvelope(raw),
      invalidatesTags: (_r, _e, id) => [
        "Products",
        { type: "Products", id },
        { type: "Products", id: "LIST" },
        { type: "Products", id: "DELETED" },
      ],
    }),
    bulkCreateProduct: build.mutation<unknown, ProductWriteBody[]>({
      query: (body) => ({
        url: "products/bulk",
        method: "POST",
        body,
      }),
      transformResponse: (raw: ApiEnvelope<unknown>) => unwrapEnvelope(raw),
      invalidatesTags: [
        "Products",
        "ProductGroups",
        "ProductCategories",
        "ProductBrands",
        "ProductManufacturers",
      ],
    }),
    bulkDeleteProducts: build.mutation<unknown, string[]>({
      query: (ids) => ({
        url: "products/bulk-delete",
        method: "POST",
        body: { ids },
      }),
      transformResponse: (raw: ApiEnvelope<unknown>) => unwrapEnvelope(raw),
      invalidatesTags: ["Products"],
    }),
  }),
});

export const {
  useListProductsQuery,
  useLazyListProductsQuery,
  useListProductsDeletedQuery,
  useLazyListProductsDeletedQuery,
  useGetProductQuery,
  useLazyGetProductQuery,
  useGetProductMetaOptionsQuery,
  useLazyGetProductMetaOptionsQuery,
  useCreateProductMutation,
  usePatchProductMutation,
  useDeleteProductMutation,
  useRestoreProductMutation,
  useBulkCreateProductMutation,
  useBulkDeleteProductsMutation,
} = productsApi;
