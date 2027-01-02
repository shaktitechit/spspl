const axios = require('axios');
const { GEOLOCATION_SERVICE_URL } = require('../config/env');
const { getServiceClients } = require('../grpc/serviceClients');

async function reverseGeocodeQuiet(lat, lon, authHeader) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return '';

  // 1. Try internal geolocation-service over gRPC first
  const { geolocation } = getServiceClients();
  if (geolocation) {
    try {
      const res = await geolocation.reverseGeocode(lat, lon);
      if (res?.ok && res.formatted_address) return res.formatted_address;
    } catch {
      // fall through to HTTP geolocation-service
    }
  }

  // 2. Fallback to internal geolocation-service HTTP
  try {
    const base = (GEOLOCATION_SERVICE_URL || 'http://geolocation-service:7024').replace(/\/$/, '');
    const headers = authHeader ? { Authorization: authHeader } : {};
    const resp = await axios.post(
      `${base}/api/geolocation/reverse-geocode`,
      { latitude: lat, longitude: lon },
      { headers, timeout: 2500 }
    );
    const addr = resp?.data?.data?.formattedAddress;
    if (addr) return addr;
  } catch {
    // fallback to Nominatim below
  }

  // 2. Fallback to OpenStreetMap Nominatim
  try {
    const resp = await axios.get('https://nominatim.openstreetmap.org/reverse', {
      params: { format: 'jsonv2', lat, lon, zoom: 18, addressdetails: 1 },
      headers: { 'User-Agent': 'OPMS-HRMS/1.0' },
      timeout: 3500,
    });
    const d = resp?.data;
    if (!d) return '';
    const a = d.address || {};
    const parts = [
      a.road || a.neighbourhood || a.suburb || a.village || a.town,
      a.city || a.state_district || a.county,
      a.state,
    ].filter(Boolean);
    return parts.length > 0 ? parts.join(', ') : d.display_name || '';
  } catch {
    return '';
  }
}

module.exports = { reverseGeocodeQuiet };
