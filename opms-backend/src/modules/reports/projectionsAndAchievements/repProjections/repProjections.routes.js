/**
 * @fileoverview Express routes for Sheet 4: Sales Rep Projections Planner
 * @module modules/reports/projectionsAndAchievements/repProjections/repProjections.routes
 */
const express = require('express');
const router = express.Router();
const controller = require('./repProjections.controller');

router.get('/', controller.getRepProjections);
router.get('/eligible-users', controller.getEligibleUsers);
router.post('/users', controller.addRepProjectionUsers);
router.delete('/users/:repId', controller.removeRepProjectionUser);
router.get('/eligible-product-groups', controller.getEligibleProductGroups);
router.post('/product-groups', controller.addRepProjectionProductGroups);
router.delete('/product-groups/:productGroupId', controller.removeRepProjectionProductGroup);
router.put('/config', controller.updateRepProjectionConfig);
router.put('/block', controller.updateRepProjectionBlock);
router.put('/cell', controller.updateRepProjectionCell);

module.exports = router;
