"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Camera, Loader2, MapPin, UserCheck, X } from "lucide-react";
import { useGetUserSettingsQuery, useUploadWorkPlanAttachmentMutation } from "@/store/api/workPlannerApiSlice";
import { readSessionFromStorage } from "@/utils/authStorage";
import { reverseGeocodeCoords } from "@/lib/geolocationApi";
import { useAutoSelfieCamera } from "@/hooks/useAutoSelfieCamera";
import { GoogleMapLocationPicker } from "./GoogleMapLocationPicker";
import { toast } from "sonner";

export interface VisitCheckInModalProps {
  open: boolean;
  visitTitle: string;
  visitSubtitle?: string;
  defaultAddress?: string;
  isReviewScope: boolean;
  initialRemarks?: string;
  isSaving?: boolean;
  onClose: () => void;
  onConfirm: (payload: {
    lat?: number;
    lng?: number;
    address?: string;
    selfie_url?: string;
    in_progress_remarks?: string;
    location_source: "gps" | "manual_override";
  }) => Promise<void> | void;
}

export function VisitCheckInModal({
  open,
  visitTitle,
  visitSubtitle,
  defaultAddress = "",
  isReviewScope,
  initialRemarks = "",
  isSaving = false,
  onClose,
  onConfirm,
}: VisitCheckInModalProps) {
  const sessionUser = readSessionFromStorage()?.user;
  const userId = String(sessionUser?._id || (sessionUser as { id?: string })?.id || "");
  const { data: settingsData } = useGetUserSettingsQuery(userId, {
    skip: !open || !userId || isReviewScope,
  });
  const effectivePolicies: Record<string, any> =
    (settingsData as any)?.effectivePolicies || {};

  const geoRequired = !isReviewScope && Boolean(effectivePolicies.visitCheckInGeolocationRequired);
  const selfieRequired = !isReviewScope && Boolean(effectivePolicies.visitCheckInSelfieRequired);

  const [uploadAttachmentMut, { isLoading: uploading }] = useUploadWorkPlanAttachmentMutation();

  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [address, setAddress] = useState("");
  const [selfieFile, setSelfieFile] = useState<File | null>(null);
  const [selfiePreview, setSelfiePreview] = useState<string | null>(null);
  const [remarks, setRemarks] = useState("");
  const [capturingGps, setCapturingGps] = useState(false);
  const autoGeoRanRef = useRef(false);

  const captureGps = useCallback(() => {
    if (!navigator.geolocation) {
      toast.error("Geolocation is not supported by this browser.");
      return;
    }
    setCapturingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextLat = pos.coords.latitude;
        const nextLng = pos.coords.longitude;
        setLat(nextLat);
        setLng(nextLng);
        void reverseGeocodeCoords(nextLat, nextLng)
          .then((geo) => {
            if (geo?.formatted_address) setAddress(geo.formatted_address);
          })
          .finally(() => setCapturingGps(false));
      },
      () => {
        setCapturingGps(false);
        toast.error("Unable to capture GPS location. Please allow location access.");
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }, []);

  const { videoRef, cameraActive, cameraError, captureFrame, startCamera } = useAutoSelfieCamera({
    enabled: Boolean(open && !isReviewScope && selfieRequired && !selfieFile),
    onCaptureFile: (file, preview) => {
      setSelfieFile(file);
      setSelfiePreview(preview);
      if (!isReviewScope && lat === null) captureGps();
    },
  });

  useEffect(() => {
    if (!open) {
      autoGeoRanRef.current = false;
      return;
    }
    setLat(null);
    setLng(null);
    setAddress("");
    setSelfieFile(null);
    setSelfiePreview(null);
    setRemarks(initialRemarks || "");
  }, [open, initialRemarks]);

  useEffect(() => {
    if (!open || isReviewScope || !settingsData) return;
    if (geoRequired && !autoGeoRanRef.current) {
      autoGeoRanRef.current = true;
      captureGps();
    }
  }, [open, isReviewScope, settingsData, geoRequired, captureGps]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!isReviewScope) {
      if (geoRequired && (lat === null || lng === null)) {
        toast.error("Live GPS geolocation is required by your policy for Field Visit Check-In.");
        return;
      }
      if (selfieRequired && !selfieFile) {
        toast.error("Live selfie is required by your policy for Field Visit Check-In.");
        return;
      }
    }

    let selfieUrl: string | undefined;
    if (selfieFile) {
      const fd = new FormData();
      fd.append("file", selfieFile);
      const uploaded = await uploadAttachmentMut(fd).unwrap();
      selfieUrl = uploaded.url || uploaded.file_name || uploaded._id;
    }

    await onConfirm({
      lat: lat ?? undefined,
      lng: lng ?? undefined,
      address: address.trim() || undefined,
      selfie_url: selfieUrl,
      in_progress_remarks: remarks.trim() || undefined,
      location_source: isReviewScope ? "manual_override" : "gps",
    });
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4 backdrop-blur-xs"
      onClick={() => !isSaving && !uploading && onClose()}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg max-h-[92vh] flex flex-col overflow-hidden rounded-t-3xl sm:rounded-2xl border border-border bg-card shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <UserCheck className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-foreground">
                Visit Check-In
              </h2>
              <p className="text-xs text-muted">
                {visitTitle} {visitSubtitle ? `• ${visitSubtitle}` : ""} •{" "}
                {isReviewScope ? "Admin / Senior Manual Entry" : "My Scope"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-muted hover:bg-surface-muted cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {/* Location Section */}
          {isReviewScope ? (
            <GoogleMapLocationPicker
              label="Check-In Location (Google Map)"
              lat={lat}
              lng={lng}
              address={address}
              defaultAddress={defaultAddress}
              onChangeLocation={(next) => {
                setLat(next.lat);
                setLng(next.lng);
                setAddress(next.address);
              }}
            />
          ) : (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-surface-muted/40 p-3.5">
              <div className="flex items-center gap-2 min-w-0">
                <MapPin className="h-4 w-4 text-sky-500 shrink-0" />
                <div className="min-w-0">
                  <div className="font-bold text-foreground">
                    Check-In GPS {geoRequired ? "*" : "(Optional)"}
                  </div>
                  <div className="text-[11px] text-muted truncate">
                    {address
                      ? address
                      : lat !== null && lng !== null
                        ? `Lat: ${lat.toFixed(5)}, Lng: ${lng.toFixed(5)}`
                        : "No GPS location captured yet"}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={captureGps}
                disabled={capturingGps}
                className="shrink-0 rounded-lg bg-sky-500/15 px-3 py-1.5 text-xs font-bold text-sky-600 hover:bg-sky-500/25 cursor-pointer"
              >
                {capturingGps ? "Locating..." : "Capture GPS"}
              </button>
            </div>
          )}

          {/* Selfie / Photo Section */}
          <div className="space-y-2 rounded-xl border border-border bg-surface-muted/40 p-3.5">
            <div className="font-bold text-foreground">
              {isReviewScope
                ? "Upload Check-In Picture (Admin / Senior)"
                : `Check-In Live Selfie ${selfieRequired ? "*" : "(Optional)"}`}
            </div>
            {selfiePreview ? (
              <div className="flex items-center gap-3">
                <img
                  src={selfiePreview}
                  alt="Check-in preview"
                  className="h-24 w-24 rounded-xl object-cover border border-primary"
                />
                <button
                  type="button"
                  onClick={() => {
                    setSelfieFile(null);
                    setSelfiePreview(null);
                    if (!isReviewScope && selfieRequired) void startCamera();
                  }}
                  className="text-xs font-semibold text-rose-500 hover:underline cursor-pointer"
                >
                  Retake / Remove Photo
                </button>
              </div>
            ) : cameraActive && !isReviewScope ? (
              <div className="space-y-2">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full max-h-56 rounded-xl bg-black object-cover"
                />
                <button
                  type="button"
                  onClick={captureFrame}
                  className="w-full rounded-xl bg-primary py-2 text-xs font-bold text-primary-foreground cursor-pointer"
                >
                  Capture Selfie
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                {cameraError && <p className="text-[11px] text-amber-600">{cameraError}</p>}
                <label className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-border bg-card p-4 text-center cursor-pointer hover:border-primary transition">
                  <Camera className="h-6 w-6 text-primary mb-1" />
                  <span className="font-bold text-foreground">
                    {isReviewScope ? "Upload Picture from Device" : "Take / Capture Check-In Selfie"}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    capture={isReviewScope ? undefined : "user"}
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      setSelfieFile(file);
                      setSelfiePreview(URL.createObjectURL(file));
                      if (!isReviewScope && lat === null) captureGps();
                    }}
                  />
                </label>
              </div>
            )}
          </div>

          {/* Check-In Remarks */}
          <div className="space-y-1.5">
            <label className="font-bold text-foreground">Check-In Remarks (Optional)</label>
            <textarea
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              rows={3}
              placeholder="Add initial check-in notes..."
              className="w-full rounded-xl border border-border bg-surface-muted px-3 py-2 text-xs text-foreground outline-none focus:border-primary"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-border bg-surface-muted/50 px-5 py-3">
          <button
            type="button"
            disabled={isSaving || uploading}
            onClick={onClose}
            className="rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold text-foreground cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSaving || uploading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-5 py-2 text-xs font-bold text-primary-foreground shadow-sm cursor-pointer disabled:opacity-50"
          >
            {(isSaving || uploading) && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>Confirm Check-In</span>
          </button>
        </div>
      </form>
    </div>
  );
}
