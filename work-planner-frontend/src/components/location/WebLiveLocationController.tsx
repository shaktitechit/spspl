"use client";

import { useGetUserSettingsQuery } from "@/store/api/workPlannerApiSlice";
import { useLiveLocationTracker } from "@/hooks/useLiveLocationTracker";

export function WebLiveLocationController({ userId }: { userId?: string }) {
  const safeUserId = String(userId || "").trim();
  const { data: settingsData } = useGetUserSettingsQuery(safeUserId, {
    skip: !safeUserId,
    pollingInterval: 5 * 60 * 1000,
  });

  const policies = (settingsData as { effectivePolicies?: Record<string, unknown> } | undefined)
    ?.effectivePolicies;
  const enabled = Boolean(safeUserId && policies?.liveTrackingEnabled);
  const intervalSeconds = Math.max(15, Number(policies?.liveTrackingIntervalSeconds || 60));

  useLiveLocationTracker({
    enabled,
    intervalSeconds,
    isGlobal: true,
  });

  return null;
}
