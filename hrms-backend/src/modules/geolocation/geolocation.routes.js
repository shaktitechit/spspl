const express = require('express');
const axios = require('axios');
const { GEOLOCATION_SERVICE_URL } = require('../../config/env');
const { reverseGeocodeQuiet } = require('../../utils/reverseGeocode');
const asyncHandler = require('../../utils/asyncHandler');

const router = express.Router();

function geoBaseUrl() {
  return (GEOLOCATION_SERVICE_URL || 'http://geolocation-service:7024').replace(/\/$/, '');
}

function forwardHeaders(req) {
  const headers = {};
  if (req.headers.authorization) headers.Authorization = req.headers.authorization;
  if (req.headers.cookie) headers.Cookie = req.headers.cookie;
  return headers;
}

router.get(
  '/places/autocomplete',
  asyncHandler(async (req, res) => {
    try {
      const resp = await axios.get(`${geoBaseUrl()}/api/geolocation/places/autocomplete`, {
        params: req.query,
        headers: forwardHeaders(req),
        timeout: 5000,
      });
      return res.status(resp.status).json(resp.data);
    } catch {
      return res.json({ success: true, data: [] });
    }
  })
);

router.get(
  '/places/details',
  asyncHandler(async (req, res) => {
    const resp = await axios.get(`${geoBaseUrl()}/api/geolocation/places/details`, {
      params: req.query,
      headers: forwardHeaders(req),
      timeout: 5000,
    });
    return res.status(resp.status).json(resp.data);
  })
);

router.post(
  '/reverse-geocode',
  asyncHandler(async (req, res) => {
    const lat = Number(req.body?.latitude);
    const lon = Number(req.body?.longitude);
    const formattedAddress = await reverseGeocodeQuiet(lat, lon, req.headers.authorization);
    return res.json({ success: true, data: { formattedAddress } });
  })
);

module.exports = router;
