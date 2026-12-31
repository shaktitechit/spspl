"use client";

import React, { useState, useEffect } from "react";
import { X, UploadCloud, Link as LinkIcon, Smartphone, Loader2, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import {
  useCreateAppReleaseMutation,
  useUpdateAppReleaseMutation,
} from "@/store/api/appReleaseApiSlice";
import type {
  MobileAppRelease,
  AppPlatform,
  AppReleaseChannel,
  AppReleaseType,
} from "@/types/appRelease";

interface ReleaseFormModalProps {
  open: boolean;
  editingRelease: MobileAppRelease | null;
  onClose: () => void;
}

const APP_PRESETS = [
  { appName: "SPSPL Employee", packageName: "com.spspl.workplannerapp" },
  { appName: "Medica Employees", packageName: "in.medicaent.workplannerapp" },
] as const;

function getDefaultAppPreset() {
  if (typeof window !== "undefined") {
    const host = window.location.hostname.toLowerCase();
    if (host.includes("medica")) {
      return APP_PRESETS[1];
    }
    if (host.includes("spspl") || host.includes("shakti")) {
      return APP_PRESETS[0];
    }
  }
  const companyEnv = (process.env.NEXT_PUBLIC_COMPANY_NAME || "").toLowerCase();
  if (companyEnv.includes("medica")) {
    return APP_PRESETS[1];
  }
  return APP_PRESETS[0];
}

export function ReleaseFormModal({ open, editingRelease, onClose }: ReleaseFormModalProps) {
  const [createRelease, { isLoading: isCreating }] = useCreateAppReleaseMutation();
  const [updateRelease, { isLoading: isUpdating }] = useUpdateAppReleaseMutation();
  const isSubmitting = isCreating || isUpdating;

  const [appName, setAppName] = useState("SPSPL Employee");
  const [packageName, setPackageName] = useState("com.spspl.workplannerapp");
  const [platform, setPlatform] = useState<AppPlatform>("android");
  const [channel, setChannel] = useState<AppReleaseChannel>("production");
  const [versionName, setVersionName] = useState("");
  const [buildNumber, setBuildNumber] = useState("1");
  const [minSupportedVersion, setMinSupportedVersion] = useState("");
  const [isMandatory, setIsMandatory] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [releaseNotes, setReleaseNotes] = useState("");
  const [releaseType, setReleaseType] = useState<AppReleaseType>("file");
  const [downloadUrl, setDownloadUrl] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  useEffect(() => {
    if (!open) return;
    if (editingRelease) {
      const fallback = getDefaultAppPreset();
      setAppName(editingRelease.app_name || fallback.appName);
      setPackageName(editingRelease.package_name || fallback.packageName);
      setPlatform(editingRelease.platform || "android");
      setChannel(editingRelease.channel || "production");
      setVersionName(editingRelease.version_name || "");
      setBuildNumber(String(editingRelease.build_number || 1));
      setMinSupportedVersion(editingRelease.min_supported_version || "");
      setIsMandatory(Boolean(editingRelease.is_mandatory));
      setIsActive(editingRelease.is_active !== false);
      setTitle(editingRelease.title || "");
      setSlug(editingRelease.slug || "");
      setReleaseNotes(editingRelease.release_notes || "");
      setReleaseType(editingRelease.release_type || "file");
      setDownloadUrl(editingRelease.download_url || "");
      setSelectedFile(null);
    } else {
      const preset = getDefaultAppPreset();
      setAppName(preset.appName);
      setPackageName(preset.packageName);
      setPlatform("android");
      setChannel("production");
      setVersionName("");
      setBuildNumber("1");
      setMinSupportedVersion("");
      setIsMandatory(false);
      setIsActive(true);
      setTitle("");
      setSlug("");
      setReleaseNotes("");
      setReleaseType("file");
      setDownloadUrl("");
      setSelectedFile(null);
    }
  }, [open, editingRelease]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!title.trim()) {
      toast.error("Please enter a release title");
      return;
    }
    if (!versionName.trim()) {
      toast.error("Please enter a version name (e.g. 3.0.1)");
      return;
    }
    const parsedBuild = parseInt(buildNumber, 10);
    if (!Number.isFinite(parsedBuild) || parsedBuild < 1) {
      toast.error("Build number must be a positive integer");
      return;
    }

    if (releaseType === "file") {
      const hasExistingFile = Boolean(editingRelease?.file_attachment?.filename || editingRelease?.file_attachment?.attachment_id);
      if (!selectedFile && !hasExistingFile) {
        toast.error("Please select an APK/AAB/IPA build file to upload, or switch to URL mode");
        return;
      }
    } else if (!downloadUrl.trim()) {
      toast.error("Please enter a download or store URL");
      return;
    }

    const formData = new FormData();
    const fallback = getDefaultAppPreset();
    formData.append("app_name", appName.trim() || fallback.appName);
    formData.append("package_name", packageName.trim() || fallback.packageName);
    formData.append("platform", platform);
    formData.append("channel", channel);
    formData.append("version_name", versionName.trim());
    formData.append("build_number", String(parsedBuild));
    formData.append("min_supported_version", minSupportedVersion.trim());
    formData.append("is_mandatory", String(isMandatory));
    formData.append("is_active", String(isActive));
    formData.append("title", title.trim());
    if (slug.trim()) {
      formData.append("slug", slug.trim());
    }
    formData.append("release_notes", releaseNotes);
    formData.append("release_type", releaseType);
    if (releaseType !== "file") {
      formData.append("download_url", downloadUrl.trim());
    }
    if (selectedFile) {
      formData.append("file", selectedFile);
    }

    try {
      if (editingRelease) {
        await updateRelease({ id: editingRelease._id, body: formData }).unwrap();
        toast.success("Mobile app release updated");
      } else {
        await createRelease(formData).unwrap();
        toast.success("Mobile app release published");
      }
      onClose();
    } catch (err: any) {
      toast.error(err?.data?.message || err?.message || "Failed to save release");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
      <div className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-border bg-card shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-border bg-card px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Smartphone className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-foreground">
                {editingRelease ? "Edit App Release" : "Add New App Release"}
              </h2>
              <p className="text-xs text-muted">
                Publish mobile app builds and release notes for all users
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-muted hover:bg-surface-muted hover:text-foreground transition"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 p-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold text-muted">Quick Preset:</span>
            {APP_PRESETS.map((preset) => {
              const selected =
                appName === preset.appName && packageName === preset.packageName;
              return (
                <button
                  key={preset.packageName}
                  type="button"
                  onClick={() => {
                    setAppName(preset.appName);
                    setPackageName(preset.packageName);
                  }}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                    selected
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border bg-surface-muted text-muted hover:text-foreground"
                  }`}
                >
                  {preset.appName} ({preset.packageName})
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-foreground">
                App Name
              </label>
              <input
                type="text"
                value={appName}
                onChange={(e) => setAppName(e.target.value)}
                placeholder="SPSPL Employee"
                className="w-full rounded-xl border border-border bg-surface-muted px-3 py-2 text-sm text-foreground outline-none focus:border-primary"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-foreground">
                Package / Bundle ID
              </label>
              <input
                type="text"
                value={packageName}
                onChange={(e) => setPackageName(e.target.value)}
                placeholder="com.spspl.workplannerapp"
                className="w-full rounded-xl border border-border bg-surface-muted px-3 py-2 text-sm text-foreground outline-none focus:border-primary"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-foreground">
                Platform *
              </label>
              <select
                value={platform}
                onChange={(e) => setPlatform(e.target.value as AppPlatform)}
                className="w-full rounded-xl border border-border bg-surface-muted px-3 py-2 text-sm text-foreground outline-none focus:border-primary"
              >
                <option value="android">Android</option>
                <option value="ios">iOS</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-foreground">
                Channel
              </label>
              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value as AppReleaseChannel)}
                className="w-full rounded-xl border border-border bg-surface-muted px-3 py-2 text-sm text-foreground outline-none focus:border-primary"
              >
                <option value="production">Production</option>
                <option value="beta">Beta</option>
                <option value="internal">Internal</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-foreground">
                Version Name *
              </label>
              <input
                type="text"
                required
                value={versionName}
                onChange={(e) => setVersionName(e.target.value)}
                placeholder="3.0.1"
                className="w-full rounded-xl border border-border bg-surface-muted px-3 py-2 text-sm text-foreground outline-none focus:border-primary"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-foreground">
                Build Number *
              </label>
              <input
                type="number"
                required
                min={1}
                value={buildNumber}
                onChange={(e) => setBuildNumber(e.target.value)}
                placeholder="12"
                className="w-full rounded-xl border border-border bg-surface-muted px-3 py-2 text-sm text-foreground outline-none focus:border-primary"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-foreground">
                Release Title *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Location tracking & expense upload fixes"
                className="w-full rounded-xl border border-border bg-surface-muted px-3 py-2 text-sm text-foreground outline-none focus:border-primary"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-foreground">
                Min Supported Version (Optional)
              </label>
              <input
                type="text"
                value={minSupportedVersion}
                onChange={(e) => setMinSupportedVersion(e.target.value)}
                placeholder="e.g. 3.0.0"
                className="w-full rounded-xl border border-border bg-surface-muted px-3 py-2 text-sm text-foreground outline-none focus:border-primary"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-foreground">
              Distribution Source
            </label>
            <div className="grid grid-cols-3 gap-2 mb-3">
              {[
                { id: "file", label: "Upload Build File", icon: UploadCloud },
                { id: "direct_url", label: "Direct URL", icon: LinkIcon },
                { id: "store_url", label: "Play / App Store", icon: Smartphone },
              ].map((opt) => {
                const Icon = opt.icon;
                const active = releaseType === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setReleaseType(opt.id as AppReleaseType)}
                    className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                      active
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border bg-surface-muted text-muted hover:text-foreground"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {releaseType === "file" ? (
              <div className="rounded-xl border border-dashed border-border bg-surface-muted/60 p-4">
                <input
                  type="file"
                  accept=".apk,.aab,.ipa,application/vnd.android.package-archive,application/octet-stream"
                  onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                  className="block w-full text-xs text-muted file:mr-3 file:rounded-lg file:border-0 file:bg-primary/15 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-primary hover:file:bg-primary/25"
                />
                {selectedFile ? (
                  <p className="mt-2 text-xs font-medium text-foreground">
                    Selected: {selectedFile.name} ({(selectedFile.size / (1024 * 1024)).toFixed(2)} MB)
                  </p>
                ) : editingRelease?.file_attachment?.original_name ? (
                  <p className="mt-2 text-xs text-muted">
                    Current file: <span className="font-semibold text-foreground">{editingRelease.file_attachment.original_name}</span> (leave empty to keep)
                  </p>
                ) : (
                  <p className="mt-1.5 text-[11px] text-muted">
                    Supports .apk, .aab, or .ipa up to 200 MB
                  </p>
                )}
              </div>
            ) : (
              <input
                type="url"
                value={downloadUrl}
                onChange={(e) => setDownloadUrl(e.target.value)}
                placeholder={
                  releaseType === "store_url"
                    ? "https://play.google.com/store/apps/details?id=..."
                    : "https://expo.dev/artifacts/eas/..."
                }
                className="w-full rounded-xl border border-border bg-surface-muted px-3 py-2 text-sm text-foreground outline-none focus:border-primary"
              />
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-foreground">
              Public Share Slug (Optional)
            </label>
            <input
              type="text"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder={`${appName}-${platform}-v${versionName || "3.0.1"}-b${buildNumber || "1"}`
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, "-")
                .replace(/^-+|-+$/g, "")}
              className="w-full rounded-xl border border-border bg-surface-muted px-3 py-2 text-sm text-foreground outline-none focus:border-primary"
            />
            <p className="mt-1 text-[11px] text-muted">
              Used for public share link: /apps/
              {slug.trim() ||
                `${appName}-${platform}-v${versionName || "3.0.1"}-b${buildNumber || "1"}`
                  .toLowerCase()
                  .replace(/[^a-z0-9]+/g, "-")
                  .replace(/^-+|-+$/g, "")}
            </p>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-foreground">
              Release Notes / Changelog
            </label>
            <textarea
              rows={4}
              value={releaseNotes}
              onChange={(e) => setReleaseNotes(e.target.value)}
              placeholder="- Improved background GPS accuracy&#10;- Fixed expense receipt upload&#10;- Performance improvements"
              className="w-full rounded-xl border border-border bg-surface-muted px-3 py-2 text-sm text-foreground outline-none focus:border-primary"
            />
          </div>

          <div className="flex flex-wrap items-center gap-6 rounded-xl border border-border bg-surface-muted/50 px-4 py-3">
            <label className="flex items-center gap-2 text-xs font-semibold text-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="h-4 w-4 rounded border-border accent-primary"
              />
              Active (visible to all users)
            </label>

            <label className="flex items-center gap-2 text-xs font-semibold text-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={isMandatory}
                onChange={(e) => setIsMandatory(e.target.checked)}
                className="h-4 w-4 rounded border-border accent-rose-600"
              />
              <span className="flex items-center gap-1">
                <ShieldAlert className="h-3.5 w-3.5 text-rose-500" />
                Mandatory / Force Update
              </span>
            </label>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-border pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="rounded-xl border border-border px-4 py-2 text-xs font-semibold text-muted hover:bg-surface-muted hover:text-foreground transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex items-center gap-2 rounded-xl bg-primary px-5 py-2 text-xs font-bold text-primary-foreground shadow-sm hover:opacity-95 disabled:opacity-50 transition"
            >
              {isSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {editingRelease ? "Save Changes" : "Publish Release"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
