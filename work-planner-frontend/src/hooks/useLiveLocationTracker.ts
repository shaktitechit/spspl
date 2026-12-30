"use client";

import { useEffect, useRef } from "react";
import { sendLocationPing } from "@/lib/geolocationApi";

let activeWebWorkPlanId: string | undefined;
let globalTrackerCount = 0;

export function setActiveWebWorkPlanId(workPlanId?: string) {
  activeWebWorkPlanId = workPlanId || undefined;
}

export function useLiveLocationTracker({
  enabled,
  intervalSeconds = 60,
  workPlanId,
  isGlobal = false,
}: {
  enabled: boolean;
  intervalSeconds?: number;
  workPlanId?: string;
  isGlobal?: boolean;
}) {
  const lastPingAtRef = useRef<number>(0);

  useEffect(() => {
    if (!isGlobal && enabled && workPlanId) {
      activeWebWorkPlanId = workPlanId;
      return () => {
        if (activeWebWorkPlanId === workPlanId) {
          activeWebWorkPlanId = undefined;
        }
      };
    }
  }, [isGlobal, enabled, workPlanId]);

  useEffect(() => {
    if (!enabled || typeof window === "undefined" || !navigator.geolocation) return;

    if (isGlobal) {
      globalTrackerCount += 1;
    } else if (globalTrackerCount > 0) {
      // Global dashboard tracker is already active; avoid duplicate interval pings.
      return;
    }

    const intervalMs = Math.max(15, Number(intervalSeconds) || 60) * 1000;

    const pingOnce = (force = false) => {
      const now = Date.now();
      if (!force && now - lastPingAtRef.current < intervalMs * 0.8) {
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          lastPingAtRef.current = Date.now();
          void sendLocationPing({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
            work_plan_id: workPlanId || activeWebWorkPlanId,
            source: "live_tracking",
          });
        },
        () => {},
        { enableHighAccuracy: true, timeout: 8000, maximumAge: intervalMs }
      );
    };

    pingOnce(true);
    const timer = setInterval(() => pingOnce(false), intervalMs);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        pingOnce(false);
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);
    window.addEventListener("focus", handleVisibilityOrFocus);

    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
      window.removeEventListener("focus", handleVisibilityOrFocus);
      if (isGlobal) {
        globalTrackerCount = Math.max(0, globalTrackerCount - 1);
      }
    };
  }, [enabled, intervalSeconds, workPlanId, isGlobal]);
}
