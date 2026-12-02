/**
 * @fileoverview Full-Featured Rich Text Editor Component for Product Descriptions & Specs.
 * Comparable to and 100% HTML-compatible with Lead Manager's Quotation RichTextEditor:
 * - History: Undo / Redo
 * - Typography: Paragraph, Headings (H1–H3), Blockquote, Code block
 * - Font Sizing: 10px, 12px, 14px, 16px, 18px, 24px
 * - Formatting: Bold, Italic, Underline, Strikethrough, Subscript, Superscript
 * - Alignment: Left, Center, Right, Justify
 * - Lists & Indentation: Bullet, Numbered, Outdent, Indent
 * - Colors: Curated text palette + custom hex picker
 * - Highlights: Curated background highlight palette + custom picker + clear fill
 * - Inserts: Hyperlinks (validated inline popover), Tables (preset sizes), Horizontal rule, Quote, Code
 * - Utilities: Safe paste sanitization, Clear formatting, Expand/Fullscreen toggle, Word & Char stats
 * @module components/portal/shared/ui/editor/RichTextEditor
 */
"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Subscript,
  Superscript,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  List,
  ListOrdered,
  Indent,
  Outdent,
  Link as LinkIcon,
  Unlink,
  Table as TableIcon,
  Minus,
  Quote,
  Code,
  Undo,
  Redo,
  RotateCcw,
  Palette,
  Highlighter,
  ChevronDown,
  X,
  Maximize2,
  Minimize2,
  Check,
} from "lucide-react";
import {
  isNonEmptyRichText,
  normalizeRichHtml,
  richHtmlToPlainText,
  sanitizeLinkHref,
  sanitizePastedHtml,
} from "./richText";

export type RichTextEditorProps = {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  className?: string;
  minHeight?: string;
  maxHeight?: string;
  disabled?: boolean;
  allowExpand?: boolean;
  /** Fires whenever an internal popover or expanded overlay opens/closes (useful for parent Escape guards). */
  onOverlayStateChange?: (open: boolean) => void;
};

const TEXT_COLORS = [
  { label: "Default", color: "inherit" },
  { label: "Dark Slate", color: "#0f172a" },
  { label: "Navy Blue", color: "#1e3a5f" },
  { label: "Primary Blue", color: "#2563eb" },
  { label: "Cyan", color: "#0891b2" },
  { label: "Emerald Green", color: "#16a34a" },
  { label: "Amber / Orange", color: "#d97706" },
  { label: "Rose Red", color: "#dc2626" },
  { label: "Purple", color: "#7c3aed" },
  { label: "Muted Gray", color: "#64748b" },
];

const HIGHLIGHT_COLORS = [
  { label: "None", color: "transparent" },
  { label: "Yellow", color: "#fef08a" },
  { label: "Soft Green", color: "#bbf7d0" },
  { label: "Soft Blue", color: "#bfdbfe" },
  { label: "Soft Pink", color: "#fbcfe8" },
  { label: "Soft Orange", color: "#fed7aa" },
  { label: "Soft Purple", color: "#e9d5ff" },
  { label: "Light Gray", color: "#e2e8f0" },
];

const TABLE_PRESETS = [
  { label: "2 × 2 Specs", cols: 2, rows: 2 },
  { label: "3 × 3 Specs", cols: 3, rows: 3 },
  { label: "2 × 4 Specs", cols: 2, rows: 4 },
  { label: "3 × 4 Specs", cols: 3, rows: 4 },
];

type ActivePopover = null | "color" | "highlight" | "link" | "table";

type ActiveMarks = {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strikeThrough: boolean;
  subscript: boolean;
  superscript: boolean;
  unorderedList: boolean;
  orderedList: boolean;
};

const DEFAULT_MARKS: ActiveMarks = {
  bold: false,
  italic: false,
  underline: false,
  strikeThrough: false,
  subscript: false,
  superscript: false,
  unorderedList: false,
  orderedList: false,
};

