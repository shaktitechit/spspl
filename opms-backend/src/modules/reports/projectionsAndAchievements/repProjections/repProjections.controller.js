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

const getEligibleUsers = asyncHandler(async (req, res) => {
  const result = await repProjectionsService.getEligibleUsersForRepProjections(req.query);
  return ok(res, result);
});

const addRepProjectionUsers = asyncHandler(async (req, res) => {
  const userId = req.user?._id || req.user?.id;
  const result = await repProjectionsService.addUsersToRepProjections(req.body, userId);
  return ok(res, result);
});

const removeRepProjectionUser = asyncHandler(async (req, res) => {
  const userId = req.user?._id || req.user?.id;
  const result = await repProjectionsService.removeUserFromRepProjections(
    req.params.repId,
    req.query,
    userId
  );
  return ok(res, result);
});

const getEligibleProductGroups = asyncHandler(async (req, res) => {
  const result = await repProjectionsService.getEligibleProductGroupsForRepProjections(req.query);
  return ok(res, result);
});

const addRepProjectionProductGroups = asyncHandler(async (req, res) => {
  const userId = req.user?._id || req.user?.id;
  const result = await repProjectionsService.addProductGroupsToRepProjections(req.body, userId);
  return ok(res, result);
});

const removeRepProjectionProductGroup = asyncHandler(async (req, res) => {
  const userId = req.user?._id || req.user?.id;
  const result = await repProjectionsService.removeProductGroupFromRepProjections(
    req.params.productGroupId,
    req.query,
    userId
  );
  return ok(res, result);
});

const updateRepProjectionConfig = asyncHandler(async (req, res) => {
  const userId = req.user?._id || req.user?.id;
  const result = await repProjectionsService.updateRepProjectionConfig(req.body, userId);
  return ok(res, result);
});

const updateRepProjectionBlock = asyncHandler(async (req, res) => {
  const userId = req.user?._id || req.user?.id;
  const result = await repProjectionsService.updateRepProjectionBlock(req.body, userId);
  return ok(res, result);
});

const updateRepProjectionCell = asyncHandler(async (req, res) => {
  const userId = req.user?._id || req.user?.id;
  const result = await repProjectionsService.updateRepProjectionCell(req.body, userId);
  return ok(res, result);
});

module.exports = {
  getRepProjections,
  getEligibleUsers,
  addRepProjectionUsers,
  removeRepProjectionUser,
  getEligibleProductGroups,
  addRepProjectionProductGroups,
  removeRepProjectionProductGroup,
  updateRepProjectionConfig,
  updateRepProjectionBlock,
  updateRepProjectionCell,
};
