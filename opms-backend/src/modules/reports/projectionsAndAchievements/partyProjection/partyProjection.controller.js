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

const getEligibleParties = asyncHandler(async (req, res) => {
  const result = await partyProjectionService.getEligiblePartiesForProjections(req.query);
  return ok(res, result);
});

const addPartyProjectionParties = asyncHandler(async (req, res) => {
  const userId = req.user?._id || req.user?.id;
  const result = await partyProjectionService.addPartiesToProjections(req.body, userId);
  return ok(res, result);
});

const removePartyProjectionParty = asyncHandler(async (req, res) => {
  const userId = req.user?._id || req.user?.id;
  const result = await partyProjectionService.removePartyFromProjections(
    req.params.partyId,
    req.query,
    userId
  );
  return ok(res, result);
});

const getEligibleProductGroups = asyncHandler(async (req, res) => {
  const result = await partyProjectionService.getEligibleProductGroupsForPartyProjections(req.query);
  return ok(res, result);
});

const addPartyProjectionProductGroups = asyncHandler(async (req, res) => {
  const userId = req.user?._id || req.user?.id;
  const result = await partyProjectionService.addProductGroupsToPartyProjections(req.body, userId);
  return ok(res, result);
});

const removePartyProjectionProductGroup = asyncHandler(async (req, res) => {
  const userId = req.user?._id || req.user?.id;
  const result = await partyProjectionService.removeProductGroupFromPartyProjections(
    req.params.productGroupId,
    req.query,
    userId
  );
  return ok(res, result);
});

const updatePartyProjectionConfig = asyncHandler(async (req, res) => {
  const userId = req.user?._id || req.user?.id;
  const result = await partyProjectionService.updatePartyProjectionConfig(req.body, userId);
  return ok(res, result);
});

const updatePartyProjectionBlock = asyncHandler(async (req, res) => {
  const userId = req.user?._id || req.user?.id;
  const result = await partyProjectionService.updatePartyProjectionBlock(req.body, userId);
  return ok(res, result);
});

const updatePartyProjectionCell = asyncHandler(async (req, res) => {
  const userId = req.user?._id || req.user?.id;
  const result = await partyProjectionService.updatePartyProjectionCell(req.body, userId);
  return ok(res, result);
});

module.exports = {
  getPartyProjections,
  getEligibleParties,
  addPartyProjectionParties,
  removePartyProjectionParty,
  getEligibleProductGroups,
  addPartyProjectionProductGroups,
  removePartyProjectionProductGroup,
  updatePartyProjectionConfig,
  updatePartyProjectionBlock,
  updatePartyProjectionCell,
};
