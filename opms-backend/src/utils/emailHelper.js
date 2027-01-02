/**
 * @fileoverview Email helper for backend service delegating to message-service via HTTP.
 * @module utils/emailHelper
 */
const axios = require('axios');
const jwt = require('jsonwebtoken');
const { MESSAGE_SERVICE_URL, JWT_SECRET } = require('../config/env');
const { getServiceClients } = require('../grpc/serviceClients');

const EMAIL_TEMPLATES = {
  DEFAULT: 'default',
  WELCOME: 'welcome',
  ORDER_UPDATE: 'order_update',
  ORDER_RECEIVED: 'order_received',
  ORDER_RECEIVED_SALES: 'order_received_sales',
  ORDER_DELIVERED: 'order_delivered',
  ORDER_CANCELLED: 'order_cancelled',
  ORDER_ON_HOLD: 'order_on_hold',
  ORDER_REJECTED: 'order_rejected',
  DUE_SHEET_PENDING: 'due_sheet_pending',
  ADMIN_APPROVAL_PENDING: 'admin_approval_pending',
  FINANCE_APPROVAL_PENDING: 'finance_approval_pending',
  ACCOUNT_APPROVAL_PENDING: 'account_approval_pending',
  DISPATCH_PENDING: 'dispatch_pending',
  TRANSPORT_PENDING: 'transport_pending',
  PASSWORD_RESET: 'password_reset',
  LEAD_QUOTATION: 'lead_quotation',
  COMPANY_LETTERHEAD: 'company_letterhead',
  FLAG_ALERT: 'flag_alert',
};

function getServiceToken() {
  return jwt.sign(
    {
      sub: 'backend-service',
      name: 'Backend Service',
    },
    JWT_SECRET,
    { expiresIn: '1h' }
  );
}

/**
 * Triggers an automated email via message-service HTTP endpoint.
 * Accepts a single email string or an array of email strings.
 * @param {object} params
 * @param {string|string[]} params.recipient
 * @param {string} params.templateName
 * @param {object} [params.templateParams]
 */
async function shootAutoEmail({ recipient, templateName, templateParams = {}, cc = [], attachments = [] }) {
  if (!recipient || (Array.isArray(recipient) && recipient.length === 0)) {
    return null;
  }

  const rawList = Array.isArray(recipient) ? recipient : String(recipient).split(',');
  const recipients = Array.from(
    new Set(
      rawList
        .map((r) => (typeof r === 'string' ? r.trim() : ''))
        .filter((r) => Boolean(r && r.includes('@')))
    )
  );

  if (recipients.length === 0) return null;

  const rawCcList = Array.isArray(cc) ? cc : (typeof cc === 'string' ? cc.split(',') : []);
  const normalizedCc = Array.from(
    new Set(
      rawCcList
        .map((r) => (typeof r === 'string' ? r.trim() : ''))
        .filter((r) => Boolean(r && r.includes('@') && !recipients.includes(r)))
    )
  );

  const { message } = getServiceClients();
  const canUseGrpc = message && (!Array.isArray(attachments) || attachments.length === 0);

  const token = getServiceToken();
  const url = `${MESSAGE_SERVICE_URL.replace(/\/$/, '')}/api/auto-emails/trigger`;

  const results = await Promise.allSettled(
    recipients.map(async (toEmail) => {
      if (canUseGrpc) {
        try {
          const ack = await message.sendMessage({
            channel: 'email',
            recipient: toEmail,
            subject: String(templateParams?.subject || ''),
            body: String(templateParams?.body || templateParams?.messageBody || ''),
            template_key: String(templateName || 'default'),
            metadata_json: JSON.stringify({
              cc: normalizedCc,
              templateParams: { ...templateParams, recipient: toEmail, cc: normalizedCc },
            }),
          });
          if (ack?.ok) return { success: true, id: ack.id, status: ack.status };
        } catch {
          // Fall back to HTTP message-service
        }
      }
      try {
        const response = await axios.post(
          url,
          {
            recipient: toEmail,
            templateName,
            cc: normalizedCc,
            attachments,
            templateParams: {
              ...templateParams,
              recipient: toEmail,
              cc: normalizedCc,
            },
          },
          {
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
            },
            timeout: 10000,
          }
        );
        return response.data;
      } catch (err) {
        console.error(
          `[emailHelper] Failed to trigger auto-email (${templateName}) to ${toEmail} via message-service: ${err.message}`
        );
        return null;
      }
    })
  );

  return results.map((r) => (r.status === 'fulfilled' ? r.value : null)).filter(Boolean);
}

module.exports = {
  EMAIL_TEMPLATES,
  shootAutoEmail,
};
