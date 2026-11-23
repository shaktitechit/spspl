/**
 * @fileoverview Card component for rendering a single catalog document in the grid.
 * @module components/quotations/catalogs/CatalogCard
 */
"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  FileText,
  Image as ImageIcon,
  Eye,
  Download,
  Copy,
  Check,
  Pencil,
  Trash2,
  Star,
  Tag,
  Package,
  Layers,
} from "lucide-react";
import {
  type CatalogDocumentRecord,
  useTrackCatalogDownloadMutation,
} from "@/store/api";
import { toast } from "@/lib/toast";
import { formatBytes } from "./DocumentPreviewModal";

type Props = {
  document: CatalogDocumentRecord;
  portalHome?: string;
  canManage?: boolean;
  onPreview: (doc: CatalogDocumentRecord) => void;
  onDelete: (id: string, title: string) => void;
};

const CATEGORY_STYLES: Record<string, { label: string; badge: string }> = {
  full_catalog: {
    label: "Catalog",
    badge: "bg-purple-50 text-purple-700 dark:bg-purple-950/50 dark:text-purple-300 border-purple-200 dark:border-purple-800",
  },
  brochure: {
    label: "Brochure",
    badge: "bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300 border-blue-200 dark:border-blue-800",
  },
  datasheet: {
    label: "Datasheet",
    badge: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800",
  },
  price_list: {
    label: "Price List",
    badge: "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300 border-amber-200 dark:border-amber-800",
  },
  certificate: {
    label: "Certificate",
    badge: "bg-teal-50 text-teal-700 dark:bg-teal-950/50 dark:text-teal-300 border-teal-200 dark:border-teal-800",
  },
  other: {
    label: "Other",
    badge: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700",
  },
};

