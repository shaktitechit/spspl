/**
 * @fileoverview Safely renders rich HTML or legacy plain-text content (Product Descriptions, Specs, etc.).
 * HTML output is sanitized and styled to stay compatible with Lead Manager quotations & PDFs.
 * @module components/portal/shared/ui/editor/RichTextDisplay
 */
"use client";

import React, { useMemo } from "react";
import {
  isNonEmptyRichText,
  isRichHtml,
  sanitizeRichHtml,
} from "./richText";

export { isNonEmptyRichText, isRichHtml, richHtmlToPlainText } from "./richText";

export type RichTextDisplayProps = {
  content?: string | null;
  className?: string;
  fallback?: React.ReactNode;
};

export function RichTextDisplay({
  content,
  className = "",
  fallback = null,
}: RichTextDisplayProps) {
  const sanitized = useMemo(() => {
    if (!content || !isNonEmptyRichText(content)) return "";
    return isRichHtml(content) ? sanitizeRichHtml(content) : content;
  }, [content]);

  if (!sanitized) {
    return fallback ? <>{fallback}</> : null;
  }

  if (isRichHtml(sanitized)) {
    return (
      <div
        className={`rich-text-content max-w-none overflow-x-auto text-sm leading-relaxed text-slate-800 dark:text-slate-100 break-words [&_table]:w-full [&_table]:border-collapse [&_table]:my-2 [&_th]:border [&_th]:border-slate-300 dark:[&_th]:border-slate-700 [&_th]:bg-slate-100 dark:[&_th]:bg-slate-800/80 [&_th]:px-2.5 [&_th]:py-1.5 [&_th]:text-left [&_th]:font-semibold [&_td]:border [&_td]:border-slate-300 dark:[&_td]:border-slate-700 [&_td]:px-2.5 [&_td]:py-1.5 [&_td]:text-left [&_h1]:text-lg [&_h1]:font-bold [&_h1]:mb-1.5 [&_h1]:mt-2 first:[&_h1]:mt-0 [&_h2]:text-base [&_h2]:font-bold [&_h2]:mb-1 [&_h2]:mt-2 first:[&_h2]:mt-0 [&_h3]:text-sm [&_h3]:font-bold [&_h3]:mb-1 [&_h3]:mt-1.5 first:[&_h3]:mt-0 [&_p]:mb-1.5 [&_p:last-child]:mb-0 [&_blockquote]:border-l-2 [&_blockquote]:border-blue-500/70 [&_blockquote]:pl-3 [&_blockquote]:italic [&_blockquote]:text-slate-600 dark:[&_blockquote]:text-slate-300 [&_blockquote]:my-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:my-1.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:my-1.5 [&_li]:my-0.5 [&_pre]:bg-slate-100 dark:[&_pre]:bg-slate-800 [&_pre]:p-2.5 [&_pre]:rounded-lg [&_pre]:overflow-x-auto [&_pre]:font-mono [&_pre]:text-xs [&_code]:font-mono [&_code]:text-xs [&_hr]:my-3 [&_hr]:border-slate-300 dark:[&_hr]:border-slate-700 [&_a]:text-blue-600 dark:[&_a]:text-blue-400 [&_a]:underline ${className}`}
        dangerouslySetInnerHTML={{ __html: sanitized }}
      />
    );
  }

  return (
    <div
      className={`rich-text-content text-sm text-slate-800 dark:text-slate-100 whitespace-pre-wrap break-words leading-relaxed ${className}`}
    >
      {sanitized}
    </div>
  );
}
