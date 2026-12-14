const logger = {
  info: (...args) => console.log('[chat-service]', ...args),
  warn: (...args) => console.warn('[chat-service]', ...args),
  error: (...args) => console.error('[chat-service]', ...args),
};

module.exports = { logger };
