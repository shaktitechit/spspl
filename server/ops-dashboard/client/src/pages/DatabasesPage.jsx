import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';

function fmtBytes(bytes) {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${units[i]}`;
}

export default function DatabasesPage() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    const load = async () => {
      try {
        const res = await fetch('/api/databases');
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          setErr(body.error || `HTTP ${res.status}`);
          return;
        }
        setErr('');
        setData(await res.json());
      } catch (e) {
        setErr(e.message);
      }
    };
    load();
    const id = setInterval(load, 20000);
    return () => clearInterval(id);
  }, []);

  if (err && !data) return <div className="text-xs text-rose-400">Failed to load databases: {err}</div>;
  if (!data) return <div className="text-xs text-slate-400">Loading database &amp; backup telemetry...</div>;

  const { mongo, redis, backups, diskForecast } = data;

  return (
    <div className="space-y-6">
      {/* MongoDB & Redis Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* MongoDB Card */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">MongoDB (27017)</h2>
            <span className={`px-2 py-0.5 rounded ${mongo?.status === 'ok' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-rose-500/15 text-rose-400'}`}>
              {mongo?.status === 'ok' ? `v${mongo.version}` : mongo?.status}
            </span>
          </div>
          {mongo?.status === 'ok' ? (
            <div className="grid grid-cols-2 gap-2">
              <div className="p-2 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div className="text-slate-400">Connections</div>
                <div className="font-semibold text-sm">{mongo.connections.current} / {mongo.connections.available}</div>
              </div>
              <div className="p-2 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div className="text-slate-400">Resident RAM</div>
                <div className="font-semibold text-sm">{mongo.memResidentMb} MB</div>
              </div>
              <div className="p-2 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div className="text-slate-400">Total Size</div>
                <div className="font-semibold text-sm">{fmtBytes(mongo.totalSizeBytes)}</div>
              </div>
              <div className="p-2 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div className="text-slate-400">Queries / Inserts</div>
                <div className="font-semibold text-sm">{mongo.opcounters.query} / {mongo.opcounters.insert}</div>
              </div>
            </div>
          ) : (
            <div className="text-amber-400">{mongo?.error || 'Unavailable'}</div>
          )}
        </div>

        {/* Redis Prod & Dev */}
        {['prod', 'dev'].map((env) => {
          const r = redis?.[env];
          return (
            <div key={env} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold">Redis {env.toUpperCase()} ({r?.port})</h2>
                <span className={`px-2 py-0.5 rounded ${r?.status === 'ok' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-rose-500/15 text-rose-400'}`}>
                  {r?.status === 'ok' ? `v${r.version}` : r?.status}
                </span>
              </div>
              {r?.status === 'ok' ? (
                <div className="grid grid-cols-2 gap-2">
                  <div className="p-2 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <div className="text-slate-400">Memory Used</div>
                    <div className="font-semibold text-sm">{r.usedMemoryHuman}</div>
                  </div>
                  <div className="p-2 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <div className="text-slate-400">Clients</div>
                    <div className="font-semibold text-sm">{r.connectedClients}</div>
                  </div>
                  <div className="p-2 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <div className="text-slate-400">Cache Hit Rate</div>
                    <div className="font-semibold text-sm">{r.hitRatePct != null ? `${r.hitRatePct}%` : '—'}</div>
                  </div>
                  <div className="p-2 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                    <div className="text-slate-400">Evicted Keys</div>
                    <div className="font-semibold text-sm">{r.evictedKeys}</div>
                  </div>
                </div>
              ) : (
                <div className="text-amber-400">{r?.error || 'Unavailable'}</div>
              )}
            </div>
          );
        })}
      </div>

      {/* Backup Monitor & Disk Forecast */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Backup Monitor ({backups?.dir})</h2>
            <span
              className={`px-2 py-0.5 rounded uppercase font-semibold ${
                backups?.health === 'healthy'
                  ? 'bg-emerald-500/15 text-emerald-400'
                  : backups?.health === 'stale'
                  ? 'bg-amber-500/15 text-amber-400'
                  : 'bg-rose-500/15 text-rose-400'
              }`}
            >
              {backups?.health || backups?.status}
            </span>
          </div>

          {backups?.status !== 'ok' ? (
            <div className="text-amber-400">{backups?.error}</div>
          ) : (
            <>
              <div className="text-slate-400">
                Total: <span className="text-slate-200 font-medium">{backups.totalFiles} files</span> ({fmtBytes(backups.totalSizeBytes)})
                {backups.latest && ` · Latest: ${backups.latest.name} (${backups.latest.ageHours}h ago)`}
              </div>
              <div className="overflow-x-auto max-h-60">
                <table className="w-full text-left">
                  <thead className="text-slate-400 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="py-1.5">Backup File</th>
                      <th className="py-1.5">Size</th>
                      <th className="py-1.5">Modified</th>
                      {user?.role === 'admin' && <th className="py-1.5 text-right">Download</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {(backups.recent || []).map((f) => (
                      <tr key={f.name}>
                        <td className="py-1.5 font-mono">{f.name}</td>
                        <td className="py-1.5 font-mono">{fmtBytes(f.sizeBytes)}</td>
                        <td className="py-1.5 text-slate-400">{new Date(f.modifiedAt).toLocaleString()}</td>
                        {user?.role === 'admin' && (
                          <td className="py-1.5 text-right">
                            <a
                              href={`/api/databases/backups/download?file=${encodeURIComponent(f.name)}`}
                              download
                              className="px-2 py-0.5 rounded border border-indigo-500/40 text-indigo-400 hover:bg-indigo-500/10 inline-block"
                            >
                              Download
                            </a>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        {/* Disk Forecast */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
          <h2 className="text-sm font-semibold">7-Day Disk Forecast</h2>
          {diskForecast?.status === 'ok' ? (
            <div className="space-y-2">
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div className="text-slate-400">Current Disk Used</div>
                <div className="text-xl font-semibold mt-0.5">{diskForecast.currentPct}%</div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div className="text-slate-400">Growth Rate</div>
                <div className="text-base font-semibold mt-0.5">{diskForecast.slopePctPerDay}% / day</div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div className="text-slate-400">Est. Time to 90% Full</div>
                <div className="text-base font-semibold mt-0.5 text-emerald-400">
                  {diskForecast.daysUntil90Pct != null ? `~${diskForecast.daysUntil90Pct} days` : 'Stable'}
                </div>
              </div>
            </div>
          ) : (
            <div className="text-slate-400">Collecting 7-day disk rollups for trend forecast...</div>
          )}
        </div>
      </div>

      {/* MongoDB Database Sizes */}
      {mongo?.databases?.length > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
          <h2 className="text-sm font-semibold">MongoDB Databases</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {mongo.databases.map((d) => (
              <div key={d.name} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex justify-between">
                <span className="font-mono truncate pr-2">{d.name}</span>
                <span className="text-slate-400 shrink-0">{fmtBytes(d.sizeBytes)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