function buildTableHtml(cols: number, rows: number): string {
  const safeCols = Math.max(1, Math.min(8, cols));
  const safeRows = Math.max(1, Math.min(20, rows));
  const headers = Array.from({ length: safeCols }, (_, i) => {
    const label =
      safeCols === 2
        ? i === 0
          ? "Parameter"
          : "Specification"
        : i === 0
          ? "Parameter"
          : i === 1
            ? "Specification"
            : `Remarks ${i > 2 ? i - 1 : ""}`.trim();
    return `<th style="border:1px solid #cbd5e1;padding:5px 8px;text-align:left;">${label}</th>`;
  }).join("");

  const bodyRows = Array.from({ length: safeRows }, (_, r) => {
    const cells = Array.from({ length: safeCols }, (_, c) => {
      const placeholder =
        c === 0 ? `Spec ${r + 1}` : c === 1 ? "Value" : "Details";
      return `<td style="border:1px solid #cbd5e1;padding:5px 8px;">${placeholder}</td>`;
    }).join("");
    return `<tr>${cells}</tr>`;
  }).join("");

  return (
    `<table style="width:100%;border-collapse:collapse;margin:8px 0;border:1px solid #cbd5e1;font-size:12px;">` +
    `<thead><tr style="background:#f1f5f9;font-weight:bold;">${headers}</tr></thead>` +
    `<tbody>${bodyRows}</tbody></table><p><br></p>`
  );
}

