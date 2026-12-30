import fs from 'node:fs/promises';
import { config } from '../config.js';

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return Number((sorted[idx] * 1000).toFixed(1)); // ms
}

export async function collectNginxLatencyAndErrors() {
  try {
    const stat = await fs.stat(config.nginxMetricsLogPath);
    const maxBytes = 2 * 1024 * 1024; // Read last 2 MB
    const start = Math.max(0, stat.size - maxBytes);
    const fh = await fs.open(config.nginxMetricsLogPath, 'r');
    const buf = Buffer.alloc(stat.size - start);
    await fh.read(buf, 0, buf.length, start);
    await fh.close();

    const lines = buf.toString('utf8').split('\n').filter(Boolean);
    const latencies = [];
    const statusCounts = { '2xx': 0, '3xx': 0, '4xx': 0, '5xx': 0 };
    const hostStats = new Map();
    const recentErrors = [];

    for (const line of lines) {
      let entry;
      try {
        entry = JSON.parse(line);
      } catch {
        continue;
      }

      const rt = Number(entry.request_time || 0);
      latencies.push(rt);

      const s = Number(entry.status || 0);
      if (s >= 500) statusCounts['5xx']++;
      else if (s >= 400) statusCounts['4xx']++;
      else if (s >= 300) statusCounts['3xx']++;
      else if (s >= 200) statusCounts['2xx']++;

      const host = entry.host || 'unknown';
      const cur = hostStats.get(host) || { host, requests: 0, errors: 0, bytesSent: 0 };
      cur.requests++;
      cur.bytesSent += Number(entry.bytes_sent || 0);
      if (s >= 400) cur.errors++;
      hostStats.set(host, cur);

      if (s >= 500 || s === 429) {
        recentErrors.push({
          ts: entry.ts,
          host,
          method: entry.method,
          uri: entry.uri,
          status: s,
          ms: Number((rt * 1000).toFixed(1)),
        });
      }
    }

    latencies.sort((a, b) => a - b);

    return {
      status: 'ok',
      sampleSize: latencies.length,
      latencyMs: {
        p50: percentile(latencies, 50),
        p95: percentile(latencies, 95),
        p99: percentile(latencies, 99),
      },
      statusCounts,
      topHosts: Array.from(hostStats.values())
        .sort((a, b) => b.requests - a.requests)
        .slice(0, 10),
      recentErrors: recentErrors.slice(-15).reverse(),
    };
  } catch (err) {
    return {
      status: 'unavailable',
      error: err.code === 'ENOENT' ? 'NGINX metrics log not found yet' : err.message,
      sampleSize: 0,
      latencyMs: { p50: 0, p95: 0, p99: 0 },
      statusCounts: { '2xx': 0, '3xx': 0, '4xx': 0, '5xx': 0 },
      topHosts: [],
      recentErrors: [],
    };
  }
}
