const { createProxyMiddleware } = require('http-proxy-middleware');
const {
  GEOLOCATION_SERVICE_URL,
  CHAT_SERVICE_URL,
  SOCKET_SERVICE_URL,
  AUDIO_SERVICE_URL,
  VIDEO_SERVICE_URL,
} = require('../config/env');
const { logger } = require('./logger');

function normalizeTarget(url, fallback) {
  return (url || fallback).replace(/\/+$/, '');
}

function createServiceProxy(name, pathPrefix, targetUrl, extraOptions = {}) {
  const target = normalizeTarget(targetUrl);
  return createProxyMiddleware({
    target,
    changeOrigin: true,
    pathFilter: pathPrefix,
    on: {
      error: (err, req, res) => {
        logger.error(`[proxy:${name}] ${req.method} ${req.originalUrl || req.url} failed:`, err.message);
        if (res && typeof res.status === 'function' && !res.headersSent) {
          res.status(502).json({ success: false, error: `${name} unavailable` });
        }
      },
    },
    ...extraOptions,
  });
}

const geolocationProxy = createServiceProxy(
  'geolocation-service',
  '/api/geolocation',
  GEOLOCATION_SERVICE_URL || 'http://localhost:7024'
);

const chatProxy = createServiceProxy(
  'chat-service',
  '/api/chat',
  CHAT_SERVICE_URL || 'http://localhost:7017'
);

const audioProxy = createServiceProxy(
  'audio-service',
  '/api/audio',
  AUDIO_SERVICE_URL || 'http://localhost:7019'
);

const videoProxy = createServiceProxy(
  'video-service',
  '/api/video',
  VIDEO_SERVICE_URL || 'http://localhost:7020'
);

// Dedicated /chat-socket/socket.io path so it does not collide with projectSocket (/socket.io).
// ws: false prevents http-proxy-middleware from auto-hijacking /socket.io upgrade events;
// server.js delegates /chat-socket/socket.io upgrades explicitly via chatSocketProxy.upgrade().
const chatSocketProxy = createServiceProxy(
  'socket-service',
  '/chat-socket/socket.io',
  SOCKET_SERVICE_URL || 'http://localhost:7018',
  {
    ws: false,
    pathRewrite: { '^/chat-socket/socket.io': '/socket.io' },
  }
);

function mountServiceProxies(app) {
  app.use(geolocationProxy);
  app.use(chatProxy);
  app.use(audioProxy);
  app.use(videoProxy);
  app.use(chatSocketProxy);
}

module.exports = {
  mountServiceProxies,
  chatSocketProxy,
};
