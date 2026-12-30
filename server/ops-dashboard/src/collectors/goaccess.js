import fs from 'node:fs/promises';
import { config } from '../config.js';

export async function collectGeoTraffic() {
  try {
    const raw = await fs.readFile(config.goaccessJsonPath, 'utf8');
    const data = JSON.parse(raw);

    const continents = (data.geolocation?.data || []).map((item) => ({
      continent: item.data || 'Unknown',
      hits: item.hits?.count ?? 0,
      hitsPct: item.hits?.percent ?? 0,
      visitors: item.visitors?.count ?? 0,
      bytes: item.bytes?.count ?? 0,
    }));

    // Flatten country-level items from each continent
    const countries = [];
    for (const cont of data.geolocation?.data || []) {
      for (const c of cont.items || []) {
        countries.push({
          country: c.data || 'Unknown',
          continent: cont.data || '',
          hits: c.hits?.count ?? 0,
          hitsPct: c.hits?.percent ?? 0,
          visitors: c.visitors?.count ?? 0,
          bytes: c.bytes?.count ?? 0,
        });
      }
    }
    countries.sort((a, b) => b.hits - a.hits);

    const topHosts = (data.hosts?.data || []).slice(0, 12).map((h) => ({
      host: h.data,
      hits: h.hits?.count ?? 0,
      bytes: h.bytes?.count ?? 0,
    }));

    const topRequests = (data.requests?.data || []).slice(0, 15).map((r) => ({
      uri: r.data,
      hits: r.hits?.count ?? 0,
      bytes: r.bytes?.count ?? 0,
      avgTsMs: r.avgts?.count ? Number((r.avgts.count / 1000).toFixed(1)) : null,
    }));

    return {
      status: 'ok',
      totalRequests: data.general?.total_requests ?? 0,
      validRequests: data.general?.valid_requests ?? 0,
      uniqueVisitors: data.general?.unique_visitors ?? 0,
      bandwidthBytes: data.general?.bandwidth ?? 0,
      continents,
      countries: countries.slice(0, 25),
      topHosts,
      topRequests,
    };
  } catch (err) {
    return {
      status: 'unavailable',
      error: err.code === 'ENOENT' ? 'GoAccess report.json not generated yet' : err.message,
      continents: [],
      countries: [],
      topHosts: [],
      topRequests: [],
    };
  }
}
