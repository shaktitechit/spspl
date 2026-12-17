"use client";

import { useEffect, useMemo } from "react";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { setActiveWorkspaceId } from "@/store/slices/workspaceSlice";
import { useGetWorkspacesQuery } from "@/store/api/workspaceApiSlice";

export function useActiveWorkspace() {
  const dispatch = useAppDispatch();
  const activeWorkspaceId = useAppSelector((s) => s.workspace.activeWorkspaceId);
  const { data, isLoading, isFetching, refetch } = useGetWorkspacesQuery();

  const workspaces = useMemo(() => data?.data ?? [], [data]);

  const activeWorkspace = useMemo(() => {
    if (!workspaces.length) return null;
    if (activeWorkspaceId) {
      const found = workspaces.find((w) => w._id === activeWorkspaceId);
      if (found) return found;
    }
    return workspaces[0];
  }, [workspaces, activeWorkspaceId]);

  useEffect(() => {
    if (!isLoading && workspaces.length > 0) {
      const valid = workspaces.some((w) => w._id === activeWorkspaceId);
      if (!valid) {
        dispatch(setActiveWorkspaceId(workspaces[0]._id));
      }
    } else if (!isLoading && workspaces.length === 0 && activeWorkspaceId) {
      dispatch(setActiveWorkspaceId(null));
    }
  }, [isLoading, workspaces, activeWorkspaceId, dispatch]);

  return {
    workspaces,
    workspace: activeWorkspace,
    workspaceId: activeWorkspace?._id ?? null,
    isLoading,
    isFetching,
    refetch,
    selectWorkspace: (id: string) => dispatch(setActiveWorkspaceId(id)),
  };
}
