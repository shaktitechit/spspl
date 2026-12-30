import fs from 'node:fs/promises';
import { config } from '../config.js';

export async function collectGeoTraffic() {
  try {
    const raw = await fs.readFile(config.goaccessJsonPath, 'utf8');
    const data = JSON.parse(raw);

    const countries = (data.geolocation?.data || []).slice(0, 15).map((item) => ({
      country: item.data || 'Unknown',
      hits: item.hits?.count ?? 0,
      hitsPct: item.hits?.percent ?? 0,
      visitors: item.visitors?.count ?? 0,
      bytes: item.bytes?.count ?? 0,
    }));

    return {
      status: 'ok',
      totalRequests: data.general?.total_requests ?? 0,
      validRequests: data.general?.valid_requests ?? 0,
      bandwidthBytes: data.general?.bandwidth ?? 0,
      countries,
    };
  } catch (err) {
    return {
      status: 'unavailable',
      error: err.code === 'ENOENT' ? 'GoAccess report.json not generated yet' : err.message,
      countries: [],
    };
  }
}
