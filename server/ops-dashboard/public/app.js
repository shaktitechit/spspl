const $ = (id) => document.getElementById(id);

function fmtBytes(bytes) {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${units[i]}`;
}

async function loadOverview() {
  try {
    const res = await fetch('/api/overview');
    const data = await res.json();

    $('last-updated').textContent = `Updated ${new Date(data.ts).toLocaleTimeString()}`;

    // System & Bandwidth
    const sys = data.system || {};
    $('stat-cpu').textContent = sys.cpuUsedPct != null ? `${sys.cpuUsedPct}%` : 'N/A';
    $('stat-ram').textContent = sys.ramUsedPct != null ? `${sys.ramUsedPct}%` : 'N/A';
    $('stat-disk').textContent = sys.diskUsedPct != null ? `${sys.diskUsedPct}%` : 'N/A';
    $('stat-rx').textContent = sys.bandwidth?.rxMbps != null ? `${sys.bandwidth.rxMbps} Mbps` : 'N/A';
    $('stat-tx').textContent = sys.bandwidth?.txMbps != null ? `${sys.bandwidth.txMbps} Mbps` : 'N/A';

    // Availability
    const avail = data.availability || {};
    $('avail-source').textContent = avail.source || '';
    $('avail-list').innerHTML = (avail.monitors || []).map((m) => `
      <div class="flex items-center justify-between bg-slate-950 border border-slate-800 rounded px-3 py-2">
        <span class="truncate pr-2">${m.name}</span>
        <span class="px-2 py-0.5 rounded font-medium ${m.up ? 'bg-emerald-950 text-emerald-300' : 'bg-rose-950 text-rose-300'}">
          ${m.up ? (m.latencyMs ? `${m.latencyMs}ms` : 'UP') : 'DOWN'}
        </span>
      </div>
    `).join('') || '<div class="text-slate-400">No monitors configured</div>';

    // Latency & Errors
    const lat = data.latency || {};
    $('latency-sample').textContent = lat.status === 'ok' ? `${lat.sampleSize} reqs sampled` : (lat.error || 'Unavailable');
    $('lat-p50').textContent = lat.status === 'ok' ? `${lat.latencyMs.p50} ms` : '—';
    $('lat-p95').textContent = lat.status === 'ok' ? `${lat.latencyMs.p95} ms` : '—';
    $('err-4xx').textContent = lat.status === 'ok' ? lat.statusCounts['4xx'] : '—';
    $('err-5xx').textContent = lat.status === 'ok' ? lat.statusCounts['5xx'] : '—';
    $('recent-errors').innerHTML = (lat.recentErrors || []).map((e) => `
      <div class="flex items-center justify-between bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5">
        <span class="truncate pr-2 font-mono">${e.status} ${e.method} ${e.host}${e.uri}</span>
        <span class="text-slate-400 shrink-0">${e.ms}ms</span>
      </div>
    `).join('') || '<div class="text-slate-500">No recent 429/5xx errors</div>';

    // Geo Traffic
    const geo = data.traffic || {};
    $('geo-status').textContent = geo.status === 'ok' ? `${geo.totalRequests} total reqs` : (geo.error || 'Unavailable');
    $('geo-table').innerHTML = (geo.countries || []).length
      ? `<table class="w-full text-left">
          <thead class="text-slate-400 border-b border-slate-800">
            <tr><th class="py-1.5">Country</th><th class="py-1.5">Requests</th><th class="py-1.5">Bandwidth</th></tr>
          </thead>
          <tbody class="divide-y divide-slate-800">
            ${geo.countries.map((c) => `
              <tr>
                <td class="py-1.5">${c.country}</td>
                <td class="py-1.5 font-mono">${c.hits} (${c.hitsPct}%)</td>
                <td class="py-1.5 font-mono text-slate-400">${fmtBytes(c.bytes)}</td>
              </tr>`).join('')}
          </tbody>
        </table>`
      : `<div class="text-slate-500">${geo.error || 'No geo data yet'}</div>`;

    // CrowdSec Security
    const sec = data.security || {};
    $('sec-status').textContent = sec.status === 'ok' ? `${sec.activeBanCount} active bans` : (sec.message || sec.error || sec.status);
    $('sec-list').innerHTML = (sec.activeDecisions || []).map((d) => `
      <div class="flex items-center justify-between bg-slate-950 border border-slate-800 rounded px-2.5 py-1.5">
        <span class="font-mono text-rose-300">${d.ip}</span>
        <span class="text-slate-400 truncate px-2">${d.scenario}</span>
        <span class="text-slate-500 shrink-0">${d.duration}</span>
      </div>
    `).join('') || `<div class="text-slate-500">${sec.message || 'No active bans'}</div>`;
  } catch (err) {
    $('last-updated').textContent = `Error: ${err.message}`;
  }
}

$('refresh-btn').addEventListener('click', loadOverview);
loadOverview();
setInterval(loadOverview, 15000);
