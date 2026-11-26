/**
 * @fileoverview Controller for team hierarchy and reporting edges in Expense Portal.
 * @module modules/expense/team.controller
 */
const teamService = require('./team.service');

async function getTree(req, res, next) {
  try {
    const data = await teamService.getTree(req.user);
    res.json({ success: true, data, message: 'Team tree retrieved successfully' });
  } catch (err) {
    next(err);
  }
}

async function getMyTeam(req, res, next) {
  try {
    const data = await teamService.getMyTeam(req.user);
    res.json({ success: true, data, message: 'My team retrieved successfully' });
  } catch (err) {
    next(err);
  }
}

async function getMembers(req, res, next) {
  try {
    const data = await teamService.getMembers(req.user);
    res.json({ success: true, data, message: 'Team members retrieved successfully' });
  } catch (err) {
    next(err);
  }
}

async function listEdges(req, res, next) {
  try {
    const data = await teamService.listEdges(req.user);
    res.json({ success: true, data, message: 'Reporting edges retrieved successfully' });
  } catch (err) {
    next(err);
  }
}

async function upsertEdge(req, res, next) {
  try {
    const data = await teamService.upsertEdge(req.body, req.user);
    res.json({ success: true, data, message: 'Reporting edge saved successfully' });
  } catch (err) {
    next(err);
  }
}

async function removeEdge(req, res, next) {
  try {
    const { subordinateId, managerId } = req.params;
    const data = await teamService.removeEdge(subordinateId, managerId, req.user);
    res.json({ success: true, data, message: 'Reporting edge removed successfully' });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getTree,
  getMyTeam,
  getMembers,
  listEdges,
  upsertEdge,
  removeEdge,
};
