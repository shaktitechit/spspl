import React, { useEffect, useRef, useState } from 'react';

function fmtBytes(bytes) {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${units[i]}`;
}

export default function TrafficPage() {
  const [data, setData] = useState(null);
  const [liveEvents, setLiveEvents] = useState([]);
  const [liveStats, setLiveStats] = useState({ rps: 0, eps: 0, bps: 0 });
  const [paused, setPaused] = useState(false);
  const [liveQuery, setLiveQuery] = useState('');
  const [liveStatusFilter, setLiveStatusFilter] = useState('');
  const pausedRef = useRef(false);
  pausedRef.current = paused;

  useEffect(() => {
    fetch('/api/traffic')
      .then((r) => (r.ok ? r.json() : null))
      .then(setData);
  }, []);

  useEffect(() => {
    const es = new EventSource('/api/stream/traffic');
    es.addEventListener('entries', (ev) => {
      if (pausedRef.current) return;
      try {
        const { events } = JSON.parse(ev.data);
        setLiveEvents((prev) => [...events.slice().reverse(), ...prev].slice(0, 200));
      } catch {
        // ignore
      }
    });
    es.addEventListener('stats', (ev) => {
      if (pausedRef.current) return;
      try {
        setLiveStats(JSON.parse(ev.data));
      } catch {
        // ignore
      }
    });
    return () => es.close();
  }, []);

  const filteredLive = liveEvents.filter((e) => {
    if (liveStatusFilter === '2xx' && (e.status < 200 || e.status >= 300)) return false;
    if (liveStatusFilter === '4xx' && (e.status < 400 || e.status >= 500)) return false;
    if (liveStatusFilter === '5xx' && e.status < 500) return false;
    if (liveStatusFilter === '429' && e.status !== 429) return false;
    if (liveQuery) {
      const q = liveQuery.toLowerCase();
      if (!`${e.host} ${e.uri} ${e.ip} ${e.method}`.toLowerCase().includes(q)) return false;
    }
    return true;
  });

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

      {/* Live Traffic Stream */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <h2 className="text-sm font-semibold">Live Traffic Stream</h2>
            <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 text-[11px] font-mono">
              {liveStats.rps} req/s
            </span>
            <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-400 text-[11px] font-mono">
              {liveStats.eps} err/s
            </span>
            <span className="px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-400 text-[11px] font-mono">
              {(liveStats.bps / 1024).toFixed(1)} KB/s
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <input
              value={liveQuery}
              onChange={(e) => setLiveQuery(e.target.value)}
              placeholder="Filter host, IP, URI..."
              className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
            <select
              value={liveStatusFilter}
              onChange={(e) => setLiveStatusFilter(e.target.value)}
              className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            >
              <option value="">All Status</option>
              <option value="2xx">2xx</option>
              <option value="4xx">4xx</option>
              <option value="5xx">5xx</option>
              <option value="429">429</option>
            </select>
            <button
              onClick={() => setPaused((p) => !p)}
              className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {paused ? 'Resume' : 'Pause'}
            </button>
            <button
              onClick={() => setLiveEvents([])}
              className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Clear
            </button>
          </div>
        </div>
        <div className="overflow-x-auto max-h-72">
          <table className="w-full text-left text-xs">
            <thead className="text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-1.5">Time</th>
                <th className="py-1.5">Status</th>
                <th className="py-1.5">Method</th>
                <th className="py-1.5">Host &amp; URI</th>
                <th className="py-1.5">Client IP</th>
                <th className="py-1.5">Latency</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {filteredLive.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-3 text-slate-400">Waiting for live requests...</td>
                </tr>
              ) : (
                filteredLive.map((e, idx) => (
                  <tr key={`${e.ts}-${idx}`}>
                    <td className="py-1 font-mono text-slate-400 whitespace-nowrap">
                      {e.ts ? new Date(e.ts).toLocaleTimeString() : '—'}
                    </td>
                    <td
                      className={`py-1 font-mono font-semibold ${
                        e.status >= 500
                          ? 'text-rose-400'
                          : e.status >= 400
                          ? 'text-amber-400'
                          : 'text-emerald-400'
                      }`}
                    >
                      {e.status}
                    </td>
                    <td className="py-1 font-mono">{e.method}</td>
                    <td className="py-1 font-mono truncate max-w-[300px]">{e.host}{e.uri}</td>
                    <td className="py-1 font-mono text-slate-400">{e.ip}</td>
                    <td className="py-1 font-mono">{e.ms} ms</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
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
