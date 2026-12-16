/**
 * @fileoverview Sales Reports Controller.
 * @module modules/sales/saleReports.controller
 */
const asyncHandler = require('../../utils/asyncHandler');
const saleReportsService = require('./saleReports.service');

exports.getSummaryReport = asyncHandler(async (req, res) => {
  const data = await saleReportsService.getSummaryReport(req.query, req.user);
  res.json({ success: true, data });
});

exports.getSalesPerformance = asyncHandler(async (req, res) => {
  const data = await saleReportsService.getSalesPerformance(req.query, req.user);
  res.json({ success: true, data });
});

exports.getMonthlyTrends = asyncHandler(async (req, res) => {
  const data = await saleReportsService.getMonthlyTrends(req.query, req.user);
  res.json({ success: true, data });
});

exports.getProductBreakdown = asyncHandler(async (req, res) => {
  const data = await saleReportsService.getProductBreakdown(req.query, req.user);
  res.json({ success: true, data });
});
