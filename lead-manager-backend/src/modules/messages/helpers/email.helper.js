/**
 * @fileoverview Email helper for lead-manager-backend delegating to message-service.
 * @module modules/messages/helpers/email.helper
 */
const axios = require('axios');
const jwt = require('jsonwebtoken');
const { MESSAGE_SERVICE_URL, JWT_SECRET } = require('../../../config/env');
const { getServiceClients } = require('../../../grpc/serviceClients');
const { logger } = require('../../../utils/logger');

function getServiceToken() {
  return jwt.sign(
    {
      sub: 'lead-manager-service',
      name: 'Lead Manager Service',
    },
    JWT_SECRET,
    { expiresIn: '1h' }
  );
}

async function sendEmail(recipient, subject, textBody, htmlBody, attachments = [], cc = [], from = null) {
  const { message } = getServiceClients();
  if (message && (!Array.isArray(attachments) || attachments.length === 0) && (!Array.isArray(cc) || cc.length === 0)) {
    try {
      const ack = await message.sendMessage({
        channel: 'email',
        recipient: String(recipient || ''),
        subject: String(subject || ''),
        body: String(htmlBody || textBody || ''),
        metadata_json: from ? JSON.stringify({ from }) : '',
      });
      if (ack?.ok) {
        logger.info(`[Email Helper] Queued email to ${recipient} via message-service gRPC`);
        return { success: true, id: ack.id, status: ack.status };
      }
    } catch (_grpcErr) {
      // Fall back to HTTP message-service
    }
  }

  try {
    const token = getServiceToken();
    const url = `${MESSAGE_SERVICE_URL.replace(/\/$/, '')}/api/emails`;
    const response = await axios.post(
      url,
      {
        recipient,
        subject,
        body: htmlBody || textBody,
        attachments,
        cc,
        from,
      },
      {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        timeout: 10000,
      }
    );
    logger.info(`[Email Helper] Successfully queued email to ${recipient} via message-service`);
    return response.data;
  } catch (err) {
    logger.error(`[Email Helper] Failed to send email to ${recipient} via message-service: ${err.message}`);
    throw err;
  }
}

async function sendTemplateEmail(recipient, templateName, templateData = {}, attachments = [], cc = [], from = null) {
  const { message } = getServiceClients();
  if (message && (!Array.isArray(attachments) || attachments.length === 0) && (!Array.isArray(cc) || cc.length === 0)) {
    try {
      const ack = await message.sendMessage({
        channel: 'email',
        recipient: String(recipient || ''),
        subject: String(templateData?.subject || ''),
        body: String(templateData?.body || templateData?.messageBody || ''),
        template_key: String(templateName || 'default'),
        metadata_json: JSON.stringify({ from, templateParams: templateData }),
      });
      if (ack?.ok) {
        logger.info(`[Email Helper] Queued template email (${templateName}) to ${recipient} via message-service gRPC`);
        return { success: true, id: ack.id, status: ack.status };
      }
    } catch (_grpcErr) {
      // Fall back to HTTP message-service
    }
  }

  try {
    const token = getServiceToken();
    const url = `${MESSAGE_SERVICE_URL.replace(/\/$/, '')}/api/emails`;
    const response = await axios.post(
      url,
      {
        recipient,
        templateName,
        templateParams: templateData,
        subject: templateData.subject,
        attachments,
        cc,
        from,
      },
      {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        timeout: 10000,
      }
    );
    logger.info(`[Email Helper] Successfully queued template email (${templateName}) to ${recipient} via message-service`);
    return response.data;
  } catch (err) {
    logger.error(`[Email Helper] Failed to send template email (${templateName}) via message-service: ${err.message}`);
    throw err;
  }
}

module.exports = {
  sendEmail,
  sendTemplateEmail,
};
