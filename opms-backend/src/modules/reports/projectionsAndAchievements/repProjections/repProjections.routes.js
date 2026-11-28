/**
 * @fileoverview Express routes for Sheet 4: Sales Rep Projections Planner
 * @module modules/reports/projectionsAndAchievements/repProjections/repProjections.routes
 */
const express = require('express');
const router = express.Router();
const controller = require('./repProjections.controller');

router.get('/', controller.getRepProjections);
router.put('/cell', controller.updateRepProjectionCell);

module.exports = router;
