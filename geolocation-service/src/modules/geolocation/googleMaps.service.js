const axios = require('axios');
const Redis = require('ioredis');

let redisClient = null;
if (process.env.REDIS_URL) {
  try {
    redisClient = new Redis(process.env.REDIS_URL, { lazyConnect: true, maxRetriesPerRequest: 1 });
    redisClient.on('error', () => {});
  } catch {
    redisClient = null;
  }
}

const GOOGLE_BASE = 'https://maps.googleapis.com/maps/api';

function getApiKey() {
  return process.env.GOOGLE_MAPS_API_KEY || '';
}

function haversineMeters(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function extractAddressComponents(components = []) {
  const pick = (type) => {
    const found = components.find((c) => Array.isArray(c.types) && c.types.includes(type));
    return found ? found.long_name : '';
  };
  return {
    city: pick('locality') || pick('administrative_area_level_3'),
    district: pick('administrative_area_level_2'),
    state: pick('administrative_area_level_1'),
    country: pick('country'),
    pincode: pick('postal_code'),
  };
}

async function geocodeAddress(address) {
  const key = getApiKey();
  if (!key) throw new Error('GOOGLE_MAPS_API_KEY is not configured');
  const cacheKey = `geo:fwd:${String(address).trim().toLowerCase()}`;
  if (redisClient) {
    try {
      const cached = await redisClient.get(cacheKey);
      if (cached) return JSON.parse(cached);
    } catch {}
  }

  const { data } = await axios.get(`${GOOGLE_BASE}/geocode/json`, {
    params: { address, key },
    timeout: 8000,
  });
  const first = data?.results?.[0];
  if (!first) return null;

  const result = {
    lat: first.geometry?.location?.lat,
    lng: first.geometry?.location?.lng,
    formatted_address: first.formatted_address,
    place_id: first.place_id,
    ...extractAddressComponents(first.address_components),
  };
  if (redisClient) {
    try {
      await redisClient.setex(cacheKey, 86400, JSON.stringify(result));
    } catch {}
  }
  return result;
}

async function reverseGeocode(lat, lng) {
  const key = getApiKey();
  const rLat = Number(lat).toFixed(4);
  const rLng = Number(lng).toFixed(4);
  const cacheKey = `geo:rev:${rLat},${rLng}`;
  if (redisClient) {
    try {
      const cached = await redisClient.get(cacheKey);
      if (cached) return JSON.parse(cached);
    } catch {}
  }

  if (!key) {
    return {
      lat: Number(lat),
      lng: Number(lng),
      formatted_address: `${Number(lat).toFixed(5)}, ${Number(lng).toFixed(5)}`,
      place_id: '',
      city: '',
      district: '',
      state: '',
      country: '',
      pincode: '',
    };
  }

  const { data } = await axios.get(`${GOOGLE_BASE}/geocode/json`, {
    params: { latlng: `${lat},${lng}`, key },
    timeout: 8000,
  });
  const first = data?.results?.[0];
  if (!first) {
    return {
      lat: Number(lat),
      lng: Number(lng),
      formatted_address: `${Number(lat).toFixed(5)}, ${Number(lng).toFixed(5)}`,
      place_id: '',
    };
  }

  const result = {
    lat: Number(lat),
    lng: Number(lng),
    formatted_address: first.formatted_address,
    place_id: first.place_id,
    ...extractAddressComponents(first.address_components),
  };
  if (redisClient) {
    try {
      await redisClient.setex(cacheKey, 86400, JSON.stringify(result));
    } catch {}
  }
  return result;
}

async function placesAutocomplete(input, country = 'in') {
  const key = getApiKey();
  if (!key) return [];
  const { data } = await axios.get(`${GOOGLE_BASE}/place/autocomplete/json`, {
    params: {
      input,
      ...(country ? { components: `country:${country}` } : {}),
      key,
    },
    timeout: 8000,
  });
  return Array.isArray(data?.predictions)
    ? data.predictions.map((p) => ({
        place_id: p.place_id,
        description: p.description,
        main_text: p.structured_formatting?.main_text || p.description,
        secondary_text: p.structured_formatting?.secondary_text || '',
      }))
    : [];
}

async function placeDetails(placeId) {
  const key = getApiKey();
  if (!key) throw new Error('GOOGLE_MAPS_API_KEY is not configured');
  const { data } = await axios.get(`${GOOGLE_BASE}/place/details/json`, {
    params: {
      place_id: placeId,
      fields: 'place_id,formatted_address,geometry,name,address_components',
      key,
    },
    timeout: 8000,
  });
  const r = data?.result;
  if (!r) return null;
  return {
    place_id: r.place_id,
    name: r.name,
    formatted_address: r.formatted_address,
    lat: r.geometry?.location?.lat,
    lng: r.geometry?.location?.lng,
    ...extractAddressComponents(r.address_components),
  };
}

async function distanceMatrix(origin, destination) {
  const key = getApiKey();
  if (!key) {
    if (origin?.lat != null && destination?.lat != null) {
      const meters = haversineMeters(origin.lat, origin.lng, destination.lat, destination.lng);
      return { distance_meters: meters, distance_text: `${(meters / 1000).toFixed(2)} km`, duration_seconds: null, fallback: true };
    }
    throw new Error('GOOGLE_MAPS_API_KEY is not configured');
  }
  const origStr = typeof origin === 'string' ? origin : `${origin.lat},${origin.lng}`;
  const destStr = typeof destination === 'string' ? destination : `${destination.lat},${destination.lng}`;
  const { data } = await axios.get(`${GOOGLE_BASE}/distancematrix/json`, {
    params: { origins: origStr, destinations: destStr, mode: 'driving', key },
    timeout: 8000,
  });
  const el = data?.rows?.[0]?.elements?.[0];
  if (!el || el.status !== 'OK') return null;
  return {
    distance_meters: el.distance?.value ?? null,
    distance_text: el.distance?.text ?? '',
    duration_seconds: el.duration?.value ?? null,
    duration_text: el.duration?.text ?? '',
    fallback: false,
  };
}

module.exports = {
  haversineMeters,
  geocodeAddress,
  reverseGeocode,
  placesAutocomplete,
  placeDetails,
  distanceMatrix,
};
