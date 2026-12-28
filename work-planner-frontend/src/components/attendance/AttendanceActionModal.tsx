"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, CheckCircle2, MapPin, RefreshCw, X, XCircle } from "lucide-react";
import { toast } from "sonner";
import {
  useEndBreakMutation,
  usePunchInMutation,
  usePunchOutMutation,
  useStartBreakMutation,
} from "@/store/api/attendanceApiSlice";
import type { TodayAttendanceStatus } from "@/types/attendance";

export type AttendanceActionType = "punch_in" | "punch_out" | "break_start" | "break_end";

function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function AttendanceActionModal({
  workspaceId,
  actionType,
  today,
  onClose,
}: {
  workspaceId: string;
  actionType: AttendanceActionType;
  today: TodayAttendanceStatus;
  onClose: () => void;
}) {
  const [punchIn, { isLoading: pIn }] = usePunchInMutation();
  const [punchOut, { isLoading: pOut }] = usePunchOutMutation();
  const [startBreak, { isLoading: bStart }] = useStartBreakMutation();
  const [endBreak, { isLoading: bEnd }] = useEndBreakMutation();

  const policy = today.policy;
  const needsSelfie =
    actionType === "punch_in" || actionType === "break_start"
      ? Boolean(policy?.requireSelfieOnCheckIn)
      : Boolean(policy?.requireSelfieOnCheckOut);
  const needsGeofence = Boolean(policy?.enforceGeofence ?? today.geofence?.enabled);

  const [selfieDataUrl, setSelfieDataUrl] = useState("");
  const [cameraError, setCameraError] = useState("");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [geoStatus, setGeoStatus] = useState<{
    loading: boolean;
    inside: boolean;
    message: string;
  }>({ loading: needsGeofence, inside: !needsGeofence, message: "" });

  const [workNote, setWorkNote] = useState("");
  const [breakType, setBreakType] = useState<"lunch" | "tea" | "personal" | "other">("lunch");

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  const startCamera = async () => {
    setCameraError("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError("Camera is not supported in this browser");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: 480, height: 360 },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch {
      setCameraError("Camera permission denied. Please allow camera access.");
    }
  };

  const fetchGps = () => {
    if (!navigator.geolocation) {
      if (needsGeofence) {
        setGeoStatus({ loading: false, inside: false, message: "GPS not supported" });
      }
      return;
    }
    setGeoStatus({
      loading: true,
      inside: !needsGeofence,
      message: "Fetching GPS location...",
    });
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setCoords({ lat, lng });

        const zones = policy?.allowedZones || [];
        if (!needsGeofence || zones.length === 0) {
          setGeoStatus({
            loading: false,
            inside: true,
            message: `Location acquired (${lat}, ${lng})`,
          });
          return;
        }

        let minDist = Infinity;
        let nearestName = "";
        let matched = false;
        for (const z of zones) {
          const d = haversineMeters(lat, lng, z.latitude, z.longitude);
          if (d < minDist) {
            minDist = d;
            nearestName = z.name;
          }
          if (d <= (z.radiusMeters || 200)) {
            matched = true;
            setGeoStatus({
              loading: false,
              inside: true,
              message: `Inside ${z.name} (${Math.round(d)}m / ${z.radiusMeters}m)`,
            });
            break;
          }
        }
        if (!matched) {
          setGeoStatus({
            loading: false,
            inside: false,
            message: `Outside geofence (${Math.round(minDist)}m from ${nearestName})`,
          });
        }
      },
      () => {
        setGeoStatus({
          loading: false,
          inside: !needsGeofence,
          message: needsGeofence
            ? "Unable to get GPS location. Allow location permission."
            : "GPS unavailable (optional)",
        });
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  useEffect(() => {
    if (needsSelfie && !selfieDataUrl) {
      void startCamera();
    }
    fetchGps();
    return () => stopCamera();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const capturePhoto = () => {
    if (!videoRef.current) return;
    const canvas = document.createElement("canvas");
    canvas.width = 320;
    canvas.height = 240;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
      setSelfieDataUrl(canvas.toDataURL("image/jpeg", 0.7));
    }
    stopCamera();
  };

  const selfieOk = !needsSelfie || Boolean(selfieDataUrl);
  const geoOk = !needsGeofence || (coords !== null && geoStatus.inside);
  const submitting = pIn || pOut || bStart || bEnd;
  const canSubmit = selfieOk && geoOk && !submitting;

  const titleMap: Record<AttendanceActionType, string> = {
    punch_in: "Confirm Punch In",
    punch_out: "Confirm Punch Out",
    break_start: "Confirm Start Break",
    break_end: "Confirm End Break",
  };

  const handleConfirm = async () => {
    try {
      if (actionType === "punch_in") {
        await punchIn({
          workspaceId,
          latitude: coords?.lat,
          longitude: coords?.lng,
          selfieDataUrl: selfieDataUrl || undefined,
        }).unwrap();
        toast.success("Punched in successfully");
      } else if (actionType === "punch_out") {
        await punchOut({
          workspaceId,
          dailyWorkEntry: workNote,
          latitude: coords?.lat,
          longitude: coords?.lng,
          selfieDataUrl: selfieDataUrl || undefined,
        }).unwrap();
        toast.success("Punched out successfully");
      } else if (actionType === "break_start") {
        await startBreak({
          workspaceId,
          type: breakType,
          latitude: coords?.lat,
          longitude: coords?.lng,
          selfieDataUrl: selfieDataUrl || undefined,
        }).unwrap();
        toast.success("Break started");
      } else {
        await endBreak({
          workspaceId,
          latitude: coords?.lat,
          longitude: coords?.lng,
          selfieDataUrl: selfieDataUrl || undefined,
        }).unwrap();
        toast.success("Break ended");
      }
      stopCamera();
      onClose();
    } catch (err: unknown) {
      const msg = (err as { data?: { message?: string } })?.data?.message || "Action failed";
      toast.error(msg);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <h3 className="text-sm font-bold text-foreground">{titleMap[actionType]}</h3>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="text-muted hover:text-foreground cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Location Verification */}
        {needsGeofence && (
          <div className="rounded-xl border border-border bg-surface-muted/40 p-3 text-xs space-y-2">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-bold">
                <MapPin className="h-3.5 w-3.5 text-primary" />
                Location Check
              </span>
              <button
                type="button"
                onClick={fetchGps}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline cursor-pointer"
              >
                <RefreshCw className={`h-3 w-3 ${geoStatus.loading ? "animate-spin" : ""}`} />
                Retry GPS
              </button>
            </div>
            <div className="flex items-center gap-2">
              {geoStatus.loading ? (
                <span className="text-muted">{geoStatus.message}</span>
              ) : geoStatus.inside ? (
                <span className="inline-flex items-center gap-1 text-emerald-500 font-semibold">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {geoStatus.message}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-rose-500 font-semibold">
                  <XCircle className="h-3.5 w-3.5" />
                  {geoStatus.message}
                </span>
              )}
            </div>
          </div>
        )}

        {/* Selfie Verification */}
        {needsSelfie && (
          <div className="rounded-xl border border-border bg-surface-muted/40 p-3 text-xs space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-bold">
                <Camera className="h-3.5 w-3.5 text-primary" />
                Selfie Verification
              </span>
              {selfieDataUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setSelfieDataUrl("");
                    void startCamera();
                  }}
                  className="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                >
                  Retake
                </button>
              )}
            </div>

            {cameraError ? (
              <div className="text-rose-500">{cameraError}</div>
            ) : selfieDataUrl ? (
              <img
                src={selfieDataUrl}
                alt="Selfie preview"
                className="h-40 w-full rounded-xl border border-border object-cover"
              />
            ) : (
              <div className="space-y-2">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="h-44 w-full rounded-xl border border-border object-cover bg-black"
                />
                <button
                  type="button"
                  onClick={capturePhoto}
                  className="w-full rounded-xl bg-primary/15 py-2 text-xs font-bold text-primary hover:bg-primary/25 cursor-pointer"
                >
                  Capture Selfie
                </button>
              </div>
            )}
          </div>
        )}

        {actionType === "break_start" && (
          <div>
            <label className="block text-xs font-semibold mb-1">Break Type</label>
            <select
              value={breakType}
              onChange={(e) =>
                setBreakType(e.target.value as "lunch" | "tea" | "personal" | "other")
              }
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
            >
              <option value="lunch">Lunch</option>
              <option value="tea">Tea</option>
              <option value="personal">Personal</option>
              <option value="other">Other</option>
            </select>
          </div>
        )}

        {actionType === "punch_out" && (
          <div>
            <label className="block text-xs font-semibold mb-1">
              Daily Work Summary (Optional)
            </label>
            <textarea
              rows={2}
              value={workNote}
              onChange={(e) => setWorkNote(e.target.value)}
              placeholder="What did you complete today?"
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs"
            />
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="rounded-xl border border-border px-4 py-2 text-xs font-semibold text-muted cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!canSubmit}
            onClick={handleConfirm}
            className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-40 cursor-pointer"
          >
            {submitting ? "Submitting..." : "Submit"}
          </button>
        </div>
      </div>
    </div>
  );
}