export function RichTextEditor({
  value,
  onChange,
  placeholder = "Write product description, technical specifications, features, or tables...",
  className = "",
  minHeight = "150px",
  maxHeight = "340px",
  disabled = false,
  allowExpand = true,
  onOverlayStateChange,
}: RichTextEditorProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<HTMLDivElement>(null);
  const isUpdatingFromPropRef = useRef(false);
  const savedRangeRef = useRef<Range | null>(null);

  const [activePopover, setActivePopover] = useState<ActivePopover>(null);
  const [isExpanded, setIsExpanded] = useState(false);
  const [activeFormatBlock, setActiveFormatBlock] = useState("p");
  const [activeFontSize, setActiveFontSize] = useState("3");
  const [activeMarks, setActiveMarks] = useState<ActiveMarks>(DEFAULT_MARKS);
  const [linkInput, setLinkInput] = useState("https://");
  const [linkError, setLinkError] = useState("");

  // Notify parent when any popover or expanded overlay is open
  useEffect(() => {
    onOverlayStateChange?.(isExpanded || activePopover !== null);
  }, [isExpanded, activePopover, onOverlayStateChange]);

  // Close popovers on outside click
  useEffect(() => {
    if (!activePopover) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setActivePopover(null);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [activePopover]);

  // Capture Escape to close popover or expanded fullscreen before parent modal handles Escape
  useEffect(() => {
    if (!activePopover && !isExpanded) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (activePopover) {
        setActivePopover(null);
      } else if (isExpanded) {
        setIsExpanded(false);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [activePopover, isExpanded]);

  // Sync external value into contentEditable DOM (also re-sync on expand/collapse remount)
  useEffect(() => {
    if (!editorRef.current) return;
    const nextHtml = value || "";
    if (isUpdatingFromPropRef.current) {
      isUpdatingFromPropRef.current = false;
      if (editorRef.current.innerHTML !== nextHtml) {
        editorRef.current.innerHTML = nextHtml;
      }
      return;
    }
    if (editorRef.current.innerHTML !== nextHtml) {
      editorRef.current.innerHTML = nextHtml;
    }
  }, [value, isExpanded]);

  const saveSelection = useCallback(() => {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || !editorRef.current) return;
    const range = sel.getRangeAt(0);
    if (editorRef.current.contains(range.commonAncestorContainer)) {
      savedRangeRef.current = range.cloneRange();
    }
  }, []);

  const restoreSelection = useCallback(() => {
    if (!editorRef.current) return;
    editorRef.current.focus();
    const range = savedRangeRef.current;
    if (!range) return;
    const sel = window.getSelection();
    if (!sel) return;
    try {
      sel.removeAllRanges();
      sel.addRange(range);
    } catch {
      // Ignore stale range errors
    }
  }, []);

  const refreshActiveState = useCallback(() => {
    if (!editorRef.current) return;
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    if (!editorRef.current.contains(sel.anchorNode)) return;

    try {
      setActiveMarks({
        bold: document.queryCommandState("bold"),
        italic: document.queryCommandState("italic"),
        underline: document.queryCommandState("underline"),
        strikeThrough: document.queryCommandState("strikeThrough"),
        subscript: document.queryCommandState("subscript"),
        superscript: document.queryCommandState("superscript"),
        unorderedList: document.queryCommandState("insertUnorderedList"),
        orderedList: document.queryCommandState("insertOrderedList"),
      });
      const block = String(document.queryCommandValue("formatBlock") || "p")
        .replace(/[<>]/g, "")
        .toLowerCase();
      if (["p", "h1", "h2", "h3", "blockquote", "pre"].includes(block)) {
        setActiveFormatBlock(block);
      } else {
        setActiveFormatBlock("p");
      }
      const fs = String(document.queryCommandValue("fontSize") || "");
      if (/^[1-6]$/.test(fs)) {
        setActiveFontSize(fs);
      }
    } catch {
      // queryCommandState may throw in rare detached states
    }
  }, []);

  useEffect(() => {
    const onSelectionChange = () => refreshActiveState();
    document.addEventListener("selectionchange", onSelectionChange);
    return () => document.removeEventListener("selectionchange", onSelectionChange);
  }, [refreshActiveState]);

  const emitChange = useCallback(() => {
    if (!editorRef.current) return;
    isUpdatingFromPropRef.current = true;
    const cleanHtml = normalizeRichHtml(editorRef.current.innerHTML);
    onChange(cleanHtml);
  }, [onChange]);

  const execCmd = useCallback(
    (command: string, cmdValue: string | undefined = undefined) => {
      if (disabled || !editorRef.current) return;
      editorRef.current.focus();
      document.execCommand(command, false, cmdValue);
      emitChange();
      refreshActiveState();
    },
    [disabled, emitChange, refreshActiveState],
  );

  const handleBlockFormat = (tag: string) => {
    if (disabled || !editorRef.current) return;
    setActiveFormatBlock(tag);
    editorRef.current.focus();
    try {
      document.execCommand("formatBlock", false, `<${tag}>`);
    } catch {
      document.execCommand("formatBlock", false, tag);
    }
    emitChange();
    refreshActiveState();
  };

  const handleFontSize = (sizeStr: string) => {
    if (disabled) return;
    setActiveFontSize(sizeStr);
    execCmd("fontSize", sizeStr);
  };

  const handleApplyColor = (color: string) => {
    if (disabled) return;
    restoreSelection();
    if (color === "inherit") {
      execCmd("removeFormat");
    } else {
      execCmd("foreColor", color);
    }
    setActivePopover(null);
  };

  const handleApplyHighlight = (color: string) => {
    if (disabled) return;
    restoreSelection();
    if (color === "transparent") {
      execCmd("hiliteColor", "transparent");
    } else {
      execCmd("hiliteColor", color);
    }
    setActivePopover(null);
  };

  const handleOpenLinkPopover = () => {
    if (disabled) return;
    saveSelection();
    setLinkError("");
    setLinkInput("https://");
    setActivePopover((prev) => (prev === "link" ? null : "link"));
  };

  const handleConfirmLink = () => {
    const safeUrl = sanitizeLinkHref(linkInput);
    if (!safeUrl) {
      setLinkError("Enter a valid http(s)://, mailto:, or tel: link.");
      return;
    }
    restoreSelection();
    execCmd("createLink", safeUrl);
    // Ensure created links open safely in a new tab
    if (editorRef.current) {
      editorRef.current.querySelectorAll("a").forEach((anchor) => {
        anchor.setAttribute("target", "_blank");
        anchor.setAttribute("rel", "noopener noreferrer");
      });
      emitChange();
    }
    setLinkError("");
    setActivePopover(null);
  };

  const handleInsertTable = (cols: number, rows: number) => {
    if (disabled) return;
    restoreSelection();
    execCmd("insertHTML", buildTableHtml(cols, rows));
    setActivePopover(null);
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    const html = e.clipboardData?.getData("text/html");
    if (html) {
      e.preventDefault();
      const cleaned = sanitizePastedHtml(html);
      if (cleaned) {
        document.execCommand("insertHTML", false, cleaned);
        emitChange();
      }
    }
  };

  const stats = useMemo(() => {
    const plain = richHtmlToPlainText(value);
    if (!plain) return { words: 0, chars: 0 };
    const words = plain.split(/\s+/).filter(Boolean).length;
    return { words, chars: plain.length };
  }, [value]);

  const isEmpty = !isNonEmptyRichText(value);

  const toolBtnClass = (active = false) =>
    `rounded-lg p-1.5 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
      active
        ? "bg-blue-100 text-blue-700 dark:bg-blue-500/25 dark:text-blue-300"
        : "text-slate-700 hover:bg-slate-200 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
    }`;

  const editorCard = (
    <div
      ref={containerRef}
      className={`flex flex-col rounded-xl border border-slate-200/95 bg-white dark:border-white/15 dark:bg-slate-950 overflow-hidden shadow-2xs transition-all ${
        disabled ? "opacity-65 pointer-events-none" : ""
      } ${isExpanded ? "w-full max-w-5xl max-h-[90dvh] shadow-2xl" : className}`}
    >
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-1 border-b border-slate-200/90 bg-slate-50/90 px-2.5 py-1.5 dark:border-white/10 dark:bg-slate-900/90 shrink-0 select-none">
        {/* 1. History */}
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            disabled={disabled}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execCmd("undo")}
            title="Undo (Ctrl+Z)"
            className={toolBtnClass()}
          >
            <Undo className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={disabled}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execCmd("redo")}
            title="Redo (Ctrl+Y)"
            className={toolBtnClass()}
          >
            <Redo className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="h-4 w-px bg-slate-300 dark:bg-slate-700 mx-0.5" />

        {/* 2. Block Hierarchy */}
        <div className="relative">
          <select
            value={activeFormatBlock}
            disabled={disabled}
            onChange={(e) => handleBlockFormat(e.target.value)}
            className="h-7 rounded-lg border border-slate-200 bg-white px-2 pr-6 text-xs font-semibold text-slate-700 hover:border-slate-300 focus:border-blue-600 focus:outline-none dark:border-white/10 dark:bg-slate-800 dark:text-slate-200 appearance-none cursor-pointer"
            title="Paragraph Format"
          >
            <option value="p">Normal</option>
            <option value="h1">Heading 1</option>
            <option value="h2">Heading 2</option>
            <option value="h3">Heading 3</option>
            <option value="blockquote">Quote</option>
            <option value="pre">Code</option>
          </select>
          <ChevronDown className="pointer-events-none absolute right-1.5 top-2 h-3 w-3 text-slate-400" />
        </div>

        {/* 3. Font Size */}
        <div className="relative">
          <select
            value={activeFontSize}
            disabled={disabled}
            onChange={(e) => handleFontSize(e.target.value)}
            className="h-7 rounded-lg border border-slate-200 bg-white px-2 pr-6 text-xs font-semibold text-slate-700 hover:border-slate-300 focus:border-blue-600 focus:outline-none dark:border-white/10 dark:bg-slate-800 dark:text-slate-200 appearance-none cursor-pointer"
            title="Font Size"
          >
            <option value="1">10px</option>
            <option value="2">12px</option>
            <option value="3">14px</option>
            <option value="4">16px</option>
            <option value="5">18px</option>
            <option value="6">24px</option>
          </select>
          <ChevronDown className="pointer-events-none absolute right-1.5 top-2 h-3 w-3 text-slate-400" />
        </div>

        <div className="h-4 w-px bg-slate-300 dark:bg-slate-700 mx-0.5" />

        {/* 4. Text Formatting */}
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            disabled={disabled}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execCmd("bold")}
            title="Bold (Ctrl+B)"
            className={toolBtnClass(activeMarks.bold)}
          >
            <Bold className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={disabled}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execCmd("italic")}
            title="Italic (Ctrl+I)"
            className={toolBtnClass(activeMarks.italic)}
          >
            <Italic className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={disabled}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execCmd("underline")}
            title="Underline (Ctrl+U)"
            className={toolBtnClass(activeMarks.underline)}
          >
            <Underline className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={disabled}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execCmd("strikeThrough")}
            title="Strikethrough"
            className={toolBtnClass(activeMarks.strikeThrough)}
          >
            <Strikethrough className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={disabled}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execCmd("subscript")}
            title="Subscript (e.g. H₂O)"
            className={toolBtnClass(activeMarks.subscript)}
          >
            <Subscript className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={disabled}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execCmd("superscript")}
            title="Superscript (e.g. m²)"
            className={toolBtnClass(activeMarks.superscript)}
          >
            <Superscript className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="h-4 w-px bg-slate-300 dark:bg-slate-700 mx-0.5" />

        {/* 5. Colors & Highlights */}
        <div className="flex items-center gap-1 relative">
          <div className="relative">
            <button
              type="button"
              disabled={disabled}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                saveSelection();
                setActivePopover((prev) => (prev === "color" ? null : "color"));
              }}
              title="Text Color"
              className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white transition cursor-pointer border border-slate-200 dark:border-white/10"
            >
              <Palette className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
              <ChevronDown className="h-2.5 w-2.5 opacity-60" />
            </button>

            {activePopover === "color" && (
              <div className="absolute left-0 top-full z-50 mt-1 w-52 rounded-xl border border-slate-200 bg-white p-2.5 shadow-xl dark:border-white/10 dark:bg-slate-900">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                    Text Color
                  </span>
                  <button
                    type="button"
                    onClick={() => setActivePopover(null)}
                    className="text-slate-400 hover:text-slate-600 dark:hover:text-white"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
                <div className="grid grid-cols-5 gap-1.5 mb-2.5">
                  {TEXT_COLORS.map((tc) => (
                    <button
                      key={tc.color}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handleApplyColor(tc.color)}
                      style={{
                        backgroundColor:
                          tc.color === "inherit" ? "#0f172a" : tc.color,
                      }}
                      title={tc.label}
                      className="h-6 w-6 rounded-md border border-slate-200 dark:border-white/15 hover:scale-110 transition cursor-pointer"
                    />
                  ))}
                </div>
                <div className="flex items-center justify-between border-t border-slate-100 pt-2 dark:border-white/10">
                  <span className="text-[10px] text-slate-500">Custom Hex:</span>
                  <input
                    type="color"
                    onChange={(e) => handleApplyColor(e.target.value)}
                    className="h-6 w-8 rounded cursor-pointer border-0 p-0 bg-transparent"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="relative">
            <button
              type="button"
              disabled={disabled}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                saveSelection();
                setActivePopover((prev) =>
                  prev === "highlight" ? null : "highlight",
                );
              }}
              title="Highlight Background"
              className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-amber-700 bg-amber-50/70 hover:bg-amber-100 dark:text-amber-300 dark:bg-amber-950/40 dark:hover:bg-amber-900/60 transition cursor-pointer border border-amber-200/70 dark:border-amber-700/40"
            >
              <Highlighter className="h-3.5 w-3.5" />
              <ChevronDown className="h-2.5 w-2.5 opacity-60" />
            </button>

            {activePopover === "highlight" && (
              <div className="absolute left-0 top-full z-50 mt-1 w-52 rounded-xl border border-slate-200 bg-white p-2.5 shadow-xl dark:border-white/10 dark:bg-slate-900">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                    Highlight Fill
                  </span>
                  <button
                    type="button"
                    onClick={() => setActivePopover(null)}
                    className="text-slate-400 hover:text-slate-600 dark:hover:text-white"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
                <div className="grid grid-cols-4 gap-1.5 mb-2">
                  {HIGHLIGHT_COLORS.map((hc) => (
                    <button
                      key={hc.color}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handleApplyHighlight(hc.color)}
                      style={{
                        backgroundColor:
                          hc.color === "transparent" ? "#ffffff" : hc.color,
                      }}
                      title={hc.label}
                      className="h-6 w-full rounded-md border border-slate-200 dark:border-white/15 text-[9px] font-bold text-slate-700 hover:scale-105 transition cursor-pointer flex items-center justify-center"
                    >
                      {hc.color === "transparent" ? "None" : ""}
                    </button>
                  ))}
                </div>
                <div className="flex items-center justify-between border-t border-slate-100 pt-2 dark:border-white/10">
                  <span className="text-[10px] text-slate-500">Custom Fill:</span>
                  <input
                    type="color"
                    onChange={(e) => handleApplyHighlight(e.target.value)}
                    className="h-6 w-8 rounded cursor-pointer border-0 p-0 bg-transparent"
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="h-4 w-px bg-slate-300 dark:bg-slate-700 mx-0.5" />

        {/* 6. Alignment */}
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            disabled={disabled}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execCmd("justifyLeft")}
            title="Align Left"
            className={toolBtnClass()}
          >
            <AlignLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={disabled}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execCmd("justifyCenter")}
            title="Align Center"
            className={toolBtnClass()}
          >
            <AlignCenter className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={disabled}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execCmd("justifyRight")}
            title="Align Right"
            className={toolBtnClass()}
          >
            <AlignRight className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={disabled}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execCmd("justifyFull")}
            title="Justify"
            className={toolBtnClass()}
          >
            <AlignJustify className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="h-4 w-px bg-slate-300 dark:bg-slate-700 mx-0.5" />

        {/* 7. Lists & Indentation */}
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            disabled={disabled}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execCmd("insertUnorderedList")}
            title="Bullet List"
            className={toolBtnClass(activeMarks.unorderedList)}
          >
            <List className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={disabled}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execCmd("insertOrderedList")}
            title="Numbered List"
            className={toolBtnClass(activeMarks.orderedList)}
          >
            <ListOrdered className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={disabled}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execCmd("outdent")}
            title="Decrease Indent"
            className={toolBtnClass()}
          >
            <Outdent className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={disabled}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execCmd("indent")}
            title="Increase Indent"
            className={toolBtnClass()}
          >
            <Indent className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="h-4 w-px bg-slate-300 dark:bg-slate-700 mx-0.5" />

        {/* 8. Inserts: Links, Table, HR, Quote, Code */}
        <div className="flex items-center gap-0.5 relative">
          <div className="relative">
            <button
              type="button"
              disabled={disabled}
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleOpenLinkPopover}
              title="Insert Hyperlink"
              className={toolBtnClass(activePopover === "link")}
            >
              <LinkIcon className="h-3.5 w-3.5" />
            </button>

            {activePopover === "link" && (
              <div className="absolute right-0 sm:left-0 top-full z-50 mt-1 w-64 rounded-xl border border-slate-200 bg-white p-2.5 shadow-xl dark:border-white/10 dark:bg-slate-900">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                    Insert Hyperlink
                  </span>
                  <button
                    type="button"
                    onClick={() => setActivePopover(null)}
                    className="text-slate-400 hover:text-slate-600 dark:hover:text-white"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
                <input
                  type="url"
                  value={linkInput}
                  onChange={(e) => {
                    setLinkInput(e.target.value);
                    if (linkError) setLinkError("");
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleConfirmLink();
                    }
                  }}
                  placeholder="https://example.com"
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-blue-600 dark:border-white/15 dark:bg-slate-950 dark:text-slate-100"
                  autoFocus
                />
                {linkError && (
                  <p className="mt-1 text-[10px] text-rose-600 dark:text-rose-400">
                    {linkError}
                  </p>
                )}
                <div className="mt-2 flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setActivePopover(null)}
                    className="rounded-md px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmLink}
                    className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-700"
                  >
                    <Check className="h-3 w-3" /> Apply
                  </button>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={disabled}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execCmd("unlink")}
            title="Remove Hyperlink"
            className={toolBtnClass()}
          >
            <Unlink className="h-3.5 w-3.5" />
          </button>

          <div className="relative">
            <button
              type="button"
              disabled={disabled}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                saveSelection();
                setActivePopover((prev) => (prev === "table" ? null : "table"));
              }}
              title="Insert Specification Table"
              className={toolBtnClass(activePopover === "table")}
            >
              <TableIcon className="h-3.5 w-3.5" />
            </button>

            {activePopover === "table" && (
              <div className="absolute right-0 top-full z-50 mt-1 w-44 rounded-xl border border-slate-200 bg-white p-2 shadow-xl dark:border-white/10 dark:bg-slate-900">
                <div className="mb-1.5 flex items-center justify-between px-1">
                  <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                    Insert Table
                  </span>
                  <button
                    type="button"
                    onClick={() => setActivePopover(null)}
                    className="text-slate-400 hover:text-slate-600 dark:hover:text-white"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
                <div className="space-y-1">
                  {TABLE_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => handleInsertTable(preset.cols, preset.rows)}
                      className="w-full rounded-lg px-2 py-1.5 text-left text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/10 cursor-pointer"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={disabled}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => execCmd("insertHorizontalRule")}
            title="Insert Horizontal Divider"
            className={toolBtnClass()}
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={disabled}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => handleBlockFormat("blockquote")}
            title="Blockquote"
            className={toolBtnClass(activeFormatBlock === "blockquote")}
          >
            <Quote className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={disabled}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => handleBlockFormat("pre")}
            title="Code / Monospace Block"
            className={toolBtnClass(activeFormatBlock === "pre")}
          >
            <Code className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="h-4 w-px bg-slate-300 dark:bg-slate-700 mx-0.5" />

        {/* 9. Clear Formatting */}
        <button
          type="button"
          disabled={disabled}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => execCmd("removeFormat")}
          title="Clear Formatting"
          className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:text-rose-400 dark:hover:bg-rose-950/40 transition cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>

        {/* 10. Expand / Collapse */}
        {allowExpand && (
          <button
            type="button"
            disabled={disabled}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setIsExpanded((v) => !v)}
            title={isExpanded ? "Exit Full Editor (Esc)" : "Expand Full Editor"}
            className="ml-auto rounded-lg p-1.5 text-slate-600 hover:bg-slate-200 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white transition cursor-pointer"
          >
            {isExpanded ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </button>
        )}
      </div>

      {/* Editable Surface */}
      <div className="relative flex-1 min-h-0">
        <div
          ref={editorRef}
          contentEditable={!disabled}
          suppressContentEditableWarning
          onInput={emitChange}
          onBlur={emitChange}
          onPaste={handlePaste}
          onKeyUp={refreshActiveState}
          onMouseUp={refreshActiveState}
          style={{
            minHeight: isExpanded ? "55vh" : minHeight,
            maxHeight: isExpanded ? "72vh" : maxHeight,
          }}
          className="rich-text-editor-surface w-full p-3.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none overflow-y-auto leading-relaxed max-w-none [&_h1]:text-lg [&_h1]:font-bold [&_h1]:mb-1.5 [&_h1]:text-slate-900 dark:[&_h1]:text-white [&_h2]:text-base [&_h2]:font-bold [&_h2]:mb-1 [&_h2]:text-slate-800 dark:[&_h2]:text-white [&_h3]:text-sm [&_h3]:font-bold [&_h3]:mb-1 [&_p]:mb-1.5 [&_p:last-child]:mb-0 [&_blockquote]:border-l-2 [&_blockquote]:border-blue-500/70 [&_blockquote]:pl-3 [&_blockquote]:italic [&_blockquote]:my-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:my-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:my-1 [&_pre]:bg-slate-100 dark:[&_pre]:bg-slate-800 [&_pre]:p-2 [&_pre]:rounded-md [&_pre]:font-mono [&_pre]:text-xs [&_table]:w-full [&_table]:border-collapse [&_table]:my-2 [&_table_td]:border [&_table_td]:border-slate-300 dark:[&_table_td]:border-slate-700 [&_table_td]:p-1.5 [&_table_th]:border [&_table_th]:border-slate-300 dark:[&_table_th]:border-slate-700 [&_table_th]:bg-slate-100 dark:[&_table_th]:bg-slate-800/80 [&_table_th]:p-1.5 [&_hr]:my-2.5 [&_hr]:border-slate-300 dark:[&_hr]:border-slate-700 [&_a]:text-blue-600 dark:[&_a]:text-blue-400 [&_a]:underline"
        />

        {isEmpty && (
          <div className="pointer-events-none absolute left-3.5 top-3.5 right-3.5 text-sm text-slate-400 dark:text-slate-500 select-none">
            {placeholder}
          </div>
        )}
      </div>

      {/* Footer Status Bar */}
      <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/70 px-3 py-1 text-[10px] text-slate-500 dark:border-white/5 dark:bg-slate-900/60 dark:text-slate-400 shrink-0">
        <span className="flex items-center gap-2">
          <span>Rich Text Editor</span>
          <span className="h-1 w-1 rounded-full bg-slate-300 dark:bg-slate-600" />
          <span>Quotation &amp; PDF Compatible</span>
        </span>
        <div className="flex items-center gap-3 font-medium tabular-nums">
          <span>
            {stats.words} {stats.words === 1 ? "word" : "words"}
          </span>
          <span>{stats.chars} chars</span>
        </div>
      </div>
    </div>
  );

  if (isExpanded) {
    return (
      <div
        className="fixed inset-0 z-[130] flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
        role="dialog"
        aria-modal="true"
        aria-label="Expanded Rich Text Editor"
        onClick={(e) => {
          if (e.target === e.currentTarget) setIsExpanded(false);
        }}
      >
        {editorCard}
      </div>
    );
  }

  return editorCard;
}
