"use client";

import React, { useEffect, useState } from "react";
import { Download, ExternalLink, FileText, Loader2, X } from "lucide-react";

export function formatBytes(bytes: number): string {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function getFileExtension(name: string): string {
  const parts = String(name || "").split(".");
  return parts.length > 1 ? parts[parts.length - 1].toUpperCase() : "FILE";
}

export function isPdfFile(name: string, mimeType: string): boolean {
  const m = (mimeType || "").toLowerCase();
  return m === "application/pdf" || name.toLowerCase().endsWith(".pdf");
}

export function isTextFile(name: string, mimeType: string): boolean {
  const m = (mimeType || "").toLowerCase();
  if (m.startsWith("text/") || m === "application/json") return true;
  return /\.(txt|csv|json|md|log|xml|yaml|yml)$/i.test(name);
}

export interface PreviewFileTarget {
  name: string;
  mimeType: string;
  size: number;
  viewUrl: string;
  downloadUrl?: string;
}

interface FilePreviewModalProps {
  file: PreviewFileTarget | null;
  onClose: () => void;
}

export function FilePreviewModal({ file, onClose }: FilePreviewModalProps) {
  const [textContent, setTextContent] = useState<string | null>(null);
  const [loadingText, setLoadingText] = useState(false);

  const isText = file ? isTextFile(file.name, file.mimeType) : false;

  useEffect(() => {
    if (!file || !isText) {
      setTextContent(null);
      return;
    }
    let active = true;
    setLoadingText(true);
    fetch(file.viewUrl)
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error("Failed to load preview"))))
      .then((txt) => {
        if (active) setTextContent(txt.slice(0, 100000));
      })
      .catch(() => {
        if (active) setTextContent("Unable to load text preview.");
      })
      .finally(() => {
        if (active) setLoadingText(false);
      });

    return () => {
      active = false;
    };
  }, [file, isText]);

  if (!file) return null;

  const mime = (file.mimeType || "").toLowerCase();
  const isImage = mime.startsWith("image/");
  const isVideo = mime.startsWith("video/");
  const isAudio = mime.startsWith("audio/");
  const isPdf = isPdfFile(file.name, file.mimeType);
  const ext = getFileExtension(file.name);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="rounded-md bg-primary/15 px-2 py-0.5 text-[10px] font-extrabold text-primary">
              {ext}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-foreground">{file.name}</p>
              <p className="text-[11px] text-muted">{formatBytes(file.size)}</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <a
              href={file.downloadUrl || file.viewUrl}
              download={file.name}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface-muted px-2.5 py-1.5 text-xs font-semibold text-foreground hover:opacity-90"
              title="Download"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Download</span>
            </a>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-muted hover:bg-surface-muted hover:text-foreground"
              title="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex flex-1 items-center justify-center overflow-auto bg-background/60 p-4">
          {isImage && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={file.viewUrl}
              alt={file.name}
              className="max-h-[75vh] max-w-full rounded-xl object-contain"
            />
          )}

          {isVideo && (
            <video
              controls
              preload="metadata"
              src={file.viewUrl}
              className="max-h-[75vh] w-full rounded-xl bg-black"
            />
          )}

          {isAudio && (
            <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 text-center">
              <p className="mb-3 truncate text-xs font-semibold text-foreground">{file.name}</p>
              <audio controls src={file.viewUrl} className="w-full" />
            </div>
          )}

          {isPdf && (
            <iframe
              src={file.viewUrl}
              title={file.name}
              className="h-[75vh] w-full rounded-xl border border-border bg-white"
            />
          )}

          {!isImage && !isVideo && !isAudio && !isPdf && isText && (
            <div className="h-[70vh] w-full overflow-auto rounded-xl border border-border bg-card p-4">
              {loadingText ? (
                <div className="flex h-full items-center justify-center">
                  <Loader2 className="h-6 w-6 animate-spin text-primary" />
                </div>
              ) : (
                <pre className="whitespace-pre-wrap break-words font-mono text-xs text-foreground">
                  {textContent}
                </pre>
              )}
            </div>
          )}

          {!isImage && !isVideo && !isAudio && !isPdf && !isText && (
            <div className="flex max-w-sm flex-col items-center rounded-2xl border border-border bg-card p-6 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/15 text-primary">
                <FileText className="h-6 w-6" />
              </div>
              <p className="text-sm font-bold text-foreground break-all">{file.name}</p>
              <p className="mt-1 text-xs text-muted">
                {ext} • {formatBytes(file.size)}
              </p>
              <p className="mt-3 text-xs text-muted">
                Inline preview is not available for this file format in the browser.
              </p>
              <a
                href={file.downloadUrl || file.viewUrl}
                download={file.name}
                target="_blank"
                rel="noreferrer"
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-bold text-white hover:opacity-90"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Open / Download File
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
