"use client";

import { useSearchParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "@/lib/toast";
import {
  type PartyCategoryRecord,
  useListPartyCategoriesQuery,
  useGetPartyCategoryPartiesQuery,
  useAssociatePartyCategoryPartiesMutation,
  useListPartiesQuery,
} from "@/store/api";
import { PortalBusyOverlay } from "@/components/portal/shared/shell/PortalBusyOverlay";
import { ArrowLeft, Search, Plus, Trash2, Check, Tags, Users } from "lucide-react";

function extractId(val: any): string {
  if (!val) return "";
  if (typeof val === "string") return val;
  if (typeof val === "object" && val._id) return String(val._id);
  return String(val);
}

export type CategoryPartiesPageProps = {
  portalHome?: string;
};

export default function CategoryPartiesPage({
  portalHome = "/admin",
}: CategoryPartiesPageProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const categoryId = searchParams.get("categoryId") || "";
  const categoryName = searchParams.get("categoryName") || "Category";

  const { data: allCategoriesData } = useListPartyCategoriesQuery({
    limit: 1000,
    status: "all",
  });

  const allCategories = useMemo(
    () =>
      Array.isArray(allCategoriesData?.data)
        ? (allCategoriesData.data as PartyCategoryRecord[])
        : [],
    [allCategoriesData],
  );

  const categoryMap = useMemo(() => {
    const map = new Map<string, PartyCategoryRecord>();
    for (const c of allCategories) {
      if (c?._id) map.set(String(c._id), c);
    }
    return map;
  }, [allCategories]);

  const getPartyOtherCategory = useCallback(
    (party: any): { _id: string; name: string } | null => {
      if (!party) return null;
      const directCategoryId = extractId(party.category_id);
      if (!directCategoryId || directCategoryId === String(categoryId)) {
        return null;
      }
      const found = categoryMap.get(directCategoryId);
      return found ? { _id: String(found._id), name: found.name } : null;
    },
    [categoryMap, categoryId],
  );

  const { data: currentParties = [], isLoading: isLoadingParties } =
    useGetPartyCategoryPartiesQuery(categoryId, {
      skip: !categoryId,
    });

  const [partySearchQuery, setPartySearchQuery] = useState("");
  const [debouncedPartySearch, setDebouncedPartySearch] = useState("");

  useEffect(() => {
    const t = setTimeout(() => setDebouncedPartySearch(partySearchQuery), 350);
    return () => clearTimeout(t);
  }, [partySearchQuery]);

  const { data: partiesData, isLoading: isLoadingPartiesCatalog } =
    useListPartiesQuery({
      search: debouncedPartySearch,
      limit: "20",
    });

  const catalogParties = useMemo(() => {
    if (!partiesData) return [];
    if (Array.isArray(partiesData)) return partiesData;
    if (partiesData && typeof partiesData === "object") {
      const o = partiesData as any;
      if (Array.isArray(o.items)) return o.items;
      if (Array.isArray(o.data)) return o.data;
    }
    return [];
  }, [partiesData]);

  const [associateParties, { isLoading: isSavingParties }] =
    useAssociatePartyCategoryPartiesMutation();

  const currentPartyIdSet = useMemo(
    () => new Set(currentParties.map((p: any) => String(p._id))),
    [currentParties],
  );

  const handleAddParty = async (
    partyId: string,
    otherCategory: { _id: string; name: string } | null = null,
  ) => {
    const existingIds = currentParties.map((p: any) => String(p._id));
    if (existingIds.includes(partyId)) return;

    try {
      await associateParties({
        id: categoryId,
        partyIds: [...existingIds, partyId],
      }).unwrap();
      if (otherCategory) {
        toast.success(
          `Party moved from ${otherCategory.name} to ${categoryName}`,
        );
      } else {
        toast.success("Party added to category");
      }
    } catch (err: any) {
      toast.error(err?.data?.message || "Failed to add party");
    }
  };

  const handleRemoveParty = async (partyId: string) => {
    const existingIds = currentParties.map((p: any) => String(p._id));
    try {
      await associateParties({
        id: categoryId,
        partyIds: existingIds.filter((id: string) => id !== partyId),
      }).unwrap();
      toast.success("Party removed from category");
    } catch (err: any) {
      toast.error(err?.data?.message || "Failed to remove party");
    }
  };

  const handleGoBack = () => {
    router.push(`${portalHome}/parties?view=categories`);
  };

  return (
    <div className="space-y-4">
      <PortalBusyOverlay
        active={isLoadingParties || isSavingParties}
        message="Updating category parties..."
      />

      {/* Header */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={handleGoBack}
          className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-2 text-slate-700 shadow-sm transition hover:bg-slate-50 dark:border-white/10 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-white/5 cursor-pointer"
        >
          <ArrowLeft className="size-4" />
        </button>
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            Category Setup:{" "}
            <span className="text-blue-600 dark:text-blue-400">
              {categoryName}
            </span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Assign or remove parties associated with this category.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Associated Parties */}
        <div className="lg:col-span-6">
          <div className="rounded-xl border border-slate-200 bg-white shadow-sm dark:border-white/10 dark:bg-slate-900 overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-white/5 bg-slate-50/60 dark:bg-white/[0.02]">
              <div className="flex items-center gap-2">
                <Tags className="size-4 text-blue-600 dark:text-blue-400" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Assigned Parties ({currentParties.length})
                </h2>
              </div>
            </div>

            <div className="max-h-[520px] overflow-y-auto divide-y divide-slate-100 dark:divide-white/5">
              {currentParties.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-500">
                  No parties assigned to this category yet. Add parties from the
                  catalog on the right.
                </div>
              ) : (
                currentParties.map((p: any) => (
                  <div
                    key={p._id}
                    className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50/50 dark:hover:bg-white/5"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {p.party_name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {[
                          p.party_type,
                          p.billing_address?.city || p.district,
                          p.billing_address?.state || p.state,
                        ]
                          .filter(Boolean)
                          .join(" • ") || "—"}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveParty(String(p._id))}
                      disabled={isSavingParties}
                      className="inline-flex items-center gap-1 rounded border border-rose-200 px-2 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50 dark:border-rose-500/30 dark:text-rose-400 dark:hover:bg-rose-500/10 cursor-pointer shrink-0"
                    >
                      <Trash2 className="size-3" />
                      Remove
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Right: Add Parties Catalog */}
        <div className="lg:col-span-6">
          <div className="rounded-xl border border-slate-200 bg-white shadow-sm dark:border-white/10 dark:bg-slate-900 overflow-hidden">
            <div className="border-b border-slate-100 px-4 py-3 dark:border-white/5 bg-slate-50/60 dark:bg-white/[0.02] space-y-2">
              <div className="flex items-center gap-2">
                <Users className="size-4 text-emerald-600 dark:text-emerald-400" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Add Parties
                </h2>
              </div>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={partySearchQuery}
                  onChange={(e) => setPartySearchQuery(e.target.value)}
                  placeholder="Search parties by name, contact, GSTIN..."
                  className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs text-slate-900 outline-none focus:border-blue-500 dark:border-white/10 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="max-h-[470px] overflow-y-auto divide-y divide-slate-100 dark:divide-white/5">
              {isLoadingPartiesCatalog ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  Searching parties...
                </div>
              ) : catalogParties.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  No matching parties found.
                </div>
              ) : (
                catalogParties.map((p: any) => {
                  const pid = String(p._id);
                  const isAssigned = currentPartyIdSet.has(pid);
                  const otherCat = getPartyOtherCategory(p);

                  return (
                    <div
                      key={pid}
                      className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-slate-50/50 dark:hover:bg-white/5"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {p.party_name}
                          </span>
                          {otherCat ? (
                            <span className="inline-flex items-center rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 ring-1 ring-inset ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-500/20">
                              In: {otherCat.name}
                            </span>
                          ) : null}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {[
                            p.party_type,
                            p.billing_address?.city || p.district,
                            p.billing_address?.state || p.state,
                          ]
                            .filter(Boolean)
                            .join(" • ") || "—"}
                        </div>
                      </div>

                      {isAssigned ? (
                        <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400 shrink-0">
                          <Check className="size-3" />
                          Added
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleAddParty(pid, otherCat)}
                          disabled={isSavingParties}
                          className="inline-flex items-center gap-1 rounded border border-blue-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-blue-600 hover:bg-blue-50 dark:border-blue-500/30 dark:bg-slate-900 dark:text-blue-400 dark:hover:bg-blue-500/10 cursor-pointer shrink-0"
                        >
                          <Plus className="size-3" />
                          {otherCat ? "Move Here" : "Add"}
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
    </div>
  );
}
