const LocationPing = require('../../models/LocationPing');
const GeofenceEvent = require('../../models/GeofenceEvent');
const maps = require('./googleMaps.service');

function currentUserId(req) {
  return String(req.user?._id || req.user?.id || req.user?.userId || '');
}

exports.geocode = async (req, res) => {
  try {
    const { address } = req.body || {};
    if (!address) return res.status(400).json({ success: false, message: 'address is required' });
    const data = await maps.geocodeAddress(address);
    return res.json({ success: true, data });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.reverseGeocode = async (req, res) => {
  try {
    const { lat, lng } = req.body || {};
    if (lat == null || lng == null) {
      return res.status(400).json({ success: false, message: 'lat and lng are required' });
    }
    const data = await maps.reverseGeocode(Number(lat), Number(lng));
    return res.json({ success: true, data });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.autocomplete = async (req, res) => {
  try {
    const input = String(req.query.input || '').trim();
    if (!input) return res.json({ success: true, data: [] });
    const country = req.query.country ? String(req.query.country) : 'in';
    const data = await maps.placesAutocomplete(input, country);
    return res.json({ success: true, data });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.placeDetails = async (req, res) => {
  try {
    const placeId = String(req.query.place_id || '').trim();
    if (!placeId) return res.status(400).json({ success: false, message: 'place_id is required' });
    const data = await maps.placeDetails(placeId);
    return res.json({ success: true, data });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.distance = async (req, res) => {
  try {
    const { origin, destination } = req.body || {};
    if (!origin || !destination) {
      return res.status(400).json({ success: false, message: 'origin and destination are required' });
    }
    const data = await maps.distanceMatrix(origin, destination);
    return res.json({ success: true, data });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.validateGeofence = async (req, res) => {
  try {
    const {
      lat,
      lng,
      target_lat,
      target_lng,
      tolerance_meters = 200,
      target_type = 'visit',
      target_id = '',
      selfie_file_id = null,
      location_source = 'gps',
    } = req.body || {};

    if (lat == null || lng == null || target_lat == null || target_lng == null) {
      return res.status(400).json({
        success: false,
        message: 'lat, lng, target_lat, and target_lng are required',
      });
    }

    const distance_meters = maps.haversineMeters(
      Number(lat),
      Number(lng),
      Number(target_lat),
      Number(target_lng)
    );
    const within_tolerance = distance_meters <= Number(tolerance_meters);

    const uid = currentUserId(req);
    if (uid) {
      await GeofenceEvent.create({
        user_id: uid,
        target_type,
        target_id: String(target_id || ''),
        lat: Number(lat),
        lng: Number(lng),
        target_lat: Number(target_lat),
        target_lng: Number(target_lng),
        distance_meters,
        within_tolerance,
        tolerance_meters: Number(tolerance_meters),
        selfie_file_id,
        location_source,
      });
    }

    return res.json({
      success: true,
      data: { distance_meters, within_tolerance, tolerance_meters: Number(tolerance_meters) },
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.recordPing = async (req, res) => {
  try {
    const uid = currentUserId(req);
    if (!uid) return res.status(401).json({ success: false, message: 'User ID missing in token' });

    const body = req.body || {};
    const items = Array.isArray(body.pings) ? body.pings : [body];
    const docs = items
      .filter((p) => p && p.lat != null && p.lng != null)
      .map((p) => ({
        user_id: uid,
        company_id: req.user?.company_id || null,
        work_plan_id: p.work_plan_id || null,
        lat: Number(p.lat),
        lng: Number(p.lng),
        accuracy: p.accuracy != null ? Number(p.accuracy) : null,
        speed: p.speed != null ? Number(p.speed) : null,
        heading: p.heading != null ? Number(p.heading) : null,
        battery_level: p.battery_level != null ? Number(p.battery_level) : null,
        source: p.source || 'live_tracking',
        address: p.address || '',
        place_id: p.place_id || '',
        recorded_at: p.recorded_at ? new Date(p.recorded_at) : new Date(),
      }));

    if (docs.length === 0) {
      return res.status(400).json({ success: false, message: 'Valid lat/lng ping required' });
    }

    const created = await LocationPing.insertMany(docs);
    return res.status(201).json({ success: true, count: created.length, data: created });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.getLiveLocations = async (req, res) => {
  try {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const latest = await LocationPing.aggregate([
      { $match: { recorded_at: { $gte: since } } },
      { $sort: { recorded_at: -1 } },
      {
        $group: {
          _id: '$user_id',
          user_id: { $first: '$user_id' },
          lat: { $first: '$lat' },
          lng: { $first: '$lng' },
          address: { $first: '$address' },
          source: { $first: '$source' },
          work_plan_id: { $first: '$work_plan_id' },
          recorded_at: { $first: '$recorded_at' },
        },
      },
    ]);
    return res.json({ success: true, data: latest });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};

exports.getUserRoute = async (req, res) => {
  try {
    const { userId } = req.params;
    const dateStr = String(req.query.date || new Date().toISOString().slice(0, 10));
    const start = new Date(`${dateStr}T00:00:00.000Z`);
    const end = new Date(`${dateStr}T23:59:59.999Z`);

    const pings = await LocationPing.find({
      user_id: userId,
      recorded_at: { $gte: start, $lte: end },
    })
      .sort({ recorded_at: 1 })
      .lean();

    let totalMeters = 0;
    for (let i = 1; i < pings.length; i += 1) {
      totalMeters += maps.haversineMeters(
        pings[i - 1].lat,
        pings[i - 1].lng,
        pings[i].lat,
        pings[i].lng
      );
    }

    return res.json({
      success: true,
      data: {
        user_id: userId,
        date: dateStr,
        total_distance_meters: totalMeters,
        total_distance_km: Math.round((totalMeters / 1000) * 100) / 100,
        pings,
      },
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
};
