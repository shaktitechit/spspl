import React, { useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import AreaLineChart from '../components/charts/AreaLineChart';
import DonutChart from '../components/charts/DonutChart';
import HorizontalBarChart from '../components/charts/HorizontalBarChart';
import RadialGauge from '../components/charts/RadialGauge';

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
  const traffic = data?.traffic || {};
  const rollups = data?.rollups || [];

  const upCount = (avail.monitors || []).filter((m) => m.up).length;
  const totalMon = (avail.monitors || []).length;
  const uptimeHours = host?.uptimeSec != null ? Math.floor(host.uptimeSec / 3600) : null;

  const statusSegments = [
    { label: '2xx OK', value: lat.statusCounts?.['2xx'] ?? 0, color: '#10b981' },
    { label: '3xx Redirect', value: lat.statusCounts?.['3xx'] ?? 0, color: '#38bdf8' },
    { label: '4xx Client', value: lat.statusCounts?.['4xx'] ?? 0, color: '#f59e0b' },
    { label: '429 Limited', value: lat.statusCounts?.['429'] ?? 0, color: '#a855f7' },
    { label: '5xx Server', value: lat.statusCounts?.['5xx'] ?? 0, color: '#f43f5e' },
  ];

  const topHostBars = (lat.topHosts || []).slice(0, 6).map((h) => ({
    label: h.host,
    value: h.requests,
    displayValue: `${h.requests.toLocaleString()} reqs · ${h.p95Ms}ms`,
  }));

  const topCountryBars = (traffic.countries || []).slice(0, 6).map((c) => ({
    label: c.country,
    value: c.hits,
    displayValue: `${c.hits.toLocaleString()} (${c.hitsPct}%)`,
    color: '#38bdf8',
  }));

  const netSeriesRx = (data?.system?.series?.net || []).map((p) => ({ ts: p.ts, value: p.rx }));
  const netSeriesTx = (data?.system?.series?.net || []).map((p) => ({ ts: p.ts, value: p.tx }));

  const rollupP95 = rollups.map((r) => ({ ts: r.ts, value: r.p95_ms ?? 0 }));
  const rollupBans = rollups.map((r) => ({ ts: r.ts, value: r.active_bans ?? 0 }));

  return (
    <div className="space-y-6">
      {/* Row 1: Executive Gauge + KPI Strip */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
        <div className="xl:col-span-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 flex items-center justify-between">
          <RadialGauge
            value={data?.healthScore ?? 100}
            label="Score"
            sub={
              <div>
                <div className="font-semibold text-slate-900 dark:text-slate-100">spit NOC</div>
                <div>{uptimeHours != null ? `Uptime: ${uptimeHours}h` : 'Live telemetry'}</div>
                {host?.tempC != null && <div>CPU Temp: {host.tempC}°C</div>}
              </div>
            }
          />
        </div>

        <div className="xl:col-span-9 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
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
          <KpiCard
            label="Disk (/)"
            value={sys.diskUsedPct != null ? `${sys.diskUsedPct}%` : 'N/A'}
            sub={sys.diskUsedGiB != null ? `${sys.diskUsedGiB} GB` : ''}
          />
          <KpiCard
            label="Rx / Tx"
            value={sys.bandwidth?.rxMbps != null ? `${sys.bandwidth.rxMbps}/${sys.bandwidth.txMbps}` : 'N/A'}
            sub="Mbps"
            accent="text-emerald-400"
          />
          <KpiCard
            label="Endpoints"
            value={totalMon ? `${upCount}/${totalMon}` : '—'}
            sub={avail.source || ''}
            accent={upCount === totalMon ? 'text-emerald-400' : 'text-amber-400'}
          />
          <KpiCard
            label="Containers"
            value={docker.total ? `${docker.running}/${docker.total}` : 'N/A'}
            sub="Running"
          />
          <KpiCard
            label="CrowdSec Bans"
            value={sec.activeBanCount ?? 0}
            sub={`${data?.openIncidents ?? 0} open incidents`}
            accent={sec.activeBanCount > 0 ? 'text-rose-400' : ''}
          />
        </div>
      </div>

      {/* Host Service Status Strip */}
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

      {/* Row 2: Interactive Multi-Series Time-Series Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="text-xs font-semibold">CPU &amp; Memory Utilization ({range})</div>
          <AreaLineChart
            yMax={100}
            series={[
              { label: 'CPU', data: data?.system?.series?.cpu || [], color: '#6366f1', unit: '%' },
              { label: 'RAM', data: data?.system?.series?.ram || [], color: '#10b981', unit: '%' },
            ]}
          />
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="text-xs font-semibold">Network Bandwidth Rx / Tx ({range})</div>
          <AreaLineChart
            series={[
              { label: 'Rx', data: netSeriesRx, color: '#38bdf8', unit: ' Mbps' },
              { label: 'Tx', data: netSeriesTx, color: '#f59e0b', unit: ' Mbps' },
            ]}
          />
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
          <div className="text-xs font-semibold">24h Historical P95 Latency &amp; Bans</div>
          <AreaLineChart
            emptyText="Waiting for 1m SQLite rollups..."
            series={[
              { label: 'P95 ms', data: rollupP95, color: '#a855f7', unit: ' ms' },
              { label: 'Bans', data: rollupBans, color: '#f43f5e', unit: '' },
            ]}
          />
        </div>
      </div>

      {/* Row 3: Donut & Horizontal Bar Graphs */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex justify-between items-center text-xs">
            <span className="font-semibold">HTTP Response Distribution</span>
            <span className="text-slate-400">P50 {lat.latencyMs?.p50 ?? 0}ms · P95 {lat.latencyMs?.p95 ?? 0}ms</span>
          </div>
          <DonutChart
            segments={statusSegments}
            centerLabel={(lat.sampleSize ?? 0).toLocaleString()}
            centerSub="sampled"
          />
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex justify-between items-center text-xs">
            <span className="font-semibold">Top Services by Traffic</span>
            <span className="text-slate-400">NGINX JSON log</span>
          </div>
          <HorizontalBarChart items={topHostBars} color="#6366f1" />
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex justify-between items-center text-xs">
            <span className="font-semibold">Top Traffic Countries</span>
            <span className="text-slate-400">GoAccess GeoIP</span>
          </div>
          <HorizontalBarChart items={topCountryBars} color="#38bdf8" emptyText="GoAccess report not generated yet" />
        </div>
      </div>

      {/* Row 4: Operational Summary Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex justify-between items-center text-xs">
            <span className="font-semibold">Service Latency &amp; Error Matrix</span>
            <span className="text-slate-400">{(lat.topHosts || []).length} hosts</span>
          </div>
          <div className="overflow-x-auto max-h-64">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-1.5">Host</th>
                  <th className="py-1.5">Reqs</th>
                  <th className="py-1.5">Errors</th>
                  <th className="py-1.5">P50</th>
                  <th className="py-1.5">P95</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {(lat.topHosts || []).slice(0, 8).map((h) => (
                  <tr key={h.host}>
                    <td className="py-1.5 font-medium truncate max-w-[180px]">{h.host}</td>
                    <td className="py-1.5 font-mono">{h.requests.toLocaleString()}</td>
                    <td className={`py-1.5 font-mono ${h.errors > 0 ? 'text-amber-400' : 'text-slate-400'}`}>{h.errors}</td>
                    <td className="py-1.5 font-mono">{h.p50Ms} ms</td>
                    <td className="py-1.5 font-mono">{h.p95Ms} ms</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex justify-between items-center text-xs">
            <span className="font-semibold">Endpoint &amp; SSL Health</span>
            <span className="text-slate-400">{upCount}/{totalMon} Up</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs max-h-64 overflow-y-auto">
            {(avail.monitors || []).slice(0, 12).map((m) => (
              <div
                key={m.name}
                className="flex items-center justify-between px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
              >
                <span className="truncate pr-2">{m.name}</span>
                <span className={`px-1.5 py-0.5 rounded font-mono shrink-0 ${m.up ? 'bg-emerald-500/15 text-emerald-400' : 'bg-rose-500/15 text-rose-400'}`}>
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
      {sub && <div className="text-[11px] text-slate-500 mt-0.5 truncate">{sub}</div>}
    </div>
  );
}
