/**
 * @fileoverview Shared rich-text HTML utilities (detection, normalization, plain-text extraction, XSS sanitization).
 * Keeps product descriptions 100% compatible with plain-text legacy records and Lead Manager quotation PDFs.
 * @module components/portal/shared/ui/editor/richText
 */

const HTML_TAG_REGEX = /<[a-z][\s\S]*>/i;

const ALLOWED_TAGS = new Set([
  "p",
  "div",
  "br",
  "span",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "strike",
  "del",
  "sub",
  "sup",
  "h1",
  "h2",
  "h3",
  "h4",
  "blockquote",
  "pre",
  "code",
  "ul",
  "ol",
  "li",
  "hr",
  "a",
  "table",
  "thead",
  "tbody",
  "tfoot",
  "tr",
  "th",
  "td",
  "font",
]);

const DROP_ENTIRELY_TAGS = new Set([
  "script",
  "style",
  "iframe",
  "object",
  "embed",
  "form",
  "input",
  "button",
  "textarea",
  "select",
  "option",
  "meta",
  "link",
  "base",
  "noscript",
  "svg",
  "math",
  "xml",
]);

const ALLOWED_STYLE_PROPS = new Set([
  "color",
  "background-color",
  "background",
  "text-align",
  "font-size",
  "font-weight",
  "font-style",
  "text-decoration",
  "border",
  "border-top",
  "border-right",
  "border-bottom",
  "border-left",
  "border-collapse",
  "border-color",
  "border-width",
  "border-style",
  "padding",
  "padding-top",
  "padding-right",
  "padding-bottom",
  "padding-left",
  "margin",
  "margin-top",
  "margin-right",
  "margin-bottom",
  "margin-left",
  "width",
  "vertical-align",
]);

