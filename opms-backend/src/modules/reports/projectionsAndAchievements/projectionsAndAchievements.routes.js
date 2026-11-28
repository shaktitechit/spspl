/**
 * @fileoverview Master router for Reports > Projections & Achievements
 * @module modules/reports/projectionsAndAchievements/projectionsAndAchievements.routes
 */
const express = require('express');
const router = express.Router();

const partyPerformanceRoutes = require('./partyPerformance/partyPerformance.routes');
const partyProjectionRoutes = require('./partyProjection/partyProjection.routes');
const repPerformanceRoutes = require('./repPerformance/repPerformance.routes');
const repProjectionsRoutes = require('./repProjections/repProjections.routes');

// Mount sub-modules
router.use('/party-performance', partyPerformanceRoutes);
router.use('/party-projections', partyProjectionRoutes);
router.use('/rep-performance', repPerformanceRoutes);
router.use('/rep-projections', repProjectionsRoutes);

module.exports = router;
