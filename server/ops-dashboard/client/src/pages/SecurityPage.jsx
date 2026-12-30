import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';

export default function SecurityPage() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [msg, setMsg] = useState('');
  const [banIpInput, setBanIpInput] = useState('');
  const [banDuration, setBanDuration] = useState('4h');
  const [banReason, setBanReason] = useState('manual-ops-ban');

  const load = async () => {
    const res = await fetch('/api/security');
    if (res.ok) setData(await res.json());
  };

  useEffect(() => {
    load();
  }, []);

  const banIp = async (e) => {
    e.preventDefault();
    setMsg('');
    const res = await fetch('/api/security/decisions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ip: banIpInput, duration: banDuration, reason: banReason }),
    });
    const d = await res.json().catch(() => ({}));
    if (res.ok) {
      setMsg(`Banned ${banIpInput} for ${banDuration}`);
      setBanIpInput('');
      load();
    } else {
      setMsg(d.error || 'Failed to ban IP');
    }
  };

  const unbanIp = async (ip) => {
    setMsg('');
    const res = await fetch(`/api/security/decisions/${encodeURIComponent(ip)}`, { method: 'DELETE' });
    if (res.ok) {
      setMsg(`Unbanned ${ip}`);
      load();
    } else {
      const d = await res.json().catch(() => ({}));
      setMsg(d.error || 'Failed to unban');
    }
  };

  return (
    <div className="space-y-6">
      {msg && (
        <div className="p-3 rounded-lg bg-indigo-500/15 border border-indigo-500/30 text-xs text-indigo-300">{msg}</div>
      )}

      {/* V2.1 Classification, Top Attackers & Manual Ban */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 text-xs">
          <h2 className="text-sm font-semibold">Attack Classification</h2>
          {(data?.attackCategories || []).length === 0 ? (
            <div className="text-slate-400">No recent alerts</div>
          ) : (
            data.attackCategories.map((c) => (
              <div key={c.category} className="flex justify-between py-1 border-b border-slate-800/60">
                <span>{c.category}</span>
                <span className="font-mono text-amber-400">{c.count}</span>
              </div>
            ))
          )}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 text-xs">
          <h2 className="text-sm font-semibold">Top Attacking IPs</h2>
          {(data?.topAttackingIps || []).length === 0 ? (
            <div className="text-slate-400">No recent attackers</div>
          ) : (
            data.topAttackingIps.slice(0, 6).map((ip) => (
              <div key={ip.ip} className="flex justify-between py-1 border-b border-slate-800/60">
                <span className="font-mono">{ip.ip} {ip.country ? `(${ip.country})` : ''}</span>
                <span className="font-mono text-rose-400">{ip.alerts} alerts</span>
              </div>
            ))
          )}
        </div>

        {user?.role === 'admin' && (
          <form onSubmit={banIp} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2 text-xs">
            <h2 className="text-sm font-semibold">Manual IP Ban</h2>
            <input
              value={banIpInput}
              onChange={(e) => setBanIpInput(e.target.value)}
              placeholder="IP or CIDR"
              className="w-full px-2.5 py-1.5 rounded bg-slate-950 border border-slate-800"
              required
            />
            <div className="flex gap-2">
              <input
                value={banDuration}
                onChange={(e) => setBanDuration(e.target.value)}
                placeholder="4h"
                className="w-24 px-2.5 py-1.5 rounded bg-slate-950 border border-slate-800"
              />
              <input
                value={banReason}
                onChange={(e) => setBanReason(e.target.value)}
                placeholder="Reason"
                className="flex-1 px-2.5 py-1.5 rounded bg-slate-950 border border-slate-800"
              />
            </div>
            <button type="submit" className="w-full py-1.5 rounded bg-rose-600 hover:bg-rose-500 text-white font-medium">
              Ban IP
            </button>
          </form>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Active CrowdSec Bans ({data?.activeBanCount ?? 0})</h2>
          <span className="text-xs text-slate-400">{data?.status}</span>
        </div>

        {(data?.activeDecisions || []).length === 0 ? (
          <div className="text-xs text-slate-400">{data?.message || 'No active bans'}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-2">IP</th>
                  <th className="py-2">Scenario</th>
                  <th className="py-2">Type</th>
                  <th className="py-2">Duration</th>
                  {user?.role === 'admin' && <th className="py-2 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {data.activeDecisions.map((d) => (
                  <tr key={d.id || d.ip}>
                    <td className="py-2 font-mono text-rose-400">{d.ip}</td>
                    <td className="py-2">{d.scenario}</td>
                    <td className="py-2">{d.type}</td>
                    <td className="py-2 text-slate-400">{d.duration}</td>
                    {user?.role === 'admin' && (
                      <td className="py-2 text-right">
                        <button
                          onClick={() => unbanIp(d.ip)}
                          className="px-2 py-1 rounded border border-rose-500/40 text-rose-400 hover:bg-rose-500/10"
                        >
                          Unban
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <h2 className="text-sm font-semibold">Recent Security Alerts</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2">Time</th>
                <th className="py-2">Source IP</th>
                <th className="py-2">Country / ASN</th>
                <th className="py-2">Scenario</th>
                <th className="py-2">Events</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {(data?.recentAlerts || []).map((a) => (
                <tr key={a.id}>
                  <td className="py-2 text-slate-400">{new Date(a.createdAt).toLocaleString()}</td>
                  <td className="py-2 font-mono">{a.sourceIp}</td>
                  <td className="py-2 text-slate-400">{a.country} {a.asName}</td>
                  <td className="py-2">{a.scenario}</td>
                  <td className="py-2 font-mono">{a.eventsCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
