import { config } from '../config.js';

async function fetchWithTimeout(url, options = {}, timeoutMs = 3000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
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
  // 1. Prefer Uptime Kuma /metrics if reachable
  try {
    const headers = config.uptimeKumaApiKey
      ? { Authorization: `Basic ${Buffer.from(`:${config.uptimeKumaApiKey}`).toString('base64')}` }
      : {};
    const res = await fetchWithTimeout(config.uptimeKumaMetricsUrl, { headers });
    if (res.ok) {
      const text = await res.text();
      const monitors = parseUptimeKumaMetrics(text);
      if (monitors.length > 0) {
        return { source: 'uptime-kuma', status: 'ok', monitors };
      }
    }
  } catch {
    // Fall through to direct HTTP probes
  }

  // 2. Fallback: direct HTTP probes to configured URLs
  const monitors = await Promise.all(
    config.probeUrls.map(async (url) => {
      const start = Date.now();
      try {
        const res = await fetchWithTimeout(url, { method: 'HEAD' }, 4000);
        return {
          name: new URL(url).hostname,
          url,
          up: res.status < 500,
          httpStatus: res.status,
          latencyMs: Date.now() - start,
        };
      } catch (err) {
        return {
          name: url,
          url,
          up: false,
          httpStatus: 0,
          latencyMs: Date.now() - start,
          error: err.name === 'AbortError' ? 'timeout' : err.message,
        };
      }
    })
  );

  return {
    source: 'direct-probe',
    status: monitors.length > 0 ? 'ok' : 'unavailable',
    monitors,
  };
}
