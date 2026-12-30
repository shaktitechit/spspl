import React, { useEffect, useState } from 'react';

function fmtBytes(bytes) {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${units[i]}`;
}

export default function TrafficPage() {
  const [data, setData] = useState(null);

  useEffect(() => {
    fetch('/api/traffic')
      .then((r) => (r.ok ? r.json() : null))
      .then(setData);
  }, []);

  if (!data) return <div className="text-xs text-slate-400">Loading traffic analytics...</div>;
  if (data.status !== 'ok') return <div className="text-xs text-amber-400">{data.error}</div>;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-slate-400">Total Requests</div>
          <div className="text-xl font-semibold mt-1">{data.totalRequests?.toLocaleString()}</div>
        </div>
        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-slate-400">Unique Visitors</div>
          <div className="text-xl font-semibold mt-1">{data.uniqueVisitors?.toLocaleString()}</div>
        </div>
        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-slate-400">Total Bandwidth</div>
          <div className="text-xl font-semibold mt-1">{fmtBytes(data.bandwidthBytes)}</div>
        </div>
        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-slate-400">Countries Tracked</div>
          <div className="text-xl font-semibold mt-1">{data.countries?.length ?? 0}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Country-Level Table */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h2 className="text-sm font-semibold">Country-Wise Traffic</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-2">Country</th>
                  <th className="py-2">Requests</th>
                  <th className="py-2">Share</th>
                  <th className="py-2">Bandwidth</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {(data.countries || []).map((c) => (
                  <tr key={`${c.continent}-${c.country}`}>
                    <td className="py-2 font-medium">{c.country}</td>
                    <td className="py-2 font-mono">{c.hits.toLocaleString()}</td>
                    <td className="py-2">
                      <div className="flex items-center gap-2">
                        <div className="w-20 h-1.5 rounded bg-slate-800 overflow-hidden">
                          <div className="h-full bg-indigo-500" style={{ width: `${Math.min(100, c.hitsPct)}%` }} />
                        </div>
                        <span className="font-mono text-slate-400">{c.hitsPct}%</span>
                      </div>
                    </td>
                    <td className="py-2 font-mono text-slate-400">{fmtBytes(c.bytes)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Top Requested URIs */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h2 className="text-sm font-semibold">Top Requested URIs</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-2">URI</th>
                  <th className="py-2">Hits</th>
                  <th className="py-2">Bandwidth</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {(data.topRequests || []).map((r) => (
                  <tr key={r.uri}>
                    <td className="py-2 font-mono truncate max-w-[240px]">{r.uri}</td>
                    <td className="py-2 font-mono">{r.hits.toLocaleString()}</td>
                    <td className="py-2 font-mono text-slate-400">{fmtBytes(r.bytes)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* V2.1 HTTP Methods & Top Source IPs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h2 className="text-sm font-semibold">HTTP Methods &amp; Status Distribution (Live NGINX Log)</h2>
          <div className="flex flex-wrap gap-2 text-xs">
            {Object.entries(data.methodCounts || {}).map(([method, count]) => (
              <span key={method} className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 font-mono">
                {method}: <span className="text-indigo-400">{count}</span>
              </span>
            ))}
          </div>
          <div className="flex flex-wrap gap-2 text-xs pt-2">
            {Object.entries(data.statusCounts || {}).map(([code, count]) => (
              <span key={code} className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 font-mono">
                {code}: <span className={code === '5xx' ? 'text-rose-400' : 'text-emerald-400'}>{count}</span>
              </span>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h2 className="text-sm font-semibold">Top Source IPs &amp; Bandwidth</h2>
          <div className="overflow-x-auto max-h-64">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-2">Client IP</th>
                  <th className="py-2">Requests</th>
                  <th className="py-2">Errors</th>
                  <th className="py-2">Bandwidth</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {(data.topSourceIps || []).map((row) => (
                  <tr key={row.ip}>
                    <td className="py-1.5 font-mono">{row.ip}</td>
                    <td className="py-1.5 font-mono">{row.requests.toLocaleString()}</td>
                    <td className="py-1.5 font-mono text-amber-400">{row.errors}</td>
                    <td className="py-1.5 font-mono text-slate-400">{fmtBytes(row.bytesSent)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
