"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Smartphone,
  Download,
  ExternalLink,
  Calendar,
  ShieldAlert,
  Loader2,
  Package,
  Copy,
  Check,
  ArrowLeft,
} from "lucide-react";
import { toast } from "sonner";
import { publicWorkPlannerApiOrigin, resolvePublicAssetUrl } from "@/lib/env";
import type { MobileAppRelease, AppPlatform } from "@/types/appRelease";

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

export function PublicAppsPage({ releaseId }: { releaseId?: string }) {
  const [releases, setReleases] = useState<MobileAppRelease[]>([]);
  const [singleRelease, setSingleRelease] = useState<MobileAppRelease | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [platformFilter, setPlatformFilter] = useState<AppPlatform | "all">("all");
  const [companyTitle, setCompanyTitle] = useState(
    process.env.NEXT_PUBLIC_COMPANY_NAME || "Mobile Apps"
  );
  const [companyLogoUrl, setCompanyLogoUrl] = useState(
    process.env.NEXT_PUBLIC_COMPANY_LOGO_URL
      ? resolvePublicAssetUrl(process.env.NEXT_PUBLIC_COMPANY_LOGO_URL)
      : ""
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const apiOrigin = publicWorkPlannerApiOrigin();

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/company-info");
        if (res.ok) {
          const json = await res.json();
          const info = json?.data;
          const name = info?.trade_name || info?.legal_name;
          const logo = info?.logo_url ? resolvePublicAssetUrl(info.logo_url) : "";
          const rawFavicon = info?.favicon_url || info?.logo_url;
          if (active && name) setCompanyTitle(name);
          if (active && logo) setCompanyLogoUrl(logo);
          if (active && typeof document !== "undefined") {
            if (name) {
              document.title = `${name} — Mobile Apps`;
            }
            if (rawFavicon) {
              let link: HTMLLinkElement | null = document.querySelector("link[rel*='icon']");
              if (!link) {
                link = document.createElement("link");
                link.rel = "shortcut icon";
                document.getElementsByTagName("head")[0]?.appendChild(link);
              }
              link.href = resolvePublicAssetUrl(rawFavicon);
            }
          }
        }
      } catch {
        // ignore
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    (async () => {
      try {
        if (releaseId) {
          const res = await fetch(
            `${apiOrigin}/api/app-releases/public/${encodeURIComponent(releaseId)}`
          );
          const json = await res.json();
          if (!res.ok || !json?.success || !json?.data) {
            throw new Error(json?.message || "App release not found");
          }
          if (active) setSingleRelease(json.data);
        } else {
          const qp = new URLSearchParams();
          if (platformFilter !== "all") qp.set("platform", platformFilter);
          qp.set("limit", "50");
          const res = await fetch(`${apiOrigin}/api/app-releases/public?${qp.toString()}`);
          const json = await res.json();
          if (!res.ok || !json?.success) {
            throw new Error(json?.message || "Failed to load app releases");
          }
          if (active) setReleases(json.data || []);
        }
      } catch (err: any) {
        if (active) setError(err?.message || "Could not load releases");
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [apiOrigin, releaseId, platformFilter]);

  const getPublicDownloadUrl = (rel: MobileAppRelease) => {
    if (rel.release_type === "file") {
      const key = rel.slug || rel._id;
      return `${apiOrigin}/api/app-releases/public/${key}/download`;
    }
    return rel.download_url || "";
  };

  const handleDownload = (rel: MobileAppRelease) => {
    const url = getPublicDownloadUrl(rel);
    if (!url) {
      toast.error("No download link configured");
      return;
    }
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const handleCopyShareLink = async (rel?: MobileAppRelease) => {
    if (typeof window === "undefined") return;
    const url = rel
      ? `${window.location.origin}/apps/${rel.slug || rel._id}`
      : `${window.location.origin}/apps`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(rel?._id || "all");
      toast.success("Share link copied to clipboard");
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      toast.error("Failed to copy link");
    }
  };

  const renderCard = (rel: MobileAppRelease) => {
    const sizeText = formatBytes(rel.file_attachment?.size);
    return (
      <div
        key={rel._id}
        className="rounded-2xl border border-border bg-card p-5 shadow-xs transition"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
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
                  Required Update
                </span>
              )}
            </div>

            <h3 className="text-base font-bold text-foreground">{rel.title}</h3>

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
              {rel.file_attachment?.original_name && (
                <span>
                  {rel.file_attachment.original_name}
                  {sizeText ? ` (${sizeText})` : ""}
                </span>
              )}
              {rel.package_name && <span>{rel.package_name}</span>}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleDownload(rel)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2.5 text-xs font-bold text-primary-foreground hover:opacity-95 transition"
            >
              {rel.release_type === "file" ? (
                <>
                  <Download className="h-4 w-4" />
                  Download App
                </>
              ) : (
                <>
                  <ExternalLink className="h-4 w-4" />
                  {rel.release_type === "store_url" ? "Open Store" : "Open Link"}
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => void handleCopyShareLink(rel)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border px-3 py-2.5 text-xs font-semibold text-foreground hover:bg-surface-muted transition"
            >
              {copiedId === rel._id ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Share
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            {companyLogoUrl ? (
              <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-surface-muted shadow-xs">
                <img
                  src={companyLogoUrl}
                  alt={companyTitle}
                  className="h-full w-full object-contain p-1"
                />
              </div>
            ) : (
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Smartphone className="h-5 w-5" />
              </div>
            )}
            <div className="min-w-0">
              <h1 className="truncate text-base font-extrabold text-foreground sm:text-lg">
                {companyTitle} — Mobile Apps
              </h1>
              <p className="text-xs text-muted">
                Official mobile app downloads & release notes
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {releaseId ? (
              <Link
                href="/apps"
                className="inline-flex items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-xs font-semibold text-foreground hover:bg-surface-muted"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                All Releases
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => void handleCopyShareLink()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-xs font-semibold text-foreground hover:bg-surface-muted"
              >
                {copiedId === "all" ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy Page Link
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-5 px-4 py-6 sm:px-6">
        {!releaseId && (
          <div className="flex items-center gap-2">
            <div className="flex items-center rounded-xl border border-border bg-card p-1">
              {(["all", "android", "ios"] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPlatformFilter(p)}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold capitalize transition ${
                    platformFilter === p
                      ? "bg-primary text-primary-foreground"
                      : "text-muted hover:text-foreground"
                  }`}
                >
                  {p === "all" ? "All Platforms" : p === "ios" ? "iOS" : "Android"}
                </button>
              ))}
            </div>
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center rounded-2xl border border-border bg-card py-16">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card py-16 text-center">
            <Package className="h-10 w-10 text-muted/60" />
            <h3 className="mt-3 text-sm font-bold text-foreground">{error}</h3>
            {releaseId && (
              <Link
                href="/apps"
                className="mt-3 rounded-xl bg-primary px-4 py-2 text-xs font-bold text-primary-foreground"
              >
                View All Mobile Releases
              </Link>
            )}
          </div>
        ) : releaseId ? (
          singleRelease ? (
            renderCard(singleRelease)
          ) : null
        ) : releases.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card py-16 text-center">
            <Package className="h-10 w-10 text-muted/60" />
            <h3 className="mt-3 text-sm font-bold text-foreground">
              No mobile app releases available yet
            </h3>
          </div>
        ) : (
          <div className="space-y-3">{releases.map(renderCard)}</div>
        )}
      </main>
    </div>
  );
}
