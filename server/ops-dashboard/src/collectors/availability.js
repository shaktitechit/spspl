import http from 'node:http';
import https from 'node:https';
import tls from 'node:tls';
import { config } from '../config.js';

async function fetchWithTimeout(url, options = {}, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function probeEndpointDirect(parsed, timeoutMs = 8000) {
  return new Promise((resolve) => {
    const start = Date.now();
    const isHttps = parsed.protocol === 'https:';
    const port = Number(parsed.port || (isHttps ? 443 : 80));
    const connectHost = config.probeTargetHost || parsed.hostname;
    const mod = isHttps ? https : http;

    const req = mod.request(
      {
        host: connectHost,
        port,
        path: `${parsed.pathname || '/'}${parsed.search || ''}`,
        method: 'GET',
        timeout: timeoutMs,
        headers: { Host: parsed.host, 'User-Agent': 'spit-ops-probe/2.0', Connection: 'close' },
        ...(isHttps ? { servername: parsed.hostname, rejectUnauthorized: false } : {}),
      },
      (res) => {
        let sslDaysLeft = null;
        if (isHttps && res.socket && typeof res.socket.getPeerCertificate === 'function') {
          try {
            const cert = res.socket.getPeerCertificate();
            if (cert && cert.valid_to) {
              sslDaysLeft = Math.floor((new Date(cert.valid_to).getTime() - Date.now()) / 86400000);
            }
          } catch {
            // ignore
          }
        }
        const status = res.statusCode;
        res.destroy();
        resolve({
          up: status < 500,
          httpStatus: status,
          latencyMs: Date.now() - start,
          sslDaysLeft,
        });
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error('timeout'));
    });
    req.on('error', (err) => {
      resolve({
        up: false,
        httpStatus: 0,
        latencyMs: Date.now() - start,
        sslDaysLeft: null,
        error: err.message,
      });
    });
    req.end();
  });
}

function checkSslExpiryDays(hostname, port = 443) {
  const connectHost = config.probeTargetHost || hostname;
  return new Promise((resolve) => {
    const socket = tls.connect(
      { host: connectHost, port, servername: hostname, rejectUnauthorized: false, timeout: 4000 },
      () => {
        try {
          const cert = socket.getPeerCertificate();
          socket.end();
          if (!cert || !cert.valid_to) return resolve(null);
          const days = Math.floor((new Date(cert.valid_to).getTime() - Date.now()) / 86400000);
          return resolve(days);
        } catch {
          socket.destroy();
          return resolve(null);
        }
      }
    );
    socket.on('error', () => resolve(null));
    socket.on('timeout', () => {
      socket.destroy();
      resolve(null);
    });
  });
}

function parseUptimeKumaMetrics(text) {
  const monitors = [];
  const regex = /^monitor_status\{([^}]+)\}\s+([0-9.]+)/gm;
  let match;
  while ((match = regex.exec(text)) !== null) {
    const labels = Object.fromEntries(
      match[1].split(',').map((pair) => {
        const [k, v] = pair.split('=');
        return [k.trim(), (v || '').replace(/^"|"$/g, '')];
      })
    );
    monitors.push({
      name: labels.monitor_name || labels.monitor_url || 'unknown',
      url: labels.monitor_url || '',
      up: Number(match[2]) === 1,
      type: labels.monitor_type || 'http',
    });
  }
  return monitors;
}

export async function collectAvailability() {
  // 1. Prefer Uptime Kuma /metrics if available
  try {
    const headers = config.uptimeKumaApiKey
      ? { Authorization: `Basic ${Buffer.from(`:${config.uptimeKumaApiKey}`).toString('base64')}` }
      : {};
    const res = await fetchWithTimeout(config.uptimeKumaMetricsUrl, { headers }, 3000);
    if (res.ok) {
      const text = await res.text();
      const monitors = parseUptimeKumaMetrics(text);
      if (monitors.length > 0) {
        const up = monitors.filter((m) => m.up).length;
        return {
          source: 'uptime-kuma',
          status: 'ok',
          summary: { total: monitors.length, up, down: monitors.length - up },
          monitors,
        };
      }
    }
  } catch {
    // Fallback to direct probes
  }

  // 2. Direct HTTP + TLS expiry probes (batched concurrency = 8)
  const monitors = [];
  const batchSize = 8;
  for (let i = 0; i < config.probeUrls.length; i += batchSize) {
    const batch = config.probeUrls.slice(i, i + batchSize);
    const results = await Promise.all(
      batch.map(async (url) => {
        let parsed;
        try {
          parsed = new URL(url);
        } catch {
          return { name: url, url, up: false, httpStatus: 0, latencyMs: 0, sslDaysLeft: null };
        }

        const probe = await probeEndpointDirect(parsed, 15000);
        const sslDaysLeft =
          probe.sslDaysLeft != null
            ? probe.sslDaysLeft
            : parsed.protocol === 'https:'
            ? await checkSslExpiryDays(parsed.hostname, Number(parsed.port || 443))
            : null;

        return {
          name: parsed.hostname,
          url,
          up: probe.up,
          httpStatus: probe.httpStatus,
          latencyMs: probe.latencyMs,
          sslDaysLeft,
          ...(probe.error ? { error: probe.error } : {}),
        };
      })
    );
    monitors.push(...results);
  }

  const up = monitors.filter((m) => m.up).length;
  return {
    source: 'direct-probe',
    status: monitors.length > 0 ? 'ok' : 'unavailable',
    summary: { total: monitors.length, up, down: monitors.length - up },
    monitors,
  };
}
