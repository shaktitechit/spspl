"use client";

import { useSearchParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "@/lib/toast";
import {
  type ProductGroupRecord,
  useListProductGroupsQuery,
  useGetProductGroupProductsQuery,
  useAssociateProductGroupProductsMutation,
  useListProductsQuery,
  usePatchProductMutation,
} from "@/store/api";
import { useUnbilledVisibilityCatalog } from "@/components/portal/shared/products/useUnbilledVisibilityCatalog";
import { productRowShowInUnbilledList } from "@/components/portal/shared/products/productUnbilledVisibility";
import { PortalBusyOverlay } from "@/components/portal/shared/shell/PortalBusyOverlay";
import { ArrowLeft, Search, Plus, Trash2, Check, Package } from "lucide-react";

function extractId(val: any): string {
  if (!val) return "";
  if (typeof val === "string") return val;
  if (typeof val === "object" && (val._id || val.id)) return String(val._id || val.id);
  return String(val);
}

export type GroupProductsPageProps = {
  portalHome?: string;
};

export default function GroupProductsPage({
  portalHome = "/admin",
}: GroupProductsPageProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const groupId = searchParams.get("groupId") || "";
  const groupName = searchParams.get("groupName") || "Group";

  // Fetch all product groups to resolve other group mappings
  const { data: allGroupsData } = useListProductGroupsQuery({ limit: 1000 });
  const allGroups = useMemo(() => {
    return Array.isArray(allGroupsData?.data) ? (allGroupsData.data as ProductGroupRecord[]) : [];
  }, [allGroupsData]);

  const groupIdToNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const g of allGroups) {
      if (g?._id && g?.name) {
        map.set(String(g._id), g.name);
      }
    }
    return map;
  }, [allGroups]);

  const getProductOtherGroup = useCallback(
    (p: any): { _id?: string; name: string } | null => {
      if (!p) return null;
      const rawGroup = p.product_group;
      if (!rawGroup) return null;

      let gId = "";
      let gName = "";

      if (typeof rawGroup === "object") {
        gId = extractId(rawGroup._id || rawGroup.id);
        gName = rawGroup.name || "";
      } else if (typeof rawGroup === "string") {
        const trimmed = rawGroup.trim();
        if (groupIdToNameMap.has(trimmed)) {
          gId = trimmed;
          gName = groupIdToNameMap.get(trimmed)!;
        } else {
          const found = allGroups.find(
            (g) => g.name.toLowerCase() === trimmed.toLowerCase() || String(g._id) === trimmed
          );
          if (found) {
            gId = String(found._id);
            gName = found.name;
          } else {
            gName = trimmed;
          }
        }
      }

      if (gId && !gName && groupIdToNameMap.has(gId)) {
        gName = groupIdToNameMap.get(gId)!;
      }

      if (!gName && !gId) return null;

      const isCurrent =
        (gId && gId === String(groupId)) ||
        (gName && gName.toLowerCase() === groupName.toLowerCase());
      if (isCurrent) return null;

      return { _id: gId, name: gName || "Other Group" };
    },
    [allGroups, groupIdToNameMap, groupId, groupName]
  );

  // Fetch currently associated products
  const { data: currentProducts = [], isLoading: isLoadingCurrent, refetch } = useGetProductGroupProductsQuery(groupId, {
    skip: !groupId,
  });

  const currentIds = useMemo(() => {
    return new Set(currentProducts.map((p: any) => p._id));
  }, [currentProducts]);

  // Catalog search state
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchQuery), 300);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const { data: catalogData, isLoading: isLoadingCatalog } = useListProductsQuery({
    search: debouncedSearch,
    limit: "15",
  });

  const catalogProducts = useMemo(() => {
    if (!catalogData) return [];
    if (Array.isArray(catalogData)) return catalogData;
    if (catalogData && typeof catalogData === "object") {
      const o = catalogData as any;
      if (Array.isArray(o.items)) return o.items;
      if (Array.isArray(o.data)) return o.data;
    }
    return [];
  }, [catalogData]);

  const [associateProducts, { isLoading: isSavingAssociate }] =
    useAssociateProductGroupProductsMutation();
  const [patchProduct, { isLoading: isSavingPatch }] = usePatchProductMutation();
  const { catalog: visibilityCatalog } = useUnbilledVisibilityCatalog(Boolean(groupId));
  const isSaving = isSavingAssociate || isSavingPatch;

  const handleToggleUnbilled = async (productId: string, next: boolean) => {
    try {
      await patchProduct({
        id: productId,
        patch: { show_in_unbilled_order_list: next },
      }).unwrap();
      toast.success(next ? "Product included in Unbilled list" : "Product excluded from Unbilled list");
      refetch();
    } catch (err: unknown) {
      const e = err as { data?: { message?: string } };
      toast.error(e?.data?.message || "Failed to update product");
    }
  };

  const handleAddProduct = async (productId: string, otherGroup?: { name: string } | null) => {
    const existingIds = currentProducts.map((p: any) => p._id);
    if (existingIds.includes(productId)) return;

    try {
      await associateProducts({
        id: groupId,
        productIds: [...existingIds, productId],
      }).unwrap();
      if (otherGroup?.name) {
        toast.success(`Product transferred from "${otherGroup.name}" to "${groupName}"`);
      } else {
        toast.success("Product added to group");
      }
    } catch (err: any) {
      toast.error(err?.data?.message || "Failed to add product");
    }
  };

  const handleRemoveProduct = async (productId: string) => {
    const existingIds = currentProducts.map((p: any) => p._id);
    try {
      await associateProducts({
        id: groupId,
        productIds: existingIds.filter((id: string) => id !== productId),
      }).unwrap();
      toast.success("Product removed from group");
    } catch (err: any) {
      toast.error(err?.data?.message || "Failed to remove product");
    }
  };

  const handleGoBack = () => {
    router.push(`${portalHome}/products?view=groups`);
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center gap-3">
        <button
          onClick={handleGoBack}
          className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-2 text-slate-700 shadow-sm transition hover:bg-slate-50 dark:border-white/10 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-white/5 cursor-pointer"
        >
          <ArrowLeft className="size-4" />
        </button>
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            Products under: <span className="text-blue-600 dark:text-blue-400">{groupName}</span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            View associated products or search the catalog to add items to this group
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Side: Current Associations */}
        <div className="lg:col-span-7 space-y-3">
          <div className="rounded-xl border border-slate-200 bg-white shadow-sm dark:border-white/10 dark:bg-slate-900 overflow-hidden">
            <div className="border-b border-slate-100 p-4 dark:border-white/5 bg-slate-50/50 dark:bg-white/[0.01]">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Package className="size-4 text-slate-400" />
                Associated Products ({currentProducts.length})
              </h2>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-white/5 max-h-[60vh] overflow-y-auto min-h-[300px]">
              {isLoadingCurrent ? (
                <div className="p-8 text-center text-xs text-slate-500">Loading associated products...</div>
              ) : currentProducts.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">No products are currently associated with this group.</div>
              ) : (
                currentProducts.map((p: Record<string, unknown>) => {
                  const id = String(p._id ?? "");
                  const showInUnbilled = productRowShowInUnbilledList(p, visibilityCatalog);
                  const otherGroup = getProductOtherGroup(p);
                  return (
                  <div key={id} className="flex items-center justify-between gap-2 p-3.5 hover:bg-slate-50/50 dark:hover:bg-white/[0.01]">
                    <div className="min-w-0 pr-2 flex-1">
                      <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{String(p.product_name ?? "")}</p>
                      <p className="text-2xs text-slate-400 truncate">
                        {p.hsn_code ? `HSN: ${String(p.hsn_code)} | ` : ""}
                        Base Price: ₹{String(p.base_price ?? "0.00")}
                      </p>
                      {otherGroup && (
                        <div className="mt-1 flex flex-wrap items-center gap-1">
                          <span className="text-3xs font-medium text-amber-600 dark:text-amber-400">
                            Also mapped to:
                          </span>
                          <span className="inline-flex items-center gap-0.5 rounded bg-amber-50 px-1.5 py-0.5 text-3xs font-medium text-amber-700 border border-amber-200 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/20">
                            <Package className="size-2.5" />
                            {otherGroup.name}
                          </span>
                        </div>
                      )}
                    </div>
                    <label className="inline-flex shrink-0 items-center gap-1.5 text-2xs text-slate-600 dark:text-slate-400 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={showInUnbilled}
                        disabled={isSaving}
                        onChange={(e) => handleToggleUnbilled(id, e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-slate-300 dark:border-slate-600 text-blue-600 focus:ring-blue-500 focus:ring-offset-0 cursor-pointer"
                      />
                      Unbilled list
                    </label>
                    <button
                      onClick={() => handleRemoveProduct(id)}
                      className="inline-flex shrink-0 items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2 py-1 text-xs text-rose-700 shadow-sm transition hover:bg-rose-100 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-400 dark:hover:bg-rose-500/20 cursor-pointer"
                    >
                      <Trash2 className="size-3" />
                      Remove
                    </button>
                  </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Right Side: Catalog Search and Add */}
        <div className="lg:col-span-5 space-y-3">
          <div className="rounded-xl border border-slate-200 bg-white shadow-sm dark:border-white/10 dark:bg-slate-900 overflow-hidden">
            <div className="border-b border-slate-100 p-4 dark:border-white/5 bg-slate-50/50 dark:bg-white/[0.01]">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Add Products to Group</h2>
            </div>

            <div className="p-4 border-b border-slate-100 dark:border-white/5">
              <div className="relative">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search catalog products to add..."
                  className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-4 py-2 text-xs text-slate-800 outline-none focus:border-blue-500 dark:border-white/10 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-white/5 max-h-[50vh] overflow-y-auto">
              {isLoadingCatalog ? (
                <div className="p-8 text-center text-xs text-slate-500">Searching catalog...</div>
              ) : catalogProducts.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">No matching products found.</div>
              ) : (
                catalogProducts.map((p: any) => {
                  const isAssociated = currentIds.has(p._id);
                  const otherGroup = getProductOtherGroup(p);
                  return (
                    <div key={p._id} className="flex items-center justify-between p-3 hover:bg-slate-50/50 dark:hover:bg-white/[0.01]">
                      <div className="min-w-0 pr-4">
                        <p className="text-xs font-medium text-slate-900 dark:text-white truncate">{p.product_name}</p>
                        <p className="text-2xs text-slate-400 truncate">
                          {p.hsn_code ? `HSN: ${p.hsn_code} | ` : ""}
                          Base Price: ₹{String(p.base_price ?? "0.00")}
                        </p>
                        {otherGroup && (
                          <div className="mt-1 flex flex-wrap items-center gap-1">
                            <span className="text-3xs font-medium text-amber-600 dark:text-amber-400">
                              Mapped to:
                            </span>
                            <span
                              className="inline-flex items-center gap-0.5 rounded bg-amber-50 px-1.5 py-0.5 text-3xs font-medium text-amber-700 border border-amber-200 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/20"
                              title={`Currently in group "${otherGroup.name}"`}
                            >
                              <Package className="size-2.5" />
                              {otherGroup.name}
                            </span>
                          </div>
                        )}
                      </div>
                      {isAssociated ? (
                        <span className="inline-flex items-center gap-1 rounded bg-green-50 px-2 py-1 text-2xs font-semibold text-green-700 dark:bg-green-500/10 dark:text-green-400 shrink-0">
                          <Check className="size-2.5" />
                          Added
                        </span>
                      ) : (
                        <button
                          onClick={() => handleAddProduct(p._id, otherGroup)}
                          title={
                            otherGroup
                              ? `Transfer product from "${otherGroup.name}" to "${groupName}"`
                              : "Add product to group"
                          }
                          className="inline-flex items-center gap-1 rounded border border-blue-200 bg-white px-2 py-1 text-xs text-blue-700 shadow-sm transition hover:bg-slate-50 dark:border-white/10 dark:bg-slate-900 dark:text-blue-400 dark:hover:bg-white/5 cursor-pointer shrink-0"
                        >
                          <Plus className="size-3" />
                          {otherGroup ? "Transfer" : "Add"}
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>

      <PortalBusyOverlay active={isSaving} />
    </div>
  );
}
