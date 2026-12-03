const http = require('http');
const https = require('https');
const { NOTIFICATION_SERVICE_URL } = require('../config/env');

const HOP_BY_HOP_HEADERS = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailers',
  'transfer-encoding',
  'upgrade',
]);

const UPSTREAM_TIMEOUT_MS = Number(process.env.NOTIFICATION_PROXY_TIMEOUT_MS) || 15_000;

/**
 * Proxy all /api/notifications/* requests to the notification-service.
 * Uses only built-in Node.js http/https modules — no extra dependencies.
 */
async function proxyToNotificationService(req, res, next) {
  try {
    const base = (NOTIFICATION_SERVICE_URL || 'http://notification-service:7012').replace(/\/$/, '');
    const targetUrl = new URL(`${base}${req.originalUrl}`);
    const isSSE =
      (req.headers.accept || '').includes('text/event-stream') ||
      req.originalUrl.includes('/stream');

    const forwardHeaders = {};
    for (const [key, value] of Object.entries(req.headers)) {
      const lower = key.toLowerCase();
      if (HOP_BY_HOP_HEADERS.has(lower) || lower === 'host' || lower === 'content-length') {
        continue;
      }
      if (value !== undefined) {
        forwardHeaders[key] = value;
      }
    }
    forwardHeaders.host = targetUrl.host;

    let bodyBuffer = null;
    if (req.method !== 'GET' && req.method !== 'HEAD' && req.body !== undefined) {
      const hasBody =
        typeof req.body === 'string'
          ? req.body.length > 0
          : Object.keys(req.body || {}).length > 0;
      if (hasBody) {
        const serialized = typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
        bodyBuffer = Buffer.from(serialized, 'utf8');
        forwardHeaders['content-length'] = String(bodyBuffer.length);
        if (!forwardHeaders['content-type']) {
          forwardHeaders['content-type'] = 'application/json';
        }
      }
    }

    const options = {
      hostname: targetUrl.hostname,
      port: targetUrl.port || (targetUrl.protocol === 'https:' ? 443 : 80),
      path: `${targetUrl.pathname}${targetUrl.search}`,
      method: req.method,
      headers: forwardHeaders,
    };

    const transport = targetUrl.protocol === 'https:' ? https : http;
    let settled = false;

    const proxy = transport.request(options, (proxyRes) => {
      if (settled) {
        proxyRes.resume();
        return;
      }
      settled = true;

      const responseIsSSE =
        isSSE || (proxyRes.headers['content-type'] || '').includes('text/event-stream');

      // Preserve auth-service's CORS headers (already set on res by cors middleware)
      // and strip hop-by-hop / upstream access-control-* headers to prevent clobbering.
      res.status(proxyRes.statusCode || 502);
      for (const [key, value] of Object.entries(proxyRes.headers)) {
        const lower = key.toLowerCase();
        if (
          value === undefined ||
          HOP_BY_HOP_HEADERS.has(lower) ||
          lower.startsWith('access-control-') ||
          lower === 'vary'
        ) {
          continue;
        }
        res.setHeader(key, value);
      }

      if (responseIsSSE) {
        res.flushHeaders();
      }

      proxyRes.pipe(res);

      proxyRes.on('error', () => {
        if (!res.writableEnded) {
          res.end();
        }
      });

      if (responseIsSSE) {
        req.on('close', () => {
          proxyRes.destroy();
          proxy.destroy();
        });
      }
    });

    if (!isSSE) {
      proxy.setTimeout(UPSTREAM_TIMEOUT_MS, () => {
        if (settled) return;
        settled = true;
        proxy.destroy();
        if (!res.headersSent) {
          res.status(504).json({
            success: false,
            message: 'Notification service timed out',
          });
        }
      });
    }

    proxy.on('error', (err) => {
      if (settled) return;
      settled = true;
      if (res.headersSent) {
        if (!res.writableEnded) res.end();
        return;
      }
      if (err && (err.code === 'ECONNREFUSED' || err.code === 'ENOTFOUND' || err.code === 'EHOSTUNREACH')) {
        return res.status(503).json({
          success: false,
          message: 'Notification service temporarily unavailable',
        });
      }
      next(err);
    });

    req.on('close', () => {
      if (!res.writableEnded) {
        proxy.destroy();
      }
    });

    if (bodyBuffer) {
      proxy.write(bodyBuffer);
    }

    proxy.end();
  } catch (err) {
    if (!res.headersSent) {
      next(err);
    }
  }
}

module.exports = { proxyToNotificationService };
