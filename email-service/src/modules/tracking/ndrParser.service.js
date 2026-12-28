/**
 * @fileoverview Parses Non-Delivery Report (NDR / Bounce) messages from Exchange Online.
 * @module modules/tracking/ndrParser.service
 */

/**
 * Checks whether a Graph message looks like an NDR / bounce notification.
 * @param {object} msg
 * @returns {boolean}
 */
function isNdrMessage(msg) {
  if (!msg) return false;
  const senderAddr = (msg.from?.emailAddress?.address || msg.sender?.emailAddress?.address || '').toLowerCase();
  const subject = (msg.subject || '').toLowerCase();

  const ndrSender =
    senderAddr.startsWith('postmaster@') ||
    senderAddr.includes('microsoftexchange');
  const ndrSubject =
    subject.startsWith('undeliverable:') ||
    subject.includes('delivery has failed') ||
    subject.includes('returned mail') ||
    subject.includes('mail delivery failed');

  return ndrSender && ndrSubject;
}

/**
 * Converts HTML NDR content into readable plain text without truncating.
 * @param {string} raw
 * @returns {string}
 */
function htmlToReadableText(raw) {
  if (!raw) return '';
  let text = String(raw);
  text = text.replace(/<style[\s\S]*?<\/style>/gi, ' ');
  text = text.replace(/<script[\s\S]*?<\/script>/gi, ' ');
  text = text.replace(/<br\s*\/?>/gi, '\n');
  text = text.replace(/<\/(?:p|div|tr|li|h[1-6]|blockquote)>/gi, '\n');
  text = text.replace(/<[^>]+>/g, ' ');
  text = text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => String.fromCharCode(parseInt(hex, 16)));

  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Extracts an SMTP or Exchange status code (e.g. "554.30", "5.1.1", "550") from NDR text.
 * @param {string} text
 * @returns {string|undefined}
 */
function extractNdrStatusCode(text) {
  if (!text) return undefined;
  const patterns = [
    /Status:\s*([45]\.\d+\.\d+)/i,
    /Status:\s*([45]\d{2}(?:\.\d+)?)/i,
    /\(([45]\d{2}\.\d+)\)/,
    /\b([45]\.\d+\.\d+)\b/,
    /\b([45]\d{2})\s+(?:\d+\s+|[A-Za-z])/,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m && m[1]) return m[1];
  }
  return undefined;
}

/**
 * Extracts original emailId (X-OPMS-Email-Id), failed recipient, statusCode, and full reason from an NDR message.
 * @param {object} msg
 * @returns {{ emailId?: string, failedRecipient?: string, statusCode?: string, reason: string }}
 */
function parseNdrDetails(msg) {
  const headers = Array.isArray(msg.internetMessageHeaders) ? msg.internetMessageHeaders : [];
  let emailId;
  let failedRecipient;

  for (const h of headers) {
    const name = String(h.name || '').toLowerCase();
    if (name === 'x-opms-email-id') emailId = String(h.value || '').trim();
    if (name === 'x-failed-recipients') failedRecipient = String(h.value || '').trim().toLowerCase();
  }

  const rawBody = String(msg.body?.content || '');
  const isHtml =
    String(msg.body?.contentType || '').toLowerCase() === 'html' ||
    /<[a-z][\s\S]*>/i.test(rawBody);
  const fullBodyText = rawBody
    ? isHtml
      ? htmlToReadableText(rawBody)
      : rawBody.trim()
    : '';
  const searchText = fullBodyText || String(msg.bodyPreview || '');

  if (!emailId) {
    const idMatch = searchText.match(/X-OPMS-Email-Id:\s*([0-9a-f-]{36})/i);
    if (idMatch) emailId = idMatch[1];
  }

  if (!failedRecipient) {
    const patterns = [
      /(?:Original-Recipient|Final-Recipient):\s*rfc822;\s*([a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})/i,
      /Your message to\s+(?:<[^>]+>)?([a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})(?:<\/[^>]+>)?\s+couldn't be delivered/i,
      /mailto:([a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})/i,
      /(?:failed|undeliverable|to)\s+([a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})/i,
    ];
    for (const re of patterns) {
      const m = (rawBody || searchText).match(re);
      if (m && m[1]) {
        failedRecipient = m[1].toLowerCase();
        break;
      }
    }
  }

  const reason =
    fullBodyText ||
    String(msg.bodyPreview || '').trim() ||
    String(msg.subject || '').trim() ||
    'Delivery failed (NDR bounce)';
  const statusCode = extractNdrStatusCode(reason);

  return {
    emailId,
    failedRecipient,
    statusCode,
    reason,
  };
}

module.exports = {
  isNdrMessage,
  parseNdrDetails,
  htmlToReadableText,
  extractNdrStatusCode,
};