const UNSAFE_CSS_VALUE_RE = /(expression\s*\(|javascript:|vbscript:|data:|url\s*\(|@import|behavior\s*:)/i;

/** Returns true if the string contains HTML markup. */
export function isRichHtml(content?: string | null): boolean {
  if (!content) return false;
  return HTML_TAG_REGEX.test(content);
}

/** Validates an external or mailto/tel URL before inserting or rendering a link. */
export function sanitizeLinkHref(rawHref?: string | null): string | null {
  if (!rawHref) return null;
  const trimmed = rawHref.trim();
  if (!trimmed) return null;
  // Disallow control characters and dangerous schemes
  const normalized = trimmed.replace(/[\u0000-\u001F\u007F\s]+/g, "").toLowerCase();
  if (
    normalized.startsWith("javascript:") ||
    normalized.startsWith("vbscript:") ||
    normalized.startsWith("data:")
  ) {
    return null;
  }
  if (
    /^(https?:\/\/|mailto:|tel:|\/|#)/i.test(trimmed)
  ) {
    return trimmed;
  }
  // Bare domain like "example.com" -> prefix https://
  if (/^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return null;
}

/** Extracts clean readable plain text from rich HTML (or passes through plain text). */
export function richHtmlToPlainText(content?: string | null): string {
  if (!content) return "";
  if (!isRichHtml(content)) return content.trim();

  const text = content
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|h[1-6]|blockquote|pre|tr)>/gi, "\n")
    .replace(/<\/li>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<\/(td|th)>\s*<(td|th)[^>]*>/gi, " | ")
    .replace(/<hr[^>]*>/gi, "\n---\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return text;
}

/** True when rich HTML or plain text contains visible non-whitespace content. */
export function isNonEmptyRichText(content?: string | null): boolean {
  if (!content) return false;
  return richHtmlToPlainText(content).length > 0;
}

/** Normalizes empty editor artifacts (`<br>`, `<p><br></p>`, etc.) to `""`. */
export function normalizeRichHtml(content?: string | null): string {
  if (!content) return "";
  const trimmed = content.trim();
  if (!trimmed) return "";
  if (!isRichHtml(trimmed)) return trimmed;
  if (!isNonEmptyRichText(trimmed)) return "";
  return trimmed;
}

function filterStyleAttribute(styleStr: string): string {
  const safeDecls: string[] = [];
  for (const part of styleStr.split(";")) {
    const idx = part.indexOf(":");
    if (idx === -1) continue;
    const prop = part.slice(0, idx).trim().toLowerCase();
    const val = part.slice(idx + 1).trim();
    if (!prop || !val) continue;
    if (!ALLOWED_STYLE_PROPS.has(prop)) continue;
    if (UNSAFE_CSS_VALUE_RE.test(val)) continue;
    safeDecls.push(`${prop}:${val}`);
  }
  return safeDecls.join(";");
}

function sanitizeDomNode(node: Node, doc: Document): Node | null {
  if (node.nodeType === Node.TEXT_NODE) {
    return doc.createTextNode(node.textContent || "");
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return null;
  }

  const el = node as Element;
  const tag = el.tagName.toLowerCase();

  if (DROP_ENTIRELY_TAGS.has(tag)) {
    return null;
  }

  if (!ALLOWED_TAGS.has(tag)) {
    // Unwrap unknown tags while preserving their sanitized children
    const frag = doc.createDocumentFragment();
    el.childNodes.forEach((child) => {
      const clean = sanitizeDomNode(child, doc);
      if (clean) frag.appendChild(clean);
    });
    return frag;
  }

  const cleanEl = doc.createElement(tag);

  // Copy allowlisted attributes
  for (const attr of Array.from(el.attributes)) {
    const name = attr.name.toLowerCase();
    const val = attr.value;
    if (name.startsWith("on")) continue;

    if (name === "style") {
      const filtered = filterStyleAttribute(val);
      if (filtered) cleanEl.setAttribute("style", filtered);
      continue;
    }

    if (tag === "a" && name === "href") {
      const safeHref = sanitizeLinkHref(val);
      if (safeHref) {
        cleanEl.setAttribute("href", safeHref);
        cleanEl.setAttribute("target", "_blank");
        cleanEl.setAttribute("rel", "noopener noreferrer");
      }
      continue;
    }

    if (tag === "font" && (name === "color" || name === "size")) {
      if (name === "size" && /^[1-7]$/.test(val.trim())) {
        cleanEl.setAttribute("size", val.trim());
      } else if (name === "color" && !UNSAFE_CSS_VALUE_RE.test(val)) {
        cleanEl.setAttribute("color", val.trim());
      }
      continue;
    }

    if ((tag === "td" || tag === "th") && (name === "colspan" || name === "rowspan")) {
      const num = parseInt(val, 10);
      if (Number.isFinite(num) && num >= 1 && num <= 50) {
        cleanEl.setAttribute(name, String(num));
      }
      continue;
    }
  }

  el.childNodes.forEach((child) => {
    const clean = sanitizeDomNode(child, doc);
    if (clean) cleanEl.appendChild(clean);
  });

  return cleanEl;
}

function regexSanitizeFallback(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(script|style|iframe|object|embed|xml)[\s\S]*?<\/\1>/gi, "")
    .replace(/<(script|style|iframe|object|embed|meta|link|base)[^>]*\/?>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|src)\s*=\s*(?:"\s*javascript:[^"]*"|'\s*javascript:[^']*')/gi, "");
}

/**
 * Sanitizes rich HTML for safe rendering and storage.
 * Leaves plain-text strings untouched.
 */
export function sanitizeRichHtml(content?: string | null): string {
  if (!content) return "";
  const trimmed = content.trim();
  if (!trimmed) return "";
  if (!isRichHtml(trimmed)) return trimmed;

  if (typeof document === "undefined") {
    return regexSanitizeFallback(trimmed);
  }

  const tpl = document.createElement("template");
  tpl.innerHTML = trimmed;
  const out = document.createElement("div");

  tpl.content.childNodes.forEach((child) => {
    const clean = sanitizeDomNode(child, document);
    if (clean) out.appendChild(clean);
  });

  return normalizeRichHtml(out.innerHTML);
}

/** Cleans HTML copied from Word, Google Docs, or web pages before pasting into the editor. */
export function sanitizePastedHtml(html: string): string {
  if (!html) return "";
  const stripped = html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<o:p>[\s\S]*?<\/o:p>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "");
  return sanitizeRichHtml(stripped);
}
