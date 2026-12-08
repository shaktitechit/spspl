"use client";

import { useMemo } from "react";
import { useListPartyCategoriesQuery, type PartyCategoryRecord } from "@/store/api";
import { buildPartyCategoryResolver } from "@/lib/partyCategory";

export function usePartyCategoriesCatalog(
  enabled = true,
  status: "active" | "all" = "active",
) {
  const { data, isLoading } = useListPartyCategoriesQuery(
    { limit: 1000, status },
    { skip: !enabled },
  );
  const categories = useMemo(
    () =>
      (Array.isArray(data)
        ? data
        : Array.isArray((data as { data?: PartyCategoryRecord[] })?.data)
          ? (data as { data: PartyCategoryRecord[] }).data
          : []) as PartyCategoryRecord[],
    [data],
  );
  const resolver = useMemo(
    () => buildPartyCategoryResolver(categories),
    [categories],
  );
  return { categories, resolver, isLoading };
}
