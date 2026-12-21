/**
 * @fileoverview Configuration (logger) for email-service.
 * @module config/logger
 */
const logger = {
  info: (...args) => console.log('[INFO] [email-service]', ...args),
  warn: (...args) => console.warn('[WARN] [email-service]', ...args),
  error: (...args) => console.error('[ERROR] [email-service]', ...args),
};

module.exports = { logger };