export function CatalogCard({
  document: doc,
  portalHome = "/dashboard",
  canManage = false,
  onPreview,
  onDelete,
}: Props) {
  const [copied, setCopied] = useState(false);
  const [trackDownload] = useTrackCatalogDownloadMutation();

  const isPdf =
    doc.mime_type === "application/pdf" ||
    doc.filename?.toLowerCase().endsWith(".pdf") ||
    doc.original_name?.toLowerCase().endsWith(".pdf");

  const isImage =
    doc.mime_type?.startsWith("image/") ||
    /\.(jpe?g|png|webp|gif|svg)$/i.test(doc.original_name || "");

  const catStyle = CATEGORY_STYLES[doc.category] || CATEGORY_STYLES.other;

  const handleCopyLink = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!doc.url) {
      toast.error("No link available for this document");
      return;
    }
    try {
      await navigator.clipboard.writeText(doc.url);
      setCopied(true);
      toast.success("Document link copied!");
      setTimeout(() => setCopied(false), 2200);
    } catch {
      toast.error("Failed to copy link");
    }
  };

  const handleDownload = (e: React.MouseEvent) => {
    e.stopPropagation();
    const targetUrl = doc.download_url || doc.url;
    if (!targetUrl) {
      toast.error("Document download link is unavailable. Please re-upload.");
      return;
    }
    trackDownload(doc._id).unwrap().catch(() => {});
    window.open(targetUrl, "_blank");
    toast.success("Downloading document...");
  };

  return (
    <div className="group relative flex flex-col bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-blue-400 dark:hover:border-blue-500/50 shadow-xs hover:shadow-md transition-all duration-200 overflow-hidden">
      {/* Top Media / Thumbnail Preview Area */}
      <div
        onClick={() => onPreview(doc)}
        className="relative h-44 w-full bg-linear-to-b from-slate-100 to-slate-50 dark:from-slate-800/60 dark:to-slate-900 flex items-center justify-center cursor-pointer overflow-hidden border-b border-slate-100 dark:border-slate-800"
      >
        {isImage && doc.url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={doc.url}
            alt={doc.title}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          />
        ) : (
          <div className="flex flex-col items-center justify-center p-4 text-center">
            <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-800 shadow-xs text-blue-600 dark:text-blue-400 mb-2 group-hover:scale-110 transition-transform duration-200">
              {isPdf ? (
                <FileText className="w-8 h-8 text-rose-500" />
              ) : (
                <ImageIcon className="w-8 h-8 text-blue-500" />
              )}
            </div>
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {isPdf ? "PDF Document" : "Image File"}
            </span>
            <span className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 flex items-center gap-1">
              <span>{formatBytes(doc.size)}</span>
              {doc.compression_ratio && doc.compression_ratio > 0 ? (
                <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                  (-{doc.compression_ratio}%)
                </span>
              ) : null}
            </span>
          </div>
        )}

        {/* Hover quick preview button overlay */}
        <div className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onPreview(doc);
            }}
            className="p-2 rounded-full bg-white text-slate-900 shadow-md hover:scale-110 transition-transform"
            title="Preview"
          >
            <Eye className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="p-2 rounded-full bg-blue-600 text-white shadow-md hover:scale-110 transition-transform"
            title="Download"
          >
            <Download className="w-4 h-4" />
          </button>
        </div>

        {/* Badges on top of card thumbnail */}
        <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5 z-10">
          <span
            className={`px-2 py-0.5 text-[11px] font-medium rounded-md border backdrop-blur-xs ${catStyle.badge}`}
          >
            {catStyle.label}
          </span>
          {doc.is_featured && (
            <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded-md bg-amber-500 text-white flex items-center gap-0.5 shadow-xs">
              <Star className="w-2.5 h-2.5 fill-white" />
              Featured
            </span>
          )}
        </div>

        {!doc.is_active && (
          <div className="absolute top-2.5 right-2.5 z-10">
            <span className="px-2 py-0.5 text-[10px] font-semibold rounded-md bg-slate-800/80 text-slate-200 backdrop-blur-xs">
              Inactive
            </span>
          </div>
        )}
      </div>

      {/* Body Details */}
      <div className="p-4 flex-1 flex flex-col justify-between">
        <div>
          <div className="flex items-start justify-between gap-2 mb-1">
            <h3
              onClick={() => onPreview(doc)}
              className="text-sm font-semibold text-slate-900 dark:text-slate-100 hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer line-clamp-1 transition-colors"
              title={doc.title}
            >
              {doc.title}
            </h3>
          </div>

          {doc.code && (
            <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mb-1.5">
              Ref: {doc.code}
            </p>
          )}

          {doc.description && (
            <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 mb-3">
              {doc.description}
            </p>
          )}

          {/* Tags & Products badges */}
          <div className="flex flex-wrap items-center gap-1.5 my-2">
            {doc.tags &&
              doc.tags.slice(0, 3).map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                >
                  <Tag className="w-2.5 h-2.5" />
                  {tag}
                </span>
              ))}
            {doc.tags && doc.tags.length > 3 && (
              <span className="text-[10px] text-slate-400">
                +{doc.tags.length - 3} more
              </span>
            )}

            {doc.applicable_products && doc.applicable_products.length > 0 && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 font-medium ml-auto">
                <Package className="w-2.5 h-2.5" />
                {doc.applicable_products.length} product
                {doc.applicable_products.length > 1 ? "s" : ""}
              </span>
            )}
          </div>
        </div>

        {/* Card Footer Actions */}
        <div className="pt-3 mt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleCopyLink}
              title="Copy share link"
              className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
            >
              {copied ? (
                <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
            </button>
            <button
              type="button"
              onClick={handleDownload}
              title="Download file"
              className="p-1.5 text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
            >
              <Download className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onPreview(doc)}
              className="px-2 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-colors inline-flex items-center gap-1"
            >
              <Eye className="w-3.5 h-3.5" />
              Preview
            </button>

            {canManage && (
              <>
                <Link
                  href={`${portalHome}/quotations/catalogs/${doc._id}/edit`}
                  className="p-1.5 text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
                  title="Edit details"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </Link>
                <button
                  type="button"
                  onClick={() => onDelete(doc._id, doc.title)}
                  className="p-1.5 text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors"
                  title="Delete document"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
