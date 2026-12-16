"use client";

import { useCallback, useMemo, useState } from "react";

export function useTableSelection() {
  const [selectedMap, setSelectedMap] = useState<Record<string, boolean>>({});

  const selectedIds = useMemo(
    () => Object.keys(selectedMap).filter((id) => selectedMap[id]),
    [selectedMap],
  );

  const selectedCount = selectedIds.length;

  const isSelected = useCallback((id: string) => Boolean(selectedMap[id]), [selectedMap]);

  const toggleOne = useCallback((id: string) => {
    setSelectedMap((prev) => {
      const next = { ...prev };
      if (next[id]) delete next[id];
      else next[id] = true;
      return next;
    });
  }, []);

  const isAllSelected = useCallback(
    (ids: string[]) => ids.length > 0 && ids.every((id) => Boolean(selectedMap[id])),
    [selectedMap],
  );

  const isSomeSelected = useCallback(
    (ids: string[]) => ids.some((id) => Boolean(selectedMap[id])) && !ids.every((id) => Boolean(selectedMap[id])),
    [selectedMap],
  );

  const toggleMany = useCallback((ids: string[]) => {
    if (ids.length === 0) return;
    setSelectedMap((prev) => {
      const allSelected = ids.every((id) => Boolean(prev[id]));
      const next = { ...prev };
      if (allSelected) {
        ids.forEach((id) => {
          delete next[id];
        });
      } else {
        ids.forEach((id) => {
          next[id] = true;
        });
      }
      return next;
    });
  }, []);

  const selectMany = useCallback((ids: string[]) => {
    setSelectedMap((prev) => {
      const next = { ...prev };
      ids.forEach((id) => {
        next[id] = true;
      });
      return next;
    });
  }, []);

  const pruneIds = useCallback((idsToRemove: string[]) => {
    if (idsToRemove.length === 0) return;
    setSelectedMap((prev) => {
      const next = { ...prev };
      idsToRemove.forEach((id) => {
        delete next[id];
      });
      return next;
    });
  }, []);

  const clearSelection = useCallback(() => {
    setSelectedMap({});
  }, []);

  return {
    selectedMap,
    selectedIds,
    selectedCount,
    isSelected,
    isAllSelected,
    isSomeSelected,
    toggleOne,
    toggleMany,
    selectMany,
    pruneIds,
    clearSelection,
  };
}
