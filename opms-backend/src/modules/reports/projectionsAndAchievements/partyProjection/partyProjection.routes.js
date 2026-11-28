/**
 * @fileoverview Express routes for Party Projections Planner
 * @module modules/reports/projectionsAndAchievements/partyProjection/partyProjection.routes
 */
const express = require('express');
const router = express.Router();
const controller = require('./partyProjection.controller');

router.get('/', controller.getPartyProjections);
router.put('/cell', controller.updatePartyProjectionCell);

module.exports = router;
