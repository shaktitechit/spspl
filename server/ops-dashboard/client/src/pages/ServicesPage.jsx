import React, { useEffect, useState } from 'react';
import { Terminal, X } from 'lucide-react';

export default function ServicesPage() {
  const [data, setData] = useState(null);
  const [search, setSearch] = useState('');
  const [logModal, setLogModal] = useState(null);

  useEffect(() => {
    const load = async () => {
      const res = await fetch('/api/services');
      if (res.ok) setData(await res.json());
    };
    load();
    const id = setInterval(load, 15000);
    return () => clearInterval(id);
  }, []);

  const openLogs = async (c) => {
    setLogModal({ name: c.name, logs: 'Loading logs...' });
    const res = await fetch(`/api/services/containers/${c.id}/logs?tail=150`);
    const body = await res.json();
    setLogModal({ name: c.name, logs: body.logs || body.error || 'No logs available' });
  };

  const containers = (data?.docker?.containers || []).filter(
    (c) => !search || c.name.toLowerCase().includes(search.toLowerCase()) || c.image.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Endpoint & SSL Matrix */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <h2 className="text-sm font-semibold">Endpoints &amp; SSL Certificate Expiry</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
          {(data?.availability?.monitors || []).map((m) => (
            <div key={m.name} className="flex items-center justify-between p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <div className="min-w-0 pr-2">
                <div className="font-medium truncate">{m.name}</div>
                <div className="text-[11px] text-slate-400">
                  {m.sslDaysLeft != null ? `SSL: ${m.sslDaysLeft}d left` : 'SSL: —'} · HTTP {m.httpStatus || 0}
                </div>
              </div>
              <span className={`px-2 py-0.5 rounded font-mono shrink-0 ${m.up ? 'bg-emerald-500/15 text-emerald-400' : 'bg-rose-500/15 text-rose-400'}`}>
                {m.up ? `${m.latencyMs}ms` : 'DOWN'}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Docker Containers */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">
            Docker Containers ({data?.docker?.running ?? 0}/{data?.docker?.total ?? 0} running)
          </h2>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter container or image..."
            className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
          />
        </div>

        {data?.docker?.status === 'unavailable' ? (
          <div className="text-xs text-amber-400">{data.docker.error}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-2 pr-3">Name</th>
                  <th className="py-2 pr-3">State</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Ports</th>
                  <th className="py-2 text-right">Logs</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {containers.map((c) => (
                  <tr key={c.id}>
                    <td className="py-2 pr-3 font-medium">{c.name}</td>
                    <td className="py-2 pr-3">
                      <span className={`px-2 py-0.5 rounded ${c.state === 'running' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-rose-500/15 text-rose-400'}`}>
                        {c.state}
                      </span>
                    </td>
                    <td className="py-2 pr-3 text-slate-400">{c.status}</td>
                    <td className="py-2 pr-3 font-mono text-[11px] text-slate-400">{c.ports.slice(0, 2).join(', ') || 'internal'}</td>
                    <td className="py-2 text-right">
                      <button
                        onClick={() => openLogs(c)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Terminal className="w-3 h-3" /> Logs
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {logModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-4xl rounded-xl border border-slate-800 bg-slate-900 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold font-mono">{logModal.name} — Logs</h3>
              <button onClick={() => setLogModal(null)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <pre className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-300 max-h-[65vh] overflow-auto whitespace-pre-wrap">
              {logModal.logs}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
