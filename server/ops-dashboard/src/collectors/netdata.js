import { config } from '../config.js';

async function fetchChart(chart, points = 30) {
  const url = `${config.netdataUrl}/api/v1/data?chart=${encodeURIComponent(chart)}&after=-${points * 2}&points=${points}&format=json`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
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

export async function collectSystemAndBandwidth() {
  try {
    const [cpu, ram, disk, net] = await Promise.all([
      fetchChart('system.cpu'),
      fetchChart('system.ram'),
      fetchChart('disk_space._'),
      fetchChart(`net.${config.netdataIface}`),
    ]);

    const cpuLatest = latestPoint(cpu);
    const ramLatest = latestPoint(ram);
    const diskLatest = latestPoint(disk);
    const netLatest = latestPoint(net);

    const cpuUsedPct = cpuLatest
      ? Number((100 - (cpuLatest.idle ?? 100)).toFixed(1))
      : null;

    const ramTotal = ramLatest
      ? (ramLatest.used || 0) + (ramLatest.free || 0) + (ramLatest.cached || 0) + (ramLatest.buffers || 0)
      : 0;
    const ramUsedPct = ramTotal > 0 ? Number((((ramLatest.used || 0) / ramTotal) * 100).toFixed(1)) : null;

    const diskTotal = diskLatest ? (diskLatest.used || 0) + (diskLatest.avail || 0) : 0;
    const diskUsedPct = diskTotal > 0 ? Number((((diskLatest.used || 0) / diskTotal) * 100).toFixed(1)) : null;

    // Netdata net.* reports kilobits/sec (received positive, sent negative)
    const rxMbps = netLatest ? Number((Math.abs(netLatest.received || 0) / 1000).toFixed(2)) : null;
    const txMbps = netLatest ? Number((Math.abs(netLatest.sent || 0) / 1000).toFixed(2)) : null;

    return {
      status: 'ok',
      cpuUsedPct,
      ramUsedPct,
      ramUsedGiB: ramLatest ? Number(((ramLatest.used || 0) / 1024).toFixed(2)) : null,
      diskUsedPct,
      bandwidth: { iface: config.netdataIface, rxMbps, txMbps },
      series: {
        cpu: (cpu?.data || []).slice(0, 20).reverse().map((r) => ({
          ts: r[0],
          used: Number((100 - (r[cpu.labels.indexOf('idle')] ?? 100)).toFixed(1)),
        })),
      },
    };
  } catch (err) {
    return {
      status: 'unavailable',
      error: err.message,
      cpuUsedPct: null,
      ramUsedPct: null,
      diskUsedPct: null,
      bandwidth: { iface: config.netdataIface, rxMbps: null, txMbps: null },
    };
  }
}
