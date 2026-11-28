/**
 * @fileoverview Controller for Sheet 1: Party Performance
 * @module modules/reports/projectionsAndAchievements/partyPerformance/partyPerformance.controller
 */
const asyncHandler = require('../../../../utils/asyncHandler');
const { ok } = require('../../../../utils/ApiResponse');
const partyPerformanceService = require('./partyPerformance.service');

const getPartyPerformance = asyncHandler(async (req, res) => {
  const result = await partyPerformanceService.getPartyPerformanceReport(req.query);
  return ok(res, result);
});

module.exports = {
  getPartyPerformance,
};
