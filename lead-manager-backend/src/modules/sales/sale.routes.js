/**
 * @fileoverview Router for `/api/sales` endpoints.
 * @module modules/sales/sale.routes
 */
const express = require('express');
const { requireAuth } = require('../../middlewares/auth.middleware');
const {
  requireLeadManagerAccess,
  requireLeadManagerSalesTeamRole,
  requireLeadManagerRole,
} = require('../../middlewares/leadManagerAuth.middleware');
const controller = require('./sale.controller');
const reportsController = require('./saleReports.controller');

const router = express.Router();

const allSalesRoles = requireLeadManagerSalesTeamRole;
const elevatedSaleRoles = requireLeadManagerRole('admin', 'manager', 'coordinator');

router.use(requireAuth);
router.use(requireLeadManagerAccess);

// Reports (must precede /:id)
router.get('/reports/summary', allSalesRoles, reportsController.getSummaryReport);
router.get('/reports/sales-performance', allSalesRoles, reportsController.getSalesPerformance);
router.get('/reports/monthly-trends', allSalesRoles, reportsController.getMonthlyTrends);
router.get('/reports/product-breakdown', allSalesRoles, reportsController.getProductBreakdown);

// Queues & Dashboard Stats (must precede /:id)
router.get('/dashboard-stats', allSalesRoles, controller.getDashboardStats);
router.get('/pending-quotations', allSalesRoles, controller.listPendingQuotations);

// Create from accepted quotation
router.post('/from-quotation/:quotationId', allSalesRoles, controller.createFromQuotation);

// CRUD & Actions
router.get('/', allSalesRoles, controller.list);
router.get('/:id', allSalesRoles, controller.getById);
router.patch('/:id', allSalesRoles, controller.update);
router.patch('/:id/status', allSalesRoles, controller.updateStatus);
router.post('/:id/payments', allSalesRoles, controller.recordPayment);
router.post('/:id/create-order', elevatedSaleRoles, controller.createOrderFromSale);
router.delete('/:id', elevatedSaleRoles, controller.remove);

module.exports = router;
