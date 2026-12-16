/**
 * @fileoverview Sales Controller.
 * @module modules/sales/sale.controller
 */
const asyncHandler = require('../../utils/asyncHandler');
const saleService = require('./sale.service');

exports.createFromQuotation = asyncHandler(async (req, res) => {
  const data = await saleService.createFromQuotation(req.params.quotationId, req.body, req.user);
  res.status(201).json({
    success: true,
    message: 'Sale booked successfully from quotation',
    data,
  });
});

exports.list = asyncHandler(async (req, res) => {
  const result = await saleService.listAll(req.query, req.user);
  res.json({
    success: true,
    data: result.sales,
    pagination: result.pagination,
  });
});

exports.listPendingQuotations = asyncHandler(async (req, res) => {
  const result = await saleService.listPendingQuotations(req.query, req.user);
  res.json({
    success: true,
    data: result.quotations,
    pagination: result.pagination,
  });
});

exports.getDashboardStats = asyncHandler(async (req, res) => {
  const data = await saleService.getDashboardStats(req.query, req.user);
  res.json({
    success: true,
    data,
  });
});

exports.getById = asyncHandler(async (req, res) => {
  const data = await saleService.getById(req.params.id, req.user);
  res.json({
    success: true,
    data,
  });
});

exports.update = asyncHandler(async (req, res) => {
  const data = await saleService.update(req.params.id, req.body, req.user);
  res.json({
    success: true,
    message: 'Sale updated successfully',
    data,
  });
});

exports.updateStatus = asyncHandler(async (req, res) => {
  const data = await saleService.updateStatus(req.params.id, req.body, req.user);
  res.json({
    success: true,
    message: 'Sale status updated successfully',
    data,
  });
});

exports.recordPayment = asyncHandler(async (req, res) => {
  const data = await saleService.recordPayment(req.params.id, req.body, req.user);
  res.json({
    success: true,
    message: 'Payment recorded successfully',
    data,
  });
});

exports.createOrderFromSale = asyncHandler(async (req, res) => {
  const data = await saleService.createOrderFromSale(req.params.id, req.body, req.user);
  res.status(201).json({
    success: true,
    message: 'OPMS Order created and linked to Sale',
    data,
  });
});

exports.remove = asyncHandler(async (req, res) => {
  const data = await saleService.remove(req.params.id, req.user);
  res.json({
    success: true,
    message: 'Sale deleted successfully',
    data,
  });
});
