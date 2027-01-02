const axios = require('axios');
const jwt = require('jsonwebtoken');
const { MESSAGE_SERVICE_URL, JWT_SECRET } = require('../config/env');
const { getServiceClients } = require('../grpc/serviceClients');

function getServiceToken() {
  if (!JWT_SECRET) {
    throw new Error('JWT_SECRET is not configured for message-service auth');
  }
  return jwt.sign(
    {
      sub: 'hrms-backend',
      name: 'HRMS Service',
    },
    JWT_SECRET,
    { expiresIn: '1h' }
  );
}

/**
 * Triggers an automated email via message-service using the company template.
 * @param {object} params
 * @param {string} params.recipient
 * @param {string} [params.templateName='company_letterhead']
 * @param {string} params.subject
 * @param {string} params.messageBodyHtml
 * @param {string[]} [params.cc=[]]
 * @param {object} [params.templateParams={}]
 */
async function shootCompanyTemplateEmail({
  recipient,
  templateName = 'company_letterhead',
  subject,
  messageBodyHtml,
  cc = [],
  templateParams = {},
}) {
  const { message } = getServiceClients();
  if (message) {
    try {
      const ack = await message.sendMessage({
        channel: 'email',
        recipient: String(recipient || ''),
        subject: String(subject || ''),
        body: String(messageBodyHtml || ''),
        template_key: String(templateName || 'company_letterhead'),
        metadata_json: JSON.stringify({ cc, templateParams }),
      });
      if (ack?.ok) return { success: true, id: ack.id, status: ack.status };
    } catch {
      // Fall back to HTTP message-service
    }
  }

  const baseUrl = (MESSAGE_SERVICE_URL || '').replace(/\/$/, '');
  if (!baseUrl) {
    return { skipped: true, reason: 'MESSAGE_SERVICE_URL is not configured' };
  }

  const token = getServiceToken();
  const url = `${baseUrl}/api/auto-emails/trigger`;

  const response = await axios.post(
    url,
    {
      recipient,
      templateName: templateName || 'company_letterhead',
      cc,
      templateParams: {
        ...templateParams,
        subject,
        messageBody: messageBodyHtml,
        body: messageBodyHtml,
        recipient,
        cc,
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
}

module.exports = {
  shootCompanyTemplateEmail,
};
