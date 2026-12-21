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
 * Extracts original emailId (X-OPMS-Email-Id) or failed recipient address from an NDR message.
 * @param {object} msg
 * @returns {{ emailId?: string, failedRecipient?: string, reason: string }}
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

  const bodyText = String(msg.body?.content || msg.bodyPreview || '');
  if (!emailId) {
    const idMatch = bodyText.match(/X-OPMS-Email-Id:\s*([0-9a-f-]{36})/i);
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
      const m = bodyText.match(re);
      if (m && m[1]) {
        failedRecipient = m[1].toLowerCase();
        break;
      }
    }
  }

  return {
    emailId,
    failedRecipient,
    reason: msg.bodyPreview || msg.subject || 'Delivery failed (NDR bounce)',
  };
}

module.exports = {
  isNdrMessage,
  parseNdrDetails,
};
