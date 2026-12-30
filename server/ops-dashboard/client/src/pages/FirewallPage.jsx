import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';

export default function FirewallPage() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [ip, setIp] = useState('');
  const [port, setPort] = useState('');
  const [comment, setComment] = useState('');
  const [msg, setMsg] = useState('');

  const load = async () => {
    const res = await fetch('/api/firewall');
    if (res.ok) setData(await res.json());
  };

  useEffect(() => {
    load();
  }, []);

  const submitRule = async (action) => {
    setMsg('');
    const res = await fetch(`/api/firewall/${action}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ip, port: port || undefined, comment: comment || undefined }),
    });
    const d = await res.json().catch(() => ({}));
    if (res.ok) {
      setMsg(`Rule applied: ${action.toUpperCase()} ${ip}`);
      setIp('');
      setPort('');
      setComment('');
      load();
    } else {
      setMsg(d.error || 'Failed to apply firewall rule');
    }
  };

  const triggerBackup = async () => {
    setMsg('');
    const res = await fetch('/api/firewall/backup', { method: 'POST' });
    const d = await res.json().catch(() => ({}));
    setMsg(res.ok ? d.stdout || 'Firewall backup created' : d.error || 'Backup failed');
  };

  if (!data) return <div className="text-xs text-slate-400">Loading firewall telemetry...</div>;

  return (
    <div className="space-y-6">
      {msg && (
        <div className="p-3 rounded-lg bg-indigo-500/15 border border-indigo-500/30 text-xs text-indigo-300">{msg}</div>
      )}

      {data.status !== 'ok' && (
        <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300">
          Host Agent status: {data.status} ({data.error || 'Install spit-host-agent on spit to enable live firewall telemetry'})
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-slate-400">Firewall Status</div>
          <div className={`text-xl font-semibold mt-1 ${data.active ? 'text-emerald-400' : 'text-rose-400'}`}>
            {data.active == null ? 'N/A' : data.active ? 'ACTIVE' : 'INACTIVE'}
          </div>
        </div>
        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-slate-400">DOCKER-USER Accepted</div>
          <div className="text-xl font-semibold mt-1">{(data.dockerUser?.acceptedPackets ?? 0).toLocaleString()}</div>
        </div>
        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-slate-400">DOCKER-USER Dropped</div>
          <div className="text-xl font-semibold mt-1 text-amber-400">{(data.dockerUser?.droppedPackets ?? 0).toLocaleString()}</div>
        </div>
        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <div className="text-slate-400">Unexpected Exposures</div>
          <div className={`text-xl font-semibold mt-1 ${data.unexpectedExposures?.length ? 'text-rose-400' : 'text-emerald-400'}`}>
            {data.unexpectedExposures?.length ?? 0}
          </div>
        </div>
      </div>

      {/* Admin Controls */}
      {user?.role === 'admin' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">Firewall Rule Manager &amp; Backup</h2>
            <button
              onClick={triggerBackup}
              className="px-3 py-1.5 rounded-lg text-xs border border-slate-700 hover:bg-slate-800"
            >
              Create Config Backup
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 text-xs">
            <input
              value={ip}
              onChange={(e) => setIp(e.target.value)}
              placeholder="IP or CIDR (e.g. 1.2.3.4)"
              className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800"
            />
            <input
              value={port}
              onChange={(e) => setPort(e.target.value)}
              placeholder="Port (optional)"
              className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800"
            />
            <input
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Comment"
              className="px-3 py-2 rounded-lg bg-slate-950 border border-slate-800"
            />
            <button
              onClick={() => submitRule('allow')}
              disabled={!ip}
              className="px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-40"
            >
              Allow IP
            </button>
            <button
              onClick={() => submitRule('deny')}
              disabled={!ip}
              className="px-3 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white disabled:opacity-40"
            >
              Deny IP
            </button>
          </div>
        </div>
      )}

      {/* Listening Ports & Recent Drops */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h2 className="text-sm font-semibold">Listening TCP Ports ({data.ports?.length ?? 0})</h2>
          <div className="overflow-x-auto max-h-72">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-2">Address</th>
                  <th className="py-2">Port</th>
                  <th className="py-2">Exposure</th>
                  <th className="py-2">Process</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {(data.ports || []).map((p, i) => (
                  <tr key={`${p.addr}-${p.port}-${i}`}>
                    <td className="py-1.5 font-mono">{p.addr}</td>
                    <td className="py-1.5 font-mono">{p.port}</td>
                    <td className="py-1.5">
                      {p.unexpected ? (
                        <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-400">Unexpected Public</span>
                      ) : p.firewalledBy ? (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400">Firewalled ({p.firewalledBy})</span>
                      ) : p.isPublic ? (
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300">Public</span>
                      ) : (
                        <span className="text-slate-400">Local/VPN</span>
                      )}
                    </td>
                    <td className="py-1.5 font-mono text-slate-400 truncate max-w-[160px]">{p.process}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <h2 className="text-sm font-semibold">Recent Blocked Container Ingress (SPIT-DOCKER-DROP)</h2>
          <pre className="text-[11px] font-mono bg-slate-950 border border-slate-800 rounded-lg p-3 max-h-72 overflow-auto text-slate-300 whitespace-pre-wrap">
            {(data.recentDrops || []).length ? data.recentDrops.join('\n') : 'No recent SPIT-DOCKER-DROP events.'}
          </pre>
        </div>
      </div>

      {/* Raw UFW Status */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
        <h2 className="text-sm font-semibold">UFW Ruleset</h2>
        <pre className="text-[11px] font-mono bg-slate-950 border border-slate-800 rounded-lg p-3 max-h-64 overflow-auto text-slate-300 whitespace-pre-wrap">
          {data.ufwRaw || 'Unavailable'}
        </pre>
      </div>
    </div>
  );
}
