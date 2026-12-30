import React, { useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import Sparkline from '../components/Sparkline';

export default function OverviewPage() {
  const { range, liveTick } = useOutletContext();
  const [data, setData] = useState(null);

  const load = async () => {
    const res = await fetch(`/api/overview?range=${encodeURIComponent(range)}`);
    if (res.ok) setData(await res.json());
  };

  useEffect(() => {
    load();
    const id = setInterval(load, 15000);
    return () => clearInterval(id);
  }, [range]);

  const sys = liveTick?.system || data?.system || {};
  const host = data?.host || null;
  const avail = data?.availability || {};
  const docker = data?.docker || {};
  const lat = data?.latency || {};
  const sec = data?.security || {};

  const upCount = (avail.monitors || []).filter((m) => m.up).length;
  const totalMon = (avail.monitors || []).length;
  const uptimeHours = host?.uptimeSec != null ? Math.floor(host.uptimeSec / 3600) : null;

  return (
    <div className="space-y-6">
      {/* Top KPI Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-3">
        <KpiCard
          label="Health Score"
          value={data?.healthScore != null ? `${data.healthScore}/100` : '—'}
          sub={uptimeHours != null ? `Up ${uptimeHours}h` : 'Aggregated'}
          accent={data?.healthScore >= 85 ? 'text-emerald-400' : 'text-amber-400'}
        />
        <KpiCard
          label="CPU Usage"
          value={sys.cpuUsedPct != null ? `${sys.cpuUsedPct}%` : 'N/A'}
          sub={host?.load ? `Load ${host.load.load1}/${host.load.load5}/${host.load.load15}` : sys.load1 != null ? `Load ${sys.load1}` : ''}
        />
        <KpiCard
          label="Memory"
          value={sys.ramUsedPct != null ? `${sys.ramUsedPct}%` : 'N/A'}
          sub={host?.mem ? `${host.mem.usedGiB}G (${host.mem.cachedGiB}G cache)` : sys.ramUsedGiB != null ? `${sys.ramUsedGiB} GiB` : ''}
        />
        <KpiCard label="Disk (/)" value={sys.diskUsedPct != null ? `${sys.diskUsedPct}%` : 'N/A'} sub={host?.tempC != null ? `Temp ${host.tempC}°C` : sys.diskUsedGiB != null ? `${sys.diskUsedGiB} GB` : ''} />
        <KpiCard label="Rx / Tx" value={sys.bandwidth?.rxMbps != null ? `${sys.bandwidth.rxMbps} / ${sys.bandwidth.txMbps}` : 'N/A'} sub="Mbps" accent="text-emerald-400" />
        <KpiCard label="Endpoints" value={totalMon ? `${upCount}/${totalMon}` : '—'} sub={avail.source || ''} accent={upCount === totalMon ? 'text-emerald-400' : 'text-amber-400'} />
        <KpiCard label="Containers" value={docker.total ? `${docker.running}/${docker.total}` : 'N/A'} sub="Running" />
        <KpiCard label="CrowdSec Bans" value={sec.activeBanCount ?? 0} sub={`${data?.openIncidents ?? 0} open incidents`} accent={sec.activeBanCount > 0 ? 'text-rose-400' : ''} />
      </div>

      {host?.services?.length > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-slate-400 mr-2">Host Services:</span>
          {host.services.map((s) => (
            <span
              key={s.name}
              className={`px-2 py-0.5 rounded-full border ${
                s.state === 'active'
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                  : 'border-rose-500/30 bg-rose-500/10 text-rose-400'
              }`}
            >
              {s.name}: {s.state}
            </span>
          ))}
        </div>
      )}

      {/* Time-Series Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="text-xs font-semibold">CPU Utilization ({range})</div>
          <Sparkline data={data?.system?.series?.cpu} dataKey="value" color="#6366f1" unit="%" />
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="text-xs font-semibold">Memory Utilization ({range})</div>
          <Sparkline data={data?.system?.series?.ram} dataKey="value" color="#10b981" unit="%" />
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="text-xs font-semibold">Incoming Bandwidth Rx ({range})</div>
          <Sparkline data={data?.system?.series?.net} dataKey="rx" color="#38bdf8" unit=" Mbps" />
        </div>
      </div>

      {/* Bottom Summary Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex justify-between items-center text-xs">
            <span className="font-semibold">API Latency &amp; Errors</span>
            <span className="text-slate-400">{lat.sampleSize ?? 0} reqs sampled</span>
          </div>
          <div className="grid grid-cols-4 gap-2 text-center text-xs">
            <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <div className="text-slate-400">P50</div>
              <div className="text-base font-semibold mt-0.5">{lat.latencyMs?.p50 ?? 0} ms</div>
            </div>
            <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <div className="text-slate-400">P95</div>
              <div className="text-base font-semibold mt-0.5">{lat.latencyMs?.p95 ?? 0} ms</div>
            </div>
            <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <div className="text-slate-400">4xx</div>
              <div className="text-base font-semibold mt-0.5 text-amber-400">{lat.statusCounts?.['4xx'] ?? 0}</div>
            </div>
            <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <div className="text-slate-400">5xx</div>
              <div className="text-base font-semibold mt-0.5 text-rose-400">{lat.statusCounts?.['5xx'] ?? 0}</div>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex justify-between items-center text-xs">
            <span className="font-semibold">Top Endpoints</span>
            <span className="text-slate-400">SSL &amp; Status</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            {(avail.monitors || []).slice(0, 6).map((m) => (
              <div key={m.name} className="flex items-center justify-between px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <span className="truncate pr-2">{m.name}</span>
                <span className={`px-1.5 py-0.5 rounded font-mono ${m.up ? 'bg-emerald-500/15 text-emerald-400' : 'bg-rose-500/15 text-rose-400'}`}>
                  {m.up ? `${m.latencyMs ?? ''}ms` : 'DOWN'}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function KpiCard({ label, value, sub, accent = '' }) {
  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
      <div className="text-[11px] text-slate-400">{label}</div>
      <div className={`text-xl font-semibold mt-1 ${accent}`}>{value}</div>
      {sub && <div className="text-[11px] text-slate-500 mt-0.5">{sub}</div>}
    </div>
  );
}
