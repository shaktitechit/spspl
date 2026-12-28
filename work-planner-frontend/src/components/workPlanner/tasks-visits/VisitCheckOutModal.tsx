"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Camera, CheckCircle2, ClipboardCheck, Loader2, MapPin, X } from "lucide-react";
import { useGetUserSettingsQuery, useUploadWorkPlanAttachmentMutation } from "@/store/api/workPlannerApiSlice";
import { readSessionFromStorage } from "@/utils/authStorage";
import { reverseGeocodeCoords } from "@/lib/geolocationApi";
import { useAutoSelfieCamera } from "@/hooks/useAutoSelfieCamera";
import { GoogleMapLocationPicker } from "./GoogleMapLocationPicker";
import type { VisitQuestionItem } from "@/utils/userWorkPlannerSettings";
import {
  VISIT_COMPLETION_QUESTIONS,
  type CompleteVisitAnswers,
} from "./ItemStatusRemarksModal";
import { toast } from "sonner";

const FALLBACK_QUESTIONS: VisitQuestionItem[] = VISIT_COMPLETION_QUESTIONS.map((q, idx) => ({
  _id: q.key,
  label: q.label,
  input_type: "boolean",
  options: [],
  expected_answer: "Yes",
  required: true,
  order: idx,
}));

export interface CustomQuestionAnswerPayload {
  question_id: string;
  label: string;
  input_type: string;
  expected_answer: string;
  answer: unknown;
}

export interface VisitCheckOutModalProps {
  open: boolean;
  visitTitle: string;
  visitSubtitle?: string;
  defaultAddress?: string;
  planOwnerId?: string;
  isReviewScope: boolean;
  initialOutcome?: string;
  initialVisitAnswers?: Partial<CompleteVisitAnswers>;
  isSaving?: boolean;
  onClose: () => void;
  onConfirm: (payload: {
    lat?: number;
    lng?: number;
    address?: string;
    selfie_url?: string;
    outcome?: string;
    completeVisit: true;
    visitAnswers?: CompleteVisitAnswers;
    visit_question_template?: string;
    custom_question_answers: CustomQuestionAnswerPayload[];
    location_source: "gps" | "manual_override";
  }) => Promise<void> | void;
}

