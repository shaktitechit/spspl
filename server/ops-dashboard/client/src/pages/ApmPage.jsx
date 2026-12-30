import React, { useEffect, useState } from 'react';

export default function ApmPage() {
  const [data, setData] = useState(null);
  const [host, setHost] = useState('');
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');

  const load = async () => {
    const params = new URLSearchParams({ host, status, q });
    const res = await fetch(`/api/apm?${params}`);
    if (res.ok) setData(await res.json());
  };

  useEffect(() => {
    load();
  }, [host, status, q]);

  return (
    <div className="space-y-6">
      {/* Filters */}
      <div className="flex flex-wrap gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 text-xs">
        <input
          value={host}
          onChange={(e) => setHost(e.target.value)}
          placeholder="Filter host (e.g. api-opms)"
          className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
        />
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
        >
          <option value="">All Error Codes (4xx/5xx)</option>
          <option value="5xx">5xx Server Errors</option>
          <option value="4xx">4xx Client Errors</option>
          <option value="429">429 Rate Limited</option>
        </select>
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search URI or IP..."
          className="flex-1 min-w-[180px] px-3 py-1.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
        />
      </div>

      {/* Latency Percentiles */}
      <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 text-xs">
        <StatBox label="P50 Edge" value={`${data?.latencyMs?.p50 ?? 0} ms`} />
        <StatBox label="P90 Edge" value={`${data?.latencyMs?.p90 ?? 0} ms`} />
        <StatBox label="P95 Edge" value={`${data?.latencyMs?.p95 ?? 0} ms`} />
        <StatBox label="P99 Edge" value={`${data?.latencyMs?.p99 ?? 0} ms`} />
        <StatBox label="P95 Upstream" value={`${data?.upstreamLatencyMs?.p95 ?? 0} ms`} />
        <StatBox label="429 / 5xx" value={`${data?.statusCounts?.['429'] ?? 0} / ${data?.statusCounts?.['5xx'] ?? 0}`} />
      </div>

      {/* Per-Host Breakdown */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <h2 className="text-sm font-semibold">Per-Service Latency &amp; Error Rate</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2">Host</th>
                <th className="py-2">Requests</th>
                <th className="py-2">Errors</th>
                <th className="py-2">P50</th>
                <th className="py-2">P95</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {(data?.topHosts || []).map((h) => (
                <tr key={h.host}>
                  <td className="py-2 font-medium">{h.host}</td>
                  <td className="py-2 font-mono">{h.requests}</td>
                  <td className="py-2 font-mono text-amber-400">{h.errors}</td>
                  <td className="py-2 font-mono">{h.p50Ms} ms</td>
                  <td className="py-2 font-mono">{h.p95Ms} ms</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Error Explorer */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <h2 className="text-sm font-semibold">Recent Errors &amp; Rate Limits</h2>
        <div className="overflow-x-auto max-h-80">
          <table className="w-full text-left text-xs">
            <thead className="text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2">Status</th>
                <th className="py-2">Method</th>
                <th className="py-2">Endpoint</th>
                <th className="py-2">Client IP</th>
                <th className="py-2">Latency</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {(data?.recentErrors || []).map((e, idx) => (
                <tr key={idx}>
                  <td className={`py-1.5 font-mono font-semibold ${e.status >= 500 ? 'text-rose-400' : 'text-amber-400'}`}>{e.status}</td>
                  <td className="py-1.5 font-mono">{e.method}</td>
                  <td className="py-1.5 font-mono truncate max-w-[280px]">{e.host}{e.uri}</td>
                  <td className="py-1.5 font-mono text-slate-400">{e.ip}</td>
                  <td className="py-1.5 font-mono">{e.ms} ms</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function StatBox({ label, value }) {
  return (
    <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
      <div className="text-slate-400">{label}</div>
      <div className="text-lg font-semibold mt-0.5">{value}</div>
    </div>
  );
}
