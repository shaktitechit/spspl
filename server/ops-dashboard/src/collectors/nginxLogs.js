import fs from 'node:fs/promises';
import { config } from '../config.js';

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return Number((sorted[idx] * 1000).toFixed(1));
}

export async function collectNginxLatencyAndErrors(filters = {}) {
  try {
    const stat = await fs.stat(config.nginxMetricsLogPath);
    const maxBytes = 4 * 1024 * 1024; // Tail last 4 MB
    const start = Math.max(0, stat.size - maxBytes);
    const fh = await fs.open(config.nginxMetricsLogPath, 'r');
    const buf = Buffer.alloc(stat.size - start);
    await fh.read(buf, 0, buf.length, start);
    await fh.close();

    const lines = buf.toString('utf8').split('\n').filter(Boolean);
    const reqTimes = [];
    const upstreamTimes = [];
    const statusCounts = { '2xx': 0, '3xx': 0, '4xx': 0, '5xx': 0, '429': 0 };
    const methodCounts = {};
    const hostStats = new Map();
    const ipStats = new Map();
    const uriStats = new Map();
    const slowRequests = [];
    const errorRequests = [];

    const hostFilter = (filters.host || '').toLowerCase();
    const statusFilter = filters.status || '';
    const queryFilter = (filters.q || '').toLowerCase();

    for (const line of lines) {
      let entry;
      try {
        entry = JSON.parse(line);
      } catch {
        continue;
      }

      const host = entry.host || 'unknown';
      const uri = entry.uri || '/';
      const method = entry.method || 'GET';
      const ip = entry.remote_addr || 'unknown';
      const bytes = Number(entry.bytes_sent || 0);
      const s = Number(entry.status || 0);
      const rt = Number(entry.request_time || 0);
      const urtRaw = Number(entry.upstream_response_time);
      const urt = Number.isFinite(urtRaw) ? urtRaw : null;

      if (hostFilter && !host.toLowerCase().includes(hostFilter)) continue;
      if (queryFilter && !uri.toLowerCase().includes(queryFilter) && !ip.includes(queryFilter)) {
        continue;
      }

      reqTimes.push(rt);
      if (urt !== null) upstreamTimes.push(urt);
      methodCounts[method] = (methodCounts[method] || 0) + 1;

      const ipCur = ipStats.get(ip) || { ip, requests: 0, errors: 0, bytesSent: 0 };
      ipCur.requests++;
      ipCur.bytesSent += bytes;
      if (s >= 400) ipCur.errors++;
      ipStats.set(ip, ipCur);

      const uriCur = uriStats.get(uri) || { uri, requests: 0, errors: 0, bytesSent: 0 };
      uriCur.requests++;
      uriCur.bytesSent += bytes;
      if (s >= 400) uriCur.errors++;
      uriStats.set(uri, uriCur);

      if (s === 429) statusCounts['429']++;
      if (s >= 500) statusCounts['5xx']++;
      else if (s >= 400) statusCounts['4xx']++;
      else if (s >= 300) statusCounts['3xx']++;
      else if (s >= 200) statusCounts['2xx']++;

      const cur = hostStats.get(host) || { host, requests: 0, errors: 0, bytesSent: 0, latencies: [] };
      cur.requests++;
      cur.bytesSent += Number(entry.bytes_sent || 0);
      cur.latencies.push(rt);
      if (s >= 400) cur.errors++;
      hostStats.set(host, cur);

      const ms = Number((rt * 1000).toFixed(1));
      const upMs = urt !== null ? Number((urt * 1000).toFixed(1)) : null;

      if (ms >= 500) {
        slowRequests.push({
          ts: entry.ts,
          ip: entry.remote_addr,
          host,
          method: entry.method,
          uri,
          status: s,
          ms,
          upstreamMs: upMs,
        });
      }

      const matchesStatus =
        !statusFilter ||
        (statusFilter === '5xx' && s >= 500) ||
        (statusFilter === '4xx' && s >= 400 && s < 500) ||
        (statusFilter === '429' && s === 429) ||
        String(s) === statusFilter;

      if (s >= 400 && matchesStatus) {
        errorRequests.push({
          ts: entry.ts,
          ip: entry.remote_addr,
          host,
          method: entry.method,
          uri,
          status: s,
          ms,
          upstreamMs: upMs,
        });
      }
    }

    reqTimes.sort((a, b) => a - b);
    upstreamTimes.sort((a, b) => a - b);

    const topHosts = Array.from(hostStats.values())
      .map((h) => {
        h.latencies.sort((a, b) => a - b);
        return {
          host: h.host,
          requests: h.requests,
          errors: h.errors,
          bytesSent: h.bytesSent,
          p50Ms: percentile(h.latencies, 50),
          p95Ms: percentile(h.latencies, 95),
        };
      })
      .sort((a, b) => b.requests - a.requests)
      .slice(0, 15);

    const topSourceIps = Array.from(ipStats.values())
      .sort((a, b) => b.requests - a.requests)
      .slice(0, 15);

    const topEndpoints = Array.from(uriStats.values())
      .sort((a, b) => b.requests - a.requests)
      .slice(0, 15);

    return {
      status: 'ok',
      sampleSize: reqTimes.length,
      latencyMs: {
        p50: percentile(reqTimes, 50),
        p90: percentile(reqTimes, 90),
        p95: percentile(reqTimes, 95),
        p99: percentile(reqTimes, 99),
      },
      upstreamLatencyMs: {
        p50: percentile(upstreamTimes, 50),
        p95: percentile(upstreamTimes, 95),
      },
      statusCounts,
      methodCounts,
      topHosts,
      topSourceIps,
      topEndpoints,
      slowRequests: slowRequests.slice(-30).reverse(),
      recentErrors: errorRequests.slice(-50).reverse(),
    };
  } catch (err) {
    return {
      status: 'unavailable',
      error: err.code === 'ENOENT' ? 'NGINX metrics log not found yet' : err.message,
      sampleSize: 0,
      latencyMs: { p50: 0, p90: 0, p95: 0, p99: 0 },
      upstreamLatencyMs: { p50: 0, p95: 0 },
      statusCounts: { '2xx': 0, '3xx': 0, '4xx': 0, '5xx': 0, '429': 0 },
      methodCounts: {},
      topHosts: [],
      topSourceIps: [],
      topEndpoints: [],
      slowRequests: [],
      recentErrors: [],
    };
  }
}
