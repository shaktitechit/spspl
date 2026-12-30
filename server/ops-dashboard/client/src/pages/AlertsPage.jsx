import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';

export default function AlertsPage() {
  const { user } = useAuth();
  const [data, setData] = useState({ rules: [], incidents: [] });

  const load = async () => {
    const res = await fetch('/api/alerts');
    if (res.ok) setData(await res.json());
  };

  useEffect(() => {
    load();
  }, []);

  const toggleRule = async (rule) => {
    await fetch(`/api/alerts/rules/${rule.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: !rule.enabled }),
    });
    load();
  };

  const actIncident = async (id, action) => {
    await fetch(`/api/alerts/incidents/${id}/${action}`, { method: 'POST' });
    load();
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <h2 className="text-sm font-semibold">Incidents</h2>
        {data.incidents.length === 0 ? (
          <div className="text-xs text-slate-400">No incidents recorded yet.</div>
        ) : (
          <div className="space-y-2 text-xs">
            {data.incidents.map((inc) => (
              <div key={inc.id} className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div>
                  <div className="font-medium">{inc.title}</div>
                  <div className="text-slate-400 text-[11px]">
                    {inc.created_at} · Status: <span className="uppercase font-semibold">{inc.status}</span>
                    {inc.acknowledged_by ? ` (ack by ${inc.acknowledged_by})` : ''}
                  </div>
                </div>
                {user?.role === 'admin' && inc.status !== 'resolved' && (
                  <div className="flex gap-2">
                    {inc.status === 'open' && (
                      <button onClick={() => actIncident(inc.id, 'ack')} className="px-2.5 py-1 rounded border border-amber-500/40 text-amber-400">
                        Acknowledge
                      </button>
                    )}
                    <button onClick={() => actIncident(inc.id, 'resolve')} className="px-2.5 py-1 rounded border border-emerald-500/40 text-emerald-400">
                      Resolve
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <h2 className="text-sm font-semibold">Threshold Alert Rules</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2">Rule</th>
                <th className="py-2">Condition</th>
                <th className="py-2">Cooldown</th>
                <th className="py-2">Status</th>
                {user?.role === 'admin' && <th className="py-2 text-right">Toggle</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {data.rules.map((r) => (
                <tr key={r.id}>
                  <td className="py-2 font-medium">{r.name}</td>
                  <td className="py-2 font-mono">{r.metric} {r.operator} {r.threshold}</td>
                  <td className="py-2 text-slate-400">{r.cooldown_minutes}m</td>
                  <td className="py-2">
                    <span className={`px-2 py-0.5 rounded ${r.enabled ? 'bg-emerald-500/15 text-emerald-400' : 'bg-slate-700/40 text-slate-400'}`}>
                      {r.enabled ? 'Enabled' : 'Paused'}
                    </span>
                  </td>
                  {user?.role === 'admin' && (
                    <td className="py-2 text-right">
                      <button onClick={() => toggleRule(r)} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700">
                        {r.enabled ? 'Pause' : 'Enable'}
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
