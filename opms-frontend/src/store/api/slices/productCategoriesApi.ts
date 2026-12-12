import { medicaApi } from "../baseApi";
import { unwrapEnvelope, type ApiEnvelope } from "../unwrap";

export type ProductCategoryRecord = {
  _id: string;
  name: string;
  description?: string;
  is_active: boolean;
  is_featured?: boolean;
  is_included_in_sales_list?: "yes" | "no";
  createdAt?: string;
  updatedAt?: string;
};

export const productCategoriesApi = medicaApi.injectEndpoints({
  endpoints: (build) => ({
    listProductCategories: build.query<
      { data: ProductCategoryRecord[]; total: number; page: number; limit: number; pages: number },
      Record<string, string | number | undefined> | void
    >({
      query: (params) => ({
        url: "product-categories",
        params: params ?? {},
      }),
      transformResponse: (raw: ApiEnvelope<any>) => unwrapEnvelope(raw),
      providesTags: [{ type: "ProductCategories", id: "LIST" }],
    }),
    getProductCategory: build.query<ProductCategoryRecord, string>({
      query: (id) => `product-categories/${id}`,
      transformResponse: (raw: ApiEnvelope<ProductCategoryRecord>) =>
        unwrapEnvelope(raw) as ProductCategoryRecord,
      providesTags: (_r, _e, id) => [{ type: "ProductCategories", id }],
    }),
    createProductCategory: build.mutation<ProductCategoryRecord, Partial<ProductCategoryRecord>>({
      query: (body) => ({ url: "product-categories", method: "POST", body }),
      transformResponse: (raw: ApiEnvelope<ProductCategoryRecord>) =>
        unwrapEnvelope(raw) as ProductCategoryRecord,
      invalidatesTags: [{ type: "ProductCategories", id: "LIST" }, "Products"],
    }),
    patchProductCategory: build.mutation<
      ProductCategoryRecord,
      { id: string; patch: Partial<ProductCategoryRecord> }
    >({
      query: ({ id, patch }) => ({
        url: `product-categories/${id}`,
        method: "PATCH",
        body: patch,
      }),
      transformResponse: (raw: ApiEnvelope<ProductCategoryRecord>) =>
        unwrapEnvelope(raw) as ProductCategoryRecord,
      invalidatesTags: (_r, _e, arg) => [
        "ProductCategories",
        { type: "ProductCategories", id: arg.id },
        { type: "ProductCategories", id: "LIST" },
        "Products",
      ],
    }),
    deleteProductCategory: build.mutation<{ success: boolean }, string>({
      query: (id) => ({ url: `product-categories/${id}`, method: "DELETE" }),
      transformResponse: (raw: ApiEnvelope<any>) => unwrapEnvelope(raw),
      invalidatesTags: (_r, _e, id) => [
        "ProductCategories",
        { type: "ProductCategories", id },
        { type: "ProductCategories", id: "LIST" },
        "Products",
      ],
    }),
    bulkCreateProductCategories: build.mutation<any[], any[]>({
      query: (bodies) => ({ url: "product-categories/bulk", method: "POST", body: bodies }),
      transformResponse: (raw: ApiEnvelope<any[]>) => unwrapEnvelope(raw),
      invalidatesTags: [{ type: "ProductCategories", id: "LIST" }, "Products"],
    }),
    bulkDeleteProductCategories: build.mutation<any[], string[]>({
      query: (ids) => ({ url: "product-categories/bulk-delete", method: "POST", body: { ids } }),
      transformResponse: (raw: ApiEnvelope<any[]>) => unwrapEnvelope(raw),
      invalidatesTags: [{ type: "ProductCategories", id: "LIST" }, "Products"],
    }),
    getProductCategoryProducts: build.query<any[], string>({
      query: (id) => `product-categories/${id}/products`,
      transformResponse: (raw: ApiEnvelope<any[]>) => unwrapEnvelope(raw) ?? [],
      providesTags: (_r, _e, id) => [
        { type: "ProductCategories", id: `${id}-products` },
        "Products",
      ],
    }),
    associateProductCategoryProducts: build.mutation<
      { success: boolean; count: number },
      { id: string; productIds: string[] }
    >({
      query: ({ id, productIds }) => ({
        url: `product-categories/${id}/products`,
        method: "POST",
        body: { productIds },
      }),
      transformResponse: (raw: ApiEnvelope<any>) => unwrapEnvelope(raw),
      invalidatesTags: (_r, _e, arg) => [
        "Products",
        { type: "ProductCategories", id: `${arg.id}-products` },
      ],
    }),
  }),
});

export const {
  useListProductCategoriesQuery,
  useLazyListProductCategoriesQuery,
  useGetProductCategoryQuery,
  useLazyGetProductCategoryQuery,
  useCreateProductCategoryMutation,
  usePatchProductCategoryMutation,
  useDeleteProductCategoryMutation,
  useBulkCreateProductCategoriesMutation,
  useBulkDeleteProductCategoriesMutation,
  useGetProductCategoryProductsQuery,
  useLazyGetProductCategoryProductsQuery,
  useAssociateProductCategoryProductsMutation,
} = productCategoriesApi;
