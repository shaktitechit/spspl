/**
 * @fileoverview Controller for Party Projections Planner
 * @module modules/reports/projectionsAndAchievements/partyProjection/partyProjection.controller
 */
const asyncHandler = require('../../../../utils/asyncHandler');
const { ok } = require('../../../../utils/ApiResponse');
const partyProjectionService = require('./partyProjection.service');

const getPartyProjections = asyncHandler(async (req, res) => {
  const result = await partyProjectionService.getPartyProjectionsMatrix(req.query);
  return ok(res, result);
});

const updatePartyProjectionCell = asyncHandler(async (req, res) => {
  const userId = req.user?._id || req.user?.id;
  const result = await partyProjectionService.updatePartyProjectionCell(req.body, userId);
  return ok(res, result);
});

module.exports = {
  getPartyProjections,
  updatePartyProjectionCell,
};
