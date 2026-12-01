/**
 * @fileoverview Lightweight server-side sanitizer for rich HTML product descriptions.
 * - Preserves plain-text descriptions unchanged.
 * - Strips dangerous executable tags (<script>, <iframe>, <object>, <embed>, <style>, <meta>, <link>, <base>, <svg>, <math>).
 * - Strips inline event handlers (on*=) and unsafe URI schemes (javascript:, vbscript:, data:text/html).
 * - Normalizes empty HTML shells (<br>, <p><br></p>, <div><br></div>, etc.) to "".
 * @module utils/sanitizeRichHtml
 */

const HTML_TAG_RE = /<[a-z][\s\S]*>/i;

const DANGEROUS_PAIRED_TAGS_RE =
  /<(script|style|iframe|object|embed|noscript|svg|math|xml|form)\b[\s\S]*?<\/\1>/gi;

const DANGEROUS_SINGLE_TAGS_RE =
  /<\/?(script|style|iframe|object|embed|meta|link|base|form|input|button|textarea|select|option|svg|math|xml)\b[^>]*>/gi;

const HTML_COMMENTS_RE = /<!--[\s\S]*?-->/g;

// Inline event handlers: onclick="...", onerror='...', onload=foo
const EVENT_HANDLER_ATTR_RE =
  /\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi;

// Unsafe URI schemes inside href/src/action/formaction attributes
const UNSAFE_URI_ATTR_RE =
  /\s+(href|src|action|formaction)\s*=\s*(?:"\s*(?:javascript|vbscript|data\s*:\s*text\/html)[^"]*"|'\s*(?:javascript|vbscript|data\s*:\s*text\/html)[^']*'|(?:javascript|vbscript):[^\s>]*)/gi;

// Unsafe CSS expressions or url() inside style="..."
const UNSAFE_STYLE_EXPR_RE =
  /(expression\s*\(|javascript:|vbscript:|@import|behavior\s*:|url\s*\()/i;

function sanitizeStyleAttributes(html) {
  return html.replace(
    /\s+style\s*=\s*(?:"([^"]*)"|'([^']*)')/gi,
    (_match, dq, sq) => {
      const raw = dq !== undefined ? dq : sq || '';
      const safeParts = raw
        .split(';')
        .map((s) => s.trim())
        .filter((decl) => decl && decl.includes(':') && !UNSAFE_STYLE_EXPR_RE.test(decl));
      if (safeParts.length === 0) return '';
      return ` style="${safeParts.join(';').replace(/"/g, '&quot;')}"`;
    },
  );
}

function hasVisibleRichText(html) {
  const plain = html
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .trim();
  return plain.length > 0;
}

/**
 * Sanitizes and normalizes a product description string (plain text or rich HTML).
 * Returns `""` when empty or containing only empty HTML shells.
 *
 * @param {unknown} value
 * @returns {string}
 */
function sanitizeRichHtml(value) {
  if (value === null || value === undefined) return '';
  const raw = typeof value === 'string' ? value.trim() : String(value).trim();
  if (!raw) return '';

  // Plain text: preserve verbatim
  if (!HTML_TAG_RE.test(raw)) {
    return raw;
  }

  let cleaned = raw
    .replace(HTML_COMMENTS_RE, '')
    .replace(DANGEROUS_PAIRED_TAGS_RE, '')
    .replace(DANGEROUS_SINGLE_TAGS_RE, '')
    .replace(EVENT_HANDLER_ATTR_RE, '')
    .replace(UNSAFE_URI_ATTR_RE, '');

  cleaned = sanitizeStyleAttributes(cleaned).trim();

  if (!hasVisibleRichText(cleaned)) {
    return '';
  }

  return cleaned;
}

module.exports = {
  sanitizeRichHtml,
};
