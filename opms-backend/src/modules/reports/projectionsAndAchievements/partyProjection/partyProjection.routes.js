/**
 * @fileoverview Express routes for Party Projections Planner
 * @module modules/reports/projectionsAndAchievements/partyProjection/partyProjection.routes
 */
const express = require('express');
const router = express.Router();
const controller = require('./partyProjection.controller');

router.get('/', controller.getPartyProjections);
router.get('/eligible-parties', controller.getEligibleParties);
router.post('/parties', controller.addPartyProjectionParties);
router.delete('/parties/:partyId', controller.removePartyProjectionParty);
router.get('/eligible-product-groups', controller.getEligibleProductGroups);
router.post('/product-groups', controller.addPartyProjectionProductGroups);
router.delete('/product-groups/:productGroupId', controller.removePartyProjectionProductGroup);
router.put('/config', controller.updatePartyProjectionConfig);
router.put('/block', controller.updatePartyProjectionBlock);
router.put('/cell', controller.updatePartyProjectionCell);

module.exports = router;
