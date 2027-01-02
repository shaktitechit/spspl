const fs = require('fs');
const path = require('path');
const maps = require('../modules/geolocation/googleMaps.service');

const GRPC_PORT = Number(process.env.GRPC_PORT) || 50057;

function resolveProtoContracts() {
  const dockerPath = '/proto-contracts';
  return require(
    fs.existsSync(dockerPath) ? dockerPath : path.resolve(__dirname, '../../../proto-contracts')
  );
}

async function geocodeHandler({ address }) {
  if (!address) return { ok: false, error: 'address is required' };
  try {
    const res = await maps.geocodeAddress(address);
    if (!res) return { ok: false, error: 'not_found' };
    return {
      ok: true,
      lat: Number(res.lat || 0),
      lng: Number(res.lng || 0),
      formatted_address: String(res.formatted_address || ''),
      json_payload: JSON.stringify(res),
      error: '',
    };
  } catch (err) {
    return { ok: false, error: err?.message || 'geocode_failed' };
  }
}

async function reverseGeocodeHandler({ lat, lng }) {
  try {
    const res = await maps.reverseGeocode(lat, lng);
    if (!res) return { ok: false, error: 'not_found' };
    return {
      ok: true,
      lat: Number(lat || 0),
      lng: Number(lng || 0),
      formatted_address: String(res.formatted_address || ''),
      json_payload: JSON.stringify(res),
      error: '',
    };
  } catch (err) {
    return { ok: false, error: err?.message || 'reverse_geocode_failed' };
  }
}

async function distanceMatrixHandler({ origin_lat, origin_lng, dest_lat, dest_lng }) {
  try {
    const res = await maps.distanceMatrix(
      { lat: origin_lat, lng: origin_lng },
      { lat: dest_lat, lng: dest_lng }
    );
    if (!res) return { ok: false, error: 'not_found' };
    return {
      ok: true,
      distance_meters: Number(res.distance_meters || 0),
      distance_text: String(res.distance_text || ''),
      duration_seconds: Number(res.duration_seconds || 0),
      duration_text: String(res.duration_text || ''),
      fallback: Boolean(res.fallback),
      error: '',
    };
  } catch (err) {
    return { ok: false, error: err?.message || 'distance_failed' };
  }
}

async function validateGeofenceHandler({ user_lat, user_lng, target_lat, target_lng, radius_meters }) {
  const distance_meters = maps.haversineMeters(user_lat, user_lng, target_lat, target_lng);
  return {
    inside: distance_meters <= Number(radius_meters || 0),
    distance_meters,
  };
}

async function startGeolocationGrpc() {
  const { startGeolocationGrpcServer } = resolveProtoContracts();
  const { server, port } = await startGeolocationGrpcServer({
    port: GRPC_PORT,
    handlers: {
      geocode: geocodeHandler,
      reverseGeocode: reverseGeocodeHandler,
      distanceMatrix: distanceMatrixHandler,
      validateGeofence: validateGeofenceHandler,
    },
  });
  console.log(`[geolocation-service] gRPC server running on port ${port}`);
  return server;
}

module.exports = { startGeolocationGrpc };
