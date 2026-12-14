const logger = {
  info: (...args) => console.log('[audio-service]', ...args),
  warn: (...args) => console.warn('[audio-service]', ...args),
  error: (...args) => console.error('[audio-service]', ...args),
};

module.exports = { logger };
