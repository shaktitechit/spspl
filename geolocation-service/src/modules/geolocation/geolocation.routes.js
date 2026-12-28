const express = require('express');
const { requireAuth } = require('../../middlewares/auth');
const controller = require('./geolocation.controller');

const router = express.Router();

router.get('/health', (_req, res) => {
  res.json({ success: true, service: 'geolocation-service', status: 'ok' });
});

router.post('/geocode', requireAuth, controller.geocode);
router.post('/reverse-geocode', requireAuth, controller.reverseGeocode);
router.get('/places/autocomplete', requireAuth, controller.autocomplete);
router.get('/places/details', requireAuth, controller.placeDetails);
router.post('/distance', requireAuth, controller.distance);
router.post('/validate-geofence', requireAuth, controller.validateGeofence);
router.post('/ping', requireAuth, controller.recordPing);
router.get('/live', requireAuth, controller.getLiveLocations);
router.get('/route/:userId', requireAuth, controller.getUserRoute);

module.exports = router;
