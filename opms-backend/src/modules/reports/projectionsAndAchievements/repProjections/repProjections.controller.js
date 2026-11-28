/**
 * @fileoverview Controller for Sheet 4: Sales Rep Projections Planner
 * @module modules/reports/projectionsAndAchievements/repProjections/repProjections.controller
 */
const asyncHandler = require('../../../../utils/asyncHandler');
const { ok } = require('../../../../utils/ApiResponse');
const repProjectionsService = require('./repProjections.service');

const getRepProjections = asyncHandler(async (req, res) => {
  const result = await repProjectionsService.getRepProjectionsMatrix(req.query);
  return ok(res, result);
});

const updateRepProjectionCell = asyncHandler(async (req, res) => {
  const userId = req.user?._id || req.user?.id;
  const result = await repProjectionsService.updateRepProjectionCell(req.body, userId);
  return ok(res, result);
});

module.exports = {
  getRepProjections,
  updateRepProjectionCell,
};
