/**
 * @fileoverview Directory controller for tenant users, active checks, aliases, and groups.
 * @module modules/directory/directory.controller
 */
const asyncHandler = require('../../utils/asyncHandler');
const directoryService = require('./directory.service');

exports.checkUserActive = asyncHandler(async (req, res) => {
  const email = req.query.email || req.params.email;
  const result = await directoryService.checkUserEmailActive(email);
  res.json({ success: true, data: result });
});

exports.listUsers = asyncHandler(async (req, res) => {
  const { search, activeOnly, page, limit } = req.query;
  const result = await directoryService.listUsers({
    search,
    activeOnly: activeOnly === 'true' || activeOnly === '1',
    page,
    limit,
  });
  res.json({ success: true, ...result });
});

exports.getUserAliases = asyncHandler(async (req, res) => {
  const result = await directoryService.getUserAliases(req.params.email);
  res.json({ success: true, data: result });
});

exports.listAllAliases = asyncHandler(async (req, res) => {
  const { search, page, limit } = req.query;
  const result = await directoryService.listAllAliases({ search, page, limit });
  res.json({ success: true, ...result });
});

exports.listGroups = asyncHandler(async (req, res) => {
  const { search, type, page, limit } = req.query;
  const result = await directoryService.listGroups({ search, type, page, limit });
  res.json({ success: true, ...result });
});

exports.getGroupMembers = asyncHandler(async (req, res) => {
  const result = await directoryService.getGroupMembers(req.params.groupId);
  res.json({ success: true, data: result });
});

exports.triggerSync = asyncHandler(async (req, res) => {
  const forceFull = req.body?.forceFull === true || req.query.forceFull === 'true';
  const result = await directoryService.syncAll({ forceFull });
  res.json({ success: true, data: result });
});
