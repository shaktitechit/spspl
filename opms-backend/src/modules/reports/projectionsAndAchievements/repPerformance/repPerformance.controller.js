/**
 * @fileoverview Controller for Sheet 3: Sales Rep Performance
 * @module modules/reports/projectionsAndAchievements/repPerformance/repPerformance.controller
 */
const asyncHandler = require('../../../../utils/asyncHandler');
const { ok } = require('../../../../utils/ApiResponse');
const repPerformanceService = require('./repPerformance.service');

const getRepPerformance = asyncHandler(async (req, res) => {
  const result = await repPerformanceService.getRepPerformanceReport(req.query);
  return ok(res, result);
});

module.exports = {
  getRepPerformance,
};
