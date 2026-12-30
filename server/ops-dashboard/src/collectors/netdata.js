import { config } from '../config.js';

const WINDOW_SECONDS = {
  '5m': 300,
  '15m': 900,
  '1h': 3600,
  '6h': 21600,
  '24h': 86400,
  '7d': 604800,
};

async function fetchChart(chart, afterSec = 900, points = 45) {
  const url = `${config.netdataUrl}/api/v1/data?chart=${encodeURIComponent(chart)}&after=-${afterSec}&points=${points}&format=json`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status} (${chart})`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function safeFetchChart(charts, afterSec, points) {
  const list = Array.isArray(charts) ? charts : [charts];
  for (const chart of list) {
    try {
      return await fetchChart(chart, afterSec, points);
    } catch {
      // Try next candidate
    }
  }
  return null;
}

function latestPoint(chartData) {
  if (!chartData || !Array.isArray(chartData.data) || chartData.data.length === 0) return null;
  const row = chartData.data[0];
  const out = {};
  chartData.labels.forEach((label, idx) => {
    out[label] = row[idx];
  });
  return out;
}

function calcCpuUsed(rowObj) {
  if (!rowObj) return null;
  if (rowObj.idle != null) return Number((100 - rowObj.idle).toFixed(1));
  const total = Object.entries(rowObj)
    .filter(([k]) => k !== 'time')
    .reduce((sum, [, val]) => sum + (Number(val) || 0), 0);
  return Number(Math.min(100, total).toFixed(1));
}

export async function collectSystemAndBandwidth(range = '15m') {
  const afterSec = WINDOW_SECONDS[range] || 900;
  const points = 45;

  const [cpu, ram, disk, net, load] = await Promise.all([
    safeFetchChart('system.cpu', afterSec, points),
    safeFetchChart('system.ram', afterSec, points),
    safeFetchChart(['disk_space._', 'disk_space./', 'disk_space.root'], afterSec, points),
    safeFetchChart(`net.${config.netdataIface}`, afterSec, points),
    safeFetchChart('system.load', afterSec, points),
  ]);

  if (!cpu && !ram && !disk && !net) {
    return {
      status: 'unavailable',
      error: 'Netdata unreachable',
      cpuUsedPct: null,
      ramUsedPct: null,
      diskUsedPct: null,
      bandwidth: { iface: config.netdataIface, rxMbps: null, txMbps: null },
      series: { cpu: [], ram: [], net: [] },
    };
  }

  const cpuLatest = latestPoint(cpu);
  const ramLatest = latestPoint(ram);
  const diskLatest = latestPoint(disk);
  const netLatest = latestPoint(net);
  const loadLatest = latestPoint(load);

  const cpuUsedPct = calcCpuUsed(cpuLatest);

  const ramTotal = ramLatest
    ? (ramLatest.used || 0) + (ramLatest.free || 0) + (ramLatest.cached || 0) + (ramLatest.buffers || 0)
    : 0;
  const ramUsedPct = ramTotal > 0 ? Number((((ramLatest.used || 0) / ramTotal) * 100).toFixed(1)) : null;

  const diskTotal = diskLatest ? (diskLatest.used || 0) + (diskLatest.avail || 0) : 0;
  const diskUsedPct = diskTotal > 0 ? Number((((diskLatest.used || 0) / diskTotal) * 100).toFixed(1)) : null;

  const rxMbps = netLatest ? Number((Math.abs(netLatest.received || 0) / 1000).toFixed(2)) : null;
  const txMbps = netLatest ? Number((Math.abs(netLatest.sent || 0) / 1000).toFixed(2)) : null;

  const toSeries = (chartData, mapper) =>
    (chartData?.data || [])
      .slice()
      .reverse()
      .map((row) => {
        const obj = {};
        chartData.labels.forEach((l, i) => {
          obj[l] = row[i];
        });
        return mapper(obj);
      });

  return {
    status: 'ok',
    range,
    cpuUsedPct,
    load1: loadLatest?.load1 != null ? Number(loadLatest.load1.toFixed(2)) : null,
    ramUsedPct,
    ramUsedGiB: ramLatest ? Number(((ramLatest.used || 0) / 1024).toFixed(2)) : null,
    ramTotalGiB: ramTotal > 0 ? Number((ramTotal / 1024).toFixed(2)) : null,
    diskUsedPct,
    diskUsedGiB: diskLatest?.used != null ? Number(diskLatest.used.toFixed(1)) : null,
    diskTotalGiB: diskTotal > 0 ? Number(diskTotal.toFixed(1)) : null,
    bandwidth: { iface: config.netdataIface, rxMbps, txMbps },
    series: {
      cpu: toSeries(cpu, (r) => ({ ts: r.time, value: calcCpuUsed(r) })),
      ram: toSeries(ram, (r) => {
        const t = (r.used || 0) + (r.free || 0) + (r.cached || 0) + (r.buffers || 0);
        return { ts: r.time, value: t > 0 ? Number((((r.used || 0) / t) * 100).toFixed(1)) : 0 };
      }),
      net: toSeries(net, (r) => ({
        ts: r.time,
        rx: Number((Math.abs(r.received || 0) / 1000).toFixed(2)),
        tx: Number((Math.abs(r.sent || 0) / 1000).toFixed(2)),
      })),
    },
  };
}
