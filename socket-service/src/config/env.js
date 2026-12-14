require('dotenv').config();

function num(v, fallback) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

module.exports = {
  NODE_ENV: process.env.NODE_ENV || '',
  PORT: num(process.env.PORT, 7018),
  JWT_SECRET: process.env.JWT_SECRET || '',
  REDIS_URL: process.env.REDIS_URL || 'redis://redis:6379',
  CHAT_SERVICE_URL: process.env.CHAT_SERVICE_URL || 'http://chat-service:7017',
  INTERNAL_API_KEY: process.env.INTERNAL_API_KEY || '',
  CORS_ORIGIN: process.env.CORS_ORIGIN || '*',
  MAX_HTTP_BUFFER_SIZE: num(process.env.MAX_HTTP_BUFFER_SIZE, 65536),
};
