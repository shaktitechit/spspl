import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';

export default function SecurityPage() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [msg, setMsg] = useState('');

  const load = async () => {
    const res = await fetch('/api/security');
    if (res.ok) setData(await res.json());
  };

  useEffect(() => {
    load();
  }, []);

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
