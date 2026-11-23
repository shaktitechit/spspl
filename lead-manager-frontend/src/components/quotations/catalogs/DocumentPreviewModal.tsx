/**
 * @fileoverview Modal component for viewing PDF and image catalog documents with direct actions.
 * @module components/quotations/catalogs/DocumentPreviewModal
 */
"use client";

import React, { useState } from "react";
import {
  X,
  Download,
  ExternalLink,
  Copy,
  Check,
  FileText,
  Image as ImageIcon,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Tag,
  Package,
} from "lucide-react";
import {
  type CatalogDocumentRecord,
  useTrackCatalogDownloadMutation,
} from "@/store/api";
import { toast } from "@/lib/toast";
import { LEAD_MANAGER_SERVICE_URL } from "@/lib/env";

type Props = {
  document: CatalogDocumentRecord | null;
  isOpen: boolean;
  onClose: () => void;
};

export function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
}

export function DocumentPreviewModal({ document: doc, isOpen, onClose }: Props) {
  const [copied, setCopied] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [trackDownload] = useTrackCatalogDownloadMutation();

  if (!isOpen || !doc) return null;

  const isPdf =
    doc.mime_type === "application/pdf" ||
    doc.filename?.toLowerCase().endsWith(".pdf") ||
    doc.original_name?.toLowerCase().endsWith(".pdf");

  const isImage =
    doc.mime_type?.startsWith("image/") ||
    /\.(jpe?g|png|webp|gif|svg)$/i.test(doc.original_name || "");

  const fileEndpoint = doc._id ? `${LEAD_MANAGER_SERVICE_URL}/api/catalogs/${doc._id}/file` : null;
  const targetViewUrl = fileEndpoint || doc.url;
  const targetDownloadUrl = fileEndpoint ? `${fileEndpoint}?download=1` : (doc.download_url || doc.url);

  const handleCopyLink = async () => {
    const linkToCopy = fileEndpoint || doc.url;
    if (!linkToCopy) {
      toast.error("No accessible URL found for this document.");
      return;
    }
    try {
      await navigator.clipboard.writeText(linkToCopy);
      setCopied(true);
      toast.success("Document link copied to clipboard!");
      setTimeout(() => setCopied(false), 2500);
    } catch {
      toast.error("Failed to copy link.");
    }
  };

  const handleDownload = async () => {
    if (!targetDownloadUrl) {
      toast.error("Document download link is unavailable. Please re-upload this document.");
      return;
    }
    try {
      trackDownload(doc._id).unwrap().catch(() => {});
      window.open(targetDownloadUrl, "_blank");
      toast.success("Downloading document...");
    } catch {
      window.open(targetDownloadUrl, "_blank");
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/70 backdrop-blur-sm animate-fadeIn"
      role="dialog"
      aria-modal="true"
    >
      <div className="relative w-full max-w-5xl h-[92vh] flex flex-col bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50">
          <div className="flex items-center gap-3 min-w-0 pr-4">
            <div className="p-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 shrink-0">
              {isPdf ? (
                <FileText className="w-5 h-5" />
              ) : (
                <ImageIcon className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                {doc.title}
              </h2>
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="capitalize font-medium text-blue-600 dark:text-blue-400">
                  {doc.category.replace("_", " ")}
                </span>
                <span>•</span>
                <span>{formatBytes(doc.size)}</span>
                {doc.compression_ratio && doc.compression_ratio > 0 ? (
                  <span className="inline-flex items-center px-1.5 py-0.2 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                    Saved {doc.compression_ratio}%
                  </span>
                ) : null}
                {doc.code && (
                  <>
                    <span>•</span>
                    <span className="font-mono text-slate-600 dark:text-slate-300">
                      {doc.code}
                    </span>
                  </>
                )}
                {doc.download_count !== undefined && (
                  <>
                    <span>•</span>
                    <span>{doc.download_count} views/downloads</span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyLink}
              title="Copy shareable link"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-750 transition-colors shadow-xs"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">
                {copied ? "Copied!" : "Copy Link"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => targetViewUrl && window.open(targetViewUrl, "_blank")}
              title="Open in new window"
              className="p-1.5 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <ExternalLink className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handleDownload}
              title="Download file"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-600 rounded-lg transition-colors shadow-xs"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Download</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors ml-1"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content Viewer Body */}
        <div className="flex-1 relative overflow-auto bg-slate-100/60 dark:bg-slate-950 p-4 flex items-center justify-center">
          {isPdf ? (
            targetViewUrl ? (
              <iframe
                src={`${targetViewUrl}#toolbar=1&navpanes=0`}
                className="w-full h-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white"
                title={doc.title}
              />
            ) : (
              <div className="text-center p-8">
                <FileText className="w-12 h-12 text-slate-400 mx-auto mb-3" />
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  PDF document preview unavailable.
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Click download to view the document locally.
                </p>
              </div>
            )
          ) : isImage ? (
            <div className="relative w-full h-full flex flex-col items-center justify-center">
              {/* Image zoom controls toolbar */}
              <div className="absolute top-2 right-2 z-10 flex items-center gap-1 bg-white/90 dark:bg-slate-800/90 backdrop-blur-xs p-1 rounded-lg border border-slate-200 dark:border-slate-700 shadow-xs">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}
                  className="p-1 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 rounded"
                  title="Zoom Out"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="text-[11px] font-mono px-1.5 text-slate-600 dark:text-slate-300">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(3, z + 0.25))}
                  className="p-1 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 rounded"
                  title="Zoom In"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoom(1)}
                  className="p-1 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 rounded"
                  title="Reset Zoom"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="w-full h-full overflow-auto flex items-center justify-center p-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={targetViewUrl}
                  alt={doc.title}
                  style={{ transform: `scale(${zoom})`, transformOrigin: "center" }}
                  className="max-h-full max-w-full object-contain rounded-lg shadow-md transition-transform duration-150"
                />
              </div>
            </div>
          ) : (
            <div className="text-center p-8">
              <FileText className="w-12 h-12 text-slate-400 mx-auto mb-3" />
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                {doc.original_name}
              </p>
              <button
                type="button"
                onClick={handleDownload}
                className="mt-3 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg inline-flex items-center gap-1.5"
              >
                <Download className="w-4 h-4" />
                Download Document
              </button>
            </div>
          )}
        </div>

        {/* Footer info (description, tags, products) */}
        {(doc.description ||
          (doc.tags && doc.tags.length > 0) ||
          (doc.applicable_products && doc.applicable_products.length > 0)) && (
          <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-3 text-xs">
            {doc.description && (
              <p className="text-slate-600 dark:text-slate-300 line-clamp-1 max-w-lg">
                {doc.description}
              </p>
            )}

            <div className="flex items-center gap-2 flex-wrap ml-auto">
              {doc.tags &&
                doc.tags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px]"
                  >
                    <Tag className="w-2.5 h-2.5" />
                    {tag}
                  </span>
                ))}

              {doc.applicable_products && doc.applicable_products.length > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 text-[11px] font-medium">
                  <Package className="w-2.5 h-2.5" />
                  {doc.applicable_products.length} product
                  {doc.applicable_products.length > 1 ? "s" : ""} linked
                </span>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