export function VisitCheckOutModal({
  open,
  visitTitle,
  visitSubtitle,
  defaultAddress = "",
  planOwnerId,
  isReviewScope,
  initialOutcome = "",
  initialVisitAnswers,
  isSaving = false,
  onClose,
  onConfirm,
}: VisitCheckOutModalProps) {
  const sessionUser = readSessionFromStorage()?.user;
  const userId = String(sessionUser?._id || (sessionUser as { id?: string })?.id || "");
  const settingsTargetId = planOwnerId || userId;
  const { data: settingsData } = useGetUserSettingsQuery(settingsTargetId, {
    skip: !open || !settingsTargetId,
  });

  const effectivePolicies: Record<string, any> =
    (settingsData as any)?.effectivePolicies || {};
  const templateId = String((settingsData as any)?.visitQuestionTemplateId || "");
  const questions: VisitQuestionItem[] = useMemo(() => {
    const list = (settingsData as any)?.effectiveVisitQuestions;
    return Array.isArray(list) && list.length > 0 ? list : FALLBACK_QUESTIONS;
  }, [settingsData]);

  const geoRequired = !isReviewScope && Boolean(effectivePolicies.visitCheckOutGeolocationRequired);
  const selfieRequired = !isReviewScope && Boolean(effectivePolicies.visitCheckOutSelfieRequired);

  const [uploadAttachmentMut, { isLoading: uploading }] = useUploadWorkPlanAttachmentMutation();

  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [address, setAddress] = useState("");
  const [selfieFile, setSelfieFile] = useState<File | null>(null);
  const [selfiePreview, setSelfiePreview] = useState<string | null>(null);
  const [outcome, setOutcome] = useState("");
  const [answersMap, setAnswersMap] = useState<Record<string, any>>({});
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
    setOutcome(initialOutcome || "");
    const initMap: Record<string, any> = {};
    if (initialVisitAnswers) {
      Object.entries(initialVisitAnswers).forEach(([k, v]) => {
        if (typeof v === "boolean") initMap[k] = v;
      });
    }
    setAnswersMap(initMap);
  }, [open, initialOutcome, initialVisitAnswers]);

  useEffect(() => {
    if (!open || isReviewScope || !settingsData) return;
    if (geoRequired && !autoGeoRanRef.current) {
      autoGeoRanRef.current = true;
      captureGps();
    }
  }, [open, isReviewScope, settingsData, geoRequired, captureGps]);

  const qKey = (q: VisitQuestionItem, idx: number) => String(q._id || `q_${idx}`);

  const isQuestionAnswered = (q: VisitQuestionItem, idx: number): boolean => {
    const val = answersMap[qKey(q, idx)];
    if (q.input_type === "boolean") return typeof val === "boolean";
    return val !== undefined && val !== null && String(val).trim().length > 0;
  };

  const allRequiredQuestionsAnswered = questions.every(
    (q, idx) => !q.required || isQuestionAnswered(q, idx)
  );

  const isFormValid = useMemo(() => {
    if (!allRequiredQuestionsAnswered) return false;
    if (!isReviewScope) {
      if (geoRequired && (lat === null || lng === null)) return false;
      if (selfieRequired && !selfieFile) return false;
      if (!outcome.trim()) return false;
    }
    return true;
  }, [
    allRequiredQuestionsAnswered,
    isReviewScope,
    geoRequired,
    selfieRequired,
    lat,
    lng,
    selfieFile,
    outcome,
  ]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!isFormValid) return;

    let selfieUrl: string | undefined;
    if (selfieFile) {
      const fd = new FormData();
      fd.append("file", selfieFile);
      const uploaded = await uploadAttachmentMut(fd).unwrap();
      selfieUrl = uploaded.url || uploaded.file_name || uploaded._id;
    }

    const customAnswers: CustomQuestionAnswerPayload[] = questions.map((q, idx) => ({
      question_id: qKey(q, idx),
      label: q.label,
      input_type: q.input_type,
      expected_answer: q.expected_answer || "",
      answer: answersMap[qKey(q, idx)] ?? null,
    }));

    const legacyAnswers: CompleteVisitAnswers = {
      meeting_with_doctor: Boolean(answersMap.meeting_with_doctor),
      meeting_with_purchase: Boolean(answersMap.meeting_with_purchase),
      meeting_with_finance: Boolean(answersMap.meeting_with_finance),
      meeting_with_engineer: Boolean(answersMap.meeting_with_engineer),
      new_product_introduced: Boolean(answersMap.new_product_introduced),
      order_received: Boolean(answersMap.order_received),
    };

    await onConfirm({
      lat: lat ?? undefined,
      lng: lng ?? undefined,
      address: address.trim() || undefined,
      selfie_url: selfieUrl,
      outcome: outcome.trim() || "Completed",
      completeVisit: true,
      visitAnswers: legacyAnswers,
      visit_question_template: templateId || undefined,
      custom_question_answers: customAnswers,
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
        className="w-full sm:max-w-xl max-h-[92vh] flex flex-col overflow-hidden rounded-t-3xl sm:rounded-2xl border border-border bg-card shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600">
              <CheckCircle2 className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-foreground">
                Visit Check-Out &amp; Complete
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
              label="Check-Out Location (Google Map)"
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
                    Check-Out GPS {geoRequired ? "*" : "(Optional)"}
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
                ? "Upload Check-Out Picture (Admin / Senior)"
                : `Check-Out Live Selfie ${selfieRequired ? "*" : "(Optional)"}`}
            </div>
            {selfiePreview ? (
              <div className="flex items-center gap-3">
                <img
                  src={selfiePreview}
                  alt="Check-out preview"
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
                    {isReviewScope ? "Upload Picture from Device" : "Take / Capture Check-Out Selfie"}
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

          {/* Compulsory Visit Questions */}
          <div className="space-y-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-foreground">
                <ClipboardCheck className="h-4 w-4 text-emerald-600" />
                <span>Complete Visit Questions (Required)</span>
              </div>
              <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                Compulsory
              </span>
            </div>

            <div className="space-y-2.5">
              {questions.map((q, idx) => {
                const key = qKey(q, idx);
                const val = answersMap[key];
                return (
                  <div key={key} className="rounded-lg border border-border bg-card p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-foreground">
                        {idx + 1}. {q.label}{" "}
                        {q.required && <span className="text-rose-500">*</span>}
                      </span>
                      {q.expected_answer ? (
                        <span className="rounded bg-sky-500/10 px-2 py-0.5 text-[10px] font-bold text-sky-600">
                          Expected: {q.expected_answer}
                        </span>
                      ) : null}
                    </div>

                    {q.input_type === "boolean" ? (
                      <div className="flex gap-2">
                        {[true, false].map((opt) => (
                          <button
                            key={String(opt)}
                            type="button"
                            onClick={() => setAnswersMap((prev) => ({ ...prev, [key]: opt }))}
                            className={`rounded-lg px-3 py-1 text-xs font-bold cursor-pointer ${
                              val === opt
                                ? opt
                                  ? "bg-emerald-600 text-white"
                                  : "bg-rose-600 text-white"
                                : "bg-surface-muted text-muted"
                            }`}
                          >
                            {opt ? "Yes" : "No"}
                          </button>
                        ))}
                      </div>
                    ) : q.input_type === "select" ? (
                      <select
                        value={String(val || "")}
                        onChange={(e) =>
                          setAnswersMap((prev) => ({ ...prev, [key]: e.target.value }))
                        }
                        className="w-full rounded-lg border border-border bg-surface-muted px-3 py-1.5 text-xs text-foreground outline-none focus:border-primary"
                      >
                        <option value="">Select an option...</option>
                        {(q.options || []).map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type={q.input_type === "number" ? "number" : q.input_type === "date" ? "date" : "text"}
                        value={String(val ?? "")}
                        onChange={(e) =>
                          setAnswersMap((prev) => ({ ...prev, [key]: e.target.value }))
                        }
                        placeholder={q.expected_answer ? `Expected: ${q.expected_answer}` : "Enter answer..."}
                        className="w-full rounded-lg border border-border bg-surface-muted px-3 py-1.5 text-xs text-foreground outline-none focus:border-primary"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Outcome / Remarks */}
          <div className="space-y-1.5">
            <label className="font-bold text-foreground">
              Check-Out Outcome &amp; Remarks {!isReviewScope ? "*" : ""}
            </label>
            <textarea
              value={outcome}
              onChange={(e) => setOutcome(e.target.value)}
              rows={3}
              placeholder="Summarize meeting outcome and next steps..."
              className="w-full rounded-xl border border-border bg-surface-muted px-3 py-2 text-xs text-foreground outline-none focus:border-primary"
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-border bg-surface-muted/50 px-5 py-3">
          <span className="text-[11px] font-medium text-muted">
            {isFormValid ? "All required fields completed" : "Fill all required fields to enable Check Out"}
          </span>
          <div className="flex items-center gap-2">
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
              disabled={!isFormValid || isSaving || uploading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white shadow-sm cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {(isSaving || uploading) && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Check Out &amp; Complete</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
