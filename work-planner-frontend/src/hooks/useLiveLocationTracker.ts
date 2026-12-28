"use client";

import { useEffect } from "react";
import { sendLocationPing } from "@/lib/geolocationApi";

export function useLiveLocationTracker({
  enabled,
  intervalSeconds = 60,
  workPlanId,
}: {
  enabled: boolean;
  intervalSeconds?: number;
  workPlanId?: string;
}) {
  useEffect(() => {
    if (!enabled || typeof window === "undefined" || !navigator.geolocation) return;

    const pingOnce = () => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          void sendLocationPing({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
            work_plan_id: workPlanId,
            source: "live_tracking",
          });
        },
        () => {},
        { enableHighAccuracy: true, timeout: 8000 }
      );
    };

    pingOnce();
    const ms = Math.max(15, Number(intervalSeconds) || 60) * 1000;
    const timer = setInterval(pingOnce, ms);
    return () => clearInterval(timer);
  }, [enabled, intervalSeconds, workPlanId]);
}
