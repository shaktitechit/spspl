"use client";

import React, { useState } from "react";
import {
  Smartphone,
  Plus,
  Download,
  ExternalLink,
  Pencil,
  Trash2,
  Search,
  ShieldAlert,
  CheckCircle2,
  EyeOff,
  Loader2,
  Package,
  Calendar,
  Share2,
  Link2,
} from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import {
  useGetAppReleasesQuery,
  useGetLatestAppReleaseQuery,
  useUpdateAppReleaseMutation,
} from "@/store/api/appReleaseApiSlice";
import { readSessionFromStorage, isWpAdmin } from "@/utils/authStorage";
import { WORK_PLANNER_SERVICE_URL, publicWorkPlannerApiOrigin } from "@/lib/env";
import type { MobileAppRelease, AppPlatform, AppReleaseChannel } from "@/types/appRelease";
import { ReleaseFormModal } from "./ReleaseFormModal";
import { DeleteReleaseModal } from "./DeleteReleaseModal";

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return "";
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${(bytes / 1024).toFixed(0)} KB`;
}

function formatDate(dateStr?: string): string {
  if (!dateStr) return "—";
  return new Date(dateStr).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function MobileReleasesPage() {
  const session = readSessionFromStorage();
  const adminRole = isWpAdmin(session?.user);

  const [platformFilter, setPlatformFilter] = useState<AppPlatform | "all">("all");
  const [channelFilter, setChannelFilter] = useState<AppReleaseChannel | "all">("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editingRelease, setEditingRelease] = useState<MobileAppRelease | null>(null);
  const [deletingRelease, setDeletingRelease] = useState<MobileAppRelease | null>(null);

  const { data: listData, isLoading } = useGetAppReleasesQuery({
    platform: platformFilter,
    channel: channelFilter,
    search: search.trim() || undefined,
    page,
    limit: 20,
  });

  const { data: latestAndroid } = useGetLatestAppReleaseQuery({
    platform: "android",
    channel: "production",
  });
  const { data: latestIos } = useGetLatestAppReleaseQuery({
    platform: "ios",
    channel: "production",
  });

  const [updateRelease] = useUpdateAppReleaseMutation();

  const handleDownload = (release: MobileAppRelease) => {
    if (release.release_type === "file") {
      const base = (WORK_PLANNER_SERVICE_URL || "").replace(/\/+$/, "");
      const token = session?.token || "";
      const url = `${base}/api/app-releases/${release._id}/download${
        token ? `?token=${encodeURIComponent(token)}` : ""
      }`;
      window.open(url, "_blank", "noopener,noreferrer");
      return;
    }

    if (release.download_url) {
      window.open(release.download_url, "_blank", "noopener,noreferrer");
      return;
    }

    toast.error("No download artifact or URL available for this release");
  };

  const handleCopyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${label} copied to clipboard`);
    } catch {
      toast.error("Failed to copy link");
    }
  };

  const getPublicSharePageUrl = (release?: MobileAppRelease) => {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const key = release ? release.slug || release._id : "";
    return release ? `${origin}/apps/${key}` : `${origin}/apps`;
  };

  const getPublicDirectDownloadUrl = (release: MobileAppRelease) => {
    if (release.release_type === "file") {
      const key = release.slug || release._id;
      return `${publicWorkPlannerApiOrigin()}/api/app-releases/public/${key}/download`;
    }
    return release.download_url || "";
  };

  const handleToggleActive = async (release: MobileAppRelease) => {
    try {
      await updateRelease({
        id: release._id,
        body: { is_active: !release.is_active },
      }).unwrap();
      toast.success(
        !release.is_active
          ? "Release activated for all users"
          : "Release hidden from users"
      );
    } catch (err: any) {
      toast.error(err?.data?.message || "Failed to update status");
    }
  };

  const releases = listData?.data || [];

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2.5 text-xl font-extrabold tracking-tight text-foreground sm:text-2xl">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Smartphone className="h-5 w-5" />
            </span>
            Mobile App Releases
          </h1>
          <p className="mt-1 text-xs text-muted sm:text-sm">
            Download the latest Medica Employees mobile app builds and view release notes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/apps"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-border bg-card px-3.5 py-2.5 text-xs font-semibold text-foreground hover:bg-surface-muted transition"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Public Page
          </Link>

          <button
            type="button"
            onClick={() => void handleCopyText(getPublicSharePageUrl(), "Public page link")}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-border bg-card px-3.5 py-2.5 text-xs font-semibold text-foreground hover:bg-surface-muted transition"
          >
            <Share2 className="h-3.5 w-3.5" />
            Copy Public Link
          </button>

          {adminRole && (
            <button
              type="button"
              onClick={() => {
                setEditingRelease(null);
                setFormOpen(true);
              }}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-primary-foreground shadow-sm hover:opacity-95 transition"
            >
              <Plus className="h-4 w-4" />
              Add App Release
            </button>
          )}
        </div>
      </div>

      {/* Latest Production Highlights */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {[
          { label: "Latest Android (Production)", platform: "android", data: latestAndroid?.release },
          { label: "Latest iOS (Production)", platform: "ios", data: latestIos?.release },
        ].map((card) => (
          <div
            key={card.platform}
            className="flex items-center justify-between gap-4 rounded-2xl border border-border bg-card p-4 shadow-xs"
          >
            <div className="min-w-0">
              <span className="text-[11px] font-bold uppercase tracking-wider text-primary">
                {card.label}
              </span>
              {card.data ? (
                <>
                  <div className="mt-1 flex items-center gap-2">
                    <h3 className="truncate text-base font-extrabold text-foreground">
                      v{card.data.version_name}
                    </h3>
                    <span className="rounded-md bg-surface-muted px-2 py-0.5 text-[11px] font-semibold text-muted">
                      Build {card.data.build_number}
                    </span>
                    {card.data.is_mandatory && (
                      <span className="rounded-md bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold text-rose-600 dark:text-rose-400">
                        Required
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-xs text-muted">{card.data.title}</p>
                </>
              ) : (
                <p className="mt-1 text-xs text-muted">No production release published yet.</p>
              )}
            </div>

            {card.data && (
              <button
                type="button"
                onClick={() => handleDownload(card.data!)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-primary/10 px-3.5 py-2 text-xs font-bold text-primary hover:bg-primary/20 transition"
              >
                {card.data.release_type === "file" ? (
                  <>
                    <Download className="h-3.5 w-3.5" />
                    Download
                  </>
                ) : (
                  <>
                    <ExternalLink className="h-3.5 w-3.5" />
                    Open Link
                  </>
                )}
              </button>
            )}
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-xl border border-border bg-surface-muted p-0.5">
            {(["all", "android", "ios"] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => {
                  setPlatformFilter(p);
                  setPage(1);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition ${
                  platformFilter === p
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted hover:text-foreground"
                }`}
              >
                {p === "all" ? "All Platforms" : p === "ios" ? "iOS" : "Android"}
              </button>
            ))}
          </div>

          <select
            value={channelFilter}
            onChange={(e) => {
              setChannelFilter(e.target.value as AppReleaseChannel | "all");
              setPage(1);
            }}
            className="rounded-xl border border-border bg-surface-muted px-3 py-1.5 text-xs font-semibold text-foreground outline-none"
          >
            <option value="all">All Channels</option>
            <option value="production">Production</option>
            <option value="beta">Beta</option>
            <option value="internal">Internal</option>
          </select>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search version, title, notes..."
            className="w-full rounded-xl border border-border bg-surface-muted py-1.5 pl-8 pr-3 text-xs text-foreground outline-none focus:border-primary"
          />
        </div>
      </div>

      {/* Releases List */}
      {isLoading ? (
        <div className="flex items-center justify-center rounded-2xl border border-border bg-card py-16">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
        </div>
      ) : releases.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card py-16 text-center">
          <Package className="h-10 w-10 text-muted/60" />
          <h3 className="mt-3 text-sm font-bold text-foreground">No app releases found</h3>
          <p className="mt-1 text-xs text-muted">
            {adminRole
              ? "Click 'Add App Release' to publish the first mobile build."
              : "No releases match your current filters."}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {releases.map((rel) => {
            const fileSize = formatBytes(rel.file_attachment?.size);
            return (
              <div
                key={rel._id}
                className={`rounded-2xl border bg-card p-5 transition ${
                  rel.is_active ? "border-border" : "border-amber-500/30 opacity-80"
                }`}
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="space-y-2 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-lg px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                          rel.platform === "android"
                            ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                            : "bg-blue-500/15 text-blue-600 dark:text-blue-400"
                        }`}
                      >
                        {rel.platform === "ios" ? "iOS" : "Android"}
                      </span>

                      <span className="rounded-lg bg-surface-muted px-2.5 py-0.5 text-[11px] font-bold capitalize text-foreground">
                        {rel.channel}
                      </span>

                      <span className="text-sm font-extrabold text-foreground">
                        {rel.app_name} v{rel.version_name}
                      </span>

                      <span className="text-xs font-medium text-muted">
                        (Build {rel.build_number})
                      </span>

                      {rel.is_mandatory && (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-rose-500/15 px-2 py-0.5 text-[11px] font-bold text-rose-600 dark:text-rose-400">
                          <ShieldAlert className="h-3 w-3" />
                          Mandatory Update
                        </span>
                      )}

                      {!rel.is_active && (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-600 dark:text-amber-400">
                          <EyeOff className="h-3 w-3" />
                          Hidden / Draft
                        </span>
                      )}
                    </div>

                    <h3 className="text-sm font-bold text-foreground">{rel.title}</h3>

                    {rel.release_notes && (
                      <p className="whitespace-pre-line text-xs leading-relaxed text-muted">
                        {rel.release_notes}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-4 pt-1 text-[11px] text-muted">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" />
                        Published {formatDate(rel.published_at || rel.createdAt)}
                      </span>
                      {rel.creator_snapshot?.name && (
                        <span>By {rel.creator_snapshot.name}</span>
                      )}
                      {rel.file_attachment?.original_name && (
                        <span>
                          File: {rel.file_attachment.original_name}
                          {fileSize ? ` (${fileSize})` : ""}
                        </span>
                      )}
                      {rel.min_supported_version && (
                        <span>Min Supported: v{rel.min_supported_version}</span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleDownload(rel)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-bold text-primary-foreground hover:opacity-95 transition"
                    >
                      {rel.release_type === "file" ? (
                        <>
                          <Download className="h-3.5 w-3.5" />
                          Download Build
                        </>
                      ) : (
                        <>
                          <ExternalLink className="h-3.5 w-3.5" />
                          {rel.release_type === "store_url" ? "Open Store" : "Open Link"}
                        </>
                      )}
                    </button>

                    {rel.is_active && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopyText(getPublicSharePageUrl(rel), "Share page link")
                          }
                          title="Copy public shareable page link"
                          className="inline-flex items-center gap-1 rounded-xl border border-border px-3 py-2 text-xs font-semibold text-foreground hover:bg-surface-muted transition"
                        >
                          <Share2 className="h-3.5 w-3.5" />
                          Share
                        </button>

                        {getPublicDirectDownloadUrl(rel) && (
                          <button
                            type="button"
                            onClick={() =>
                              void handleCopyText(
                                getPublicDirectDownloadUrl(rel),
                                "Direct download link"
                              )
                            }
                            title="Copy public direct download link"
                            className="inline-flex items-center gap-1 rounded-xl border border-border px-3 py-2 text-xs font-semibold text-foreground hover:bg-surface-muted transition"
                          >
                            <Link2 className="h-3.5 w-3.5" />
                            Copy Link
                          </button>
                        )}
                      </>
                    )}

                    {adminRole && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleToggleActive(rel)}
                          title={rel.is_active ? "Hide from users" : "Make active for all users"}
                          className="inline-flex items-center gap-1 rounded-xl border border-border px-3 py-2 text-xs font-semibold text-muted hover:bg-surface-muted hover:text-foreground transition"
                        >
                          {rel.is_active ? (
                            <>
                              <EyeOff className="h-3.5 w-3.5" />
                              Hide
                            </>
                          ) : (
                            <>
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                              Activate
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setEditingRelease(rel);
                            setFormOpen(true);
                          }}
                          className="inline-flex items-center gap-1 rounded-xl border border-border px-3 py-2 text-xs font-semibold text-foreground hover:bg-surface-muted transition"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
                        </button>

                        <button
                          type="button"
                          onClick={() => setDeletingRelease(rel)}
                          className="inline-flex items-center gap-1 rounded-xl border border-rose-500/30 px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-500/10 transition"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {listData && listData.pages > 1 && (
        <div className="flex items-center justify-between pt-2 text-xs text-muted">
          <span>
            Page {listData.page} of {listData.pages} ({listData.total} releases)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-border px-3 py-1.5 font-semibold disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= listData.pages}
              onClick={() => setPage((p) => p + 1)}
              className="rounded-lg border border-border px-3 py-1.5 font-semibold disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {/* Modals */}
      <ReleaseFormModal
        open={formOpen}
        editingRelease={editingRelease}
        onClose={() => {
          setFormOpen(false);
          setEditingRelease(null);
        }}
      />

      <DeleteReleaseModal
        release={deletingRelease}
        onClose={() => setDeletingRelease(null)}
      />
    </div>
  );
}
