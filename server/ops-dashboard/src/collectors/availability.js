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

function checkSslExpiryDays(hostname, port = 443) {
  return new Promise((resolve) => {
    const socket = tls.connect(
      { host: hostname, port, servername: hostname, rejectUnauthorized: false, timeout: 4000 },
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
        return { source: 'uptime-kuma', status: 'ok', monitors };
      }
    }
  } catch {
    // Fallback to direct probes
  }

  // 2. Direct HTTP + TLS expiry probes
  const monitors = await Promise.all(
    config.probeUrls.map(async (url) => {
      const start = Date.now();
      let parsed;
      try {
        parsed = new URL(url);
      } catch {
        return { name: url, url, up: false, httpStatus: 0, latencyMs: 0, sslDaysLeft: null };
      }

      const [httpRes, sslDaysLeft] = await Promise.all([
        fetchWithTimeout(url, { method: 'HEAD' }, 8000).catch((err) => ({ error: err })),
        parsed.protocol === 'https:' ? checkSslExpiryDays(parsed.hostname, Number(parsed.port || 443)) : Promise.resolve(null),
      ]);

      if (httpRes && !httpRes.error) {
        return {
          name: parsed.hostname,
          url,
          up: httpRes.status < 500,
          httpStatus: httpRes.status,
          latencyMs: Date.now() - start,
          sslDaysLeft,
        };
      }

      return {
        name: parsed.hostname,
        url,
        up: false,
        httpStatus: 0,
        latencyMs: Date.now() - start,
        sslDaysLeft,
        error: httpRes?.error?.name === 'AbortError' ? 'timeout' : httpRes?.error?.message || 'unreachable',
      };
    })
  );

  return {
    source: 'direct-probe',
    status: monitors.length > 0 ? 'ok' : 'unavailable',
    monitors,
  };
}
