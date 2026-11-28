/**
 * @fileoverview Express routes for Sheet 1: Party Performance
 * @module modules/reports/projectionsAndAchievements/partyPerformance/partyPerformance.routes
 */
const express = require('express');
const router = express.Router();
const controller = require('./partyPerformance.controller');

router.get('/', controller.getPartyPerformance);

module.exports = router;
