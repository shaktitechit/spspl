const logger = {
  info: (...args) => console.log('[video-service]', ...args),
  warn: (...args) => console.warn('[video-service]', ...args),
  error: (...args) => console.error('[video-service]', ...args),
};

module.exports = { logger };
