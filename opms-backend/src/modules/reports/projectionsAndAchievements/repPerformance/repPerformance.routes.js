/**
 * @fileoverview Express routes for Sheet 3: Sales Rep Performance
 * @module modules/reports/projectionsAndAchievements/repPerformance/repPerformance.routes
 */
const express = require('express');
const router = express.Router();
const controller = require('./repPerformance.controller');

router.get('/', controller.getRepPerformance);

module.exports = router;
