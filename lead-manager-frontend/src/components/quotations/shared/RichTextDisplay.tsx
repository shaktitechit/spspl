/**
 * @fileoverview Component to safely render rich text HTML content for Quotations, Terms & Product Specs.
 * @module components/portal/shared/quotations/RichTextDisplay
 */
"use client";

import React, { useMemo } from "react";
import {
  isNonEmptyRichText,
  isRichHtml,
  richHtmlToPlainText,
  sanitizeRichHtml,
} from "./richText";

export { isNonEmptyRichText, isRichHtml, richHtmlToPlainText };

type RichTextDisplayProps = {
  content: string;
  className?: string;
};

export function RichTextDisplay({ content, className = "" }: RichTextDisplayProps) {
  const sanitized = useMemo(() => {
    if (!isNonEmptyRichText(content)) return "";
    return isRichHtml(content) ? sanitizeRichHtml(content) : content;
  }, [content]);

  if (!sanitized) return null;

  if (isRichHtml(sanitized)) {
    return (
      <div
        className={`rich-text-content max-w-none overflow-x-auto text-xs leading-relaxed text-slate-800 dark:text-white break-words [&_table]:w-full [&_table]:border-collapse [&_table]:my-2 [&_th]:border [&_th]:border-slate-300 dark:[&_th]:border-slate-700 [&_th]:bg-slate-100 [&_th]:dark:bg-slate-800 [&_th]:p-1.5 [&_th]:text-left [&_th]:font-bold [&_td]:border [&_td]:border-slate-300 dark:[&_td]:border-slate-700 [&_td]:p-1.5 [&_td]:text-left [&_h1]:text-base [&_h1]:font-bold [&_h1]:mb-1 [&_h2]:text-sm [&_h2]:font-bold [&_h2]:mb-1 [&_h3]:text-xs [&_h3]:font-bold [&_h3]:mb-1 [&_p]:mb-1.5 [&_p:last-child]:mb-0 [&_blockquote]:border-l-2 [&_blockquote]:border-primary/60 [&_blockquote]:pl-3 [&_blockquote]:italic [&_blockquote]:my-1.5 [&_ul]:list-disc [&_ul]:pl-4 [&_ol]:list-decimal [&_ol]:pl-4 [&_pre]:bg-slate-100 dark:[&_pre]:bg-slate-800 [&_pre]:p-2 [&_pre]:rounded-md [&_hr]:my-2 [&_hr]:border-slate-300 dark:[&_hr]:border-slate-700 [&_a]:text-blue-600 dark:[&_a]:text-blue-400 [&_a]:underline ${className}`}
        dangerouslySetInnerHTML={{ __html: sanitized }}
      />
    );
  }

  return (
    <div className={`rich-text-content text-xs text-slate-800 dark:text-white whitespace-pre-wrap break-words leading-relaxed ${className}`}>
      {sanitized}
    </div>
  );
}
