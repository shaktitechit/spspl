const logger = {
  info: (...args) => console.log('[socket-service]', ...args),
  warn: (...args) => console.warn('[socket-service]', ...args),
  error: (...args) => console.error('[socket-service]', ...args),
};

module.exports = { logger };
