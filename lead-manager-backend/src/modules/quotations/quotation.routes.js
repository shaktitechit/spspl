/**
 * @fileoverview Router for standalone `/api/quotations` endpoints.
 * @module modules/quotations/quotation.routes
 */
const express = require('express');
const { requireAuth } = require('../../middlewares/auth.middleware');
const {
  requireLeadManagerAccess,
  requireLeadManagerSalesTeamRole,
  requireLeadManagerElevatedRole,
  requireLeadManagerRole,
} = require('../../middlewares/leadManagerAuth.middleware');
const controller = require('./quotation.controller');
const reportsController = require('./quotationReports.controller');

const router = express.Router();

const elevatedRoles = requireLeadManagerElevatedRole;
const allSalesRoles = requireLeadManagerSalesTeamRole;
const quotationManageRoles = requireLeadManagerRole('admin', 'manager', 'coordinator');

router.use(requireAuth);
router.use(requireLeadManagerAccess);

// Reports & Analytics (Must precede /:id)
router.get('/reports/summary', allSalesRoles, reportsController.getSummaryReport);
router.get('/reports/sales-performance', allSalesRoles, reportsController.getSalesPerformance);
router.get('/reports/monthly-trends', allSalesRoles, reportsController.getMonthlyTrends);
router.get('/reports/product-breakdown', allSalesRoles, reportsController.getProductBreakdown);
router.get('/reports/funnel', allSalesRoles, reportsController.getConversionFunnel);

// Quotation Management Queues (Must precede /:id)
router.get('/management/expiry', allSalesRoles, controller.listExpiryManagement);
router.get('/management/approvals', allSalesRoles, controller.listApprovalsManagement);

router.get('/default-terms', allSalesRoles, controller.getDefaultTerms);
router.get('/dashboard-stats', allSalesRoles, controller.getDashboardStats);
router.get('/party-orders', allSalesRoles, controller.listPartyOrders);
router.put('/orders/:orderId/performa', allSalesRoles, controller.saveConvertedOrderPerforma);
router.post('/auto-expire', elevatedRoles, controller.triggerAutoExpiry);
router.get('/lead/:id', allSalesRoles, controller.list);
router.post('/lead/:id', quotationManageRoles, controller.create);
router.get('/', allSalesRoles, controller.list);
router.post('/', quotationManageRoles, controller.create);
router.get('/:id', allSalesRoles, controller.getById);
router.get('/:id/versions/:version', allSalesRoles, controller.getVersionDetails);
router.get('/:id/compare', allSalesRoles, controller.compareVersions);
router.patch('/:id/status', allSalesRoles, controller.updateStatus);
router.patch('/:id', quotationManageRoles, controller.update);
router.put('/:id', quotationManageRoles, controller.update);
router.post('/:id/submit-for-approval', allSalesRoles, controller.submitForApproval);
router.post('/:id/approve', allSalesRoles, controller.approve);
router.post('/:id/reject', allSalesRoles, controller.reject);
router.post('/:id/convert', quotationManageRoles, controller.convert);
router.post('/:id/extend-validity', allSalesRoles, controller.extendValidity);
router.post('/:id/link-lead', quotationManageRoles, controller.linkLead);
router.post('/:id/unlink-lead', quotationManageRoles, controller.unlinkLead);
router.post('/:id/proforma', quotationManageRoles, controller.saveProforma);
router.post('/:id/proforma-issued', quotationManageRoles, controller.markProformaIssued);
router.delete('/:id', quotationManageRoles, controller.remove);

// Quotation Revisions
router.post('/:id/revise', quotationManageRoles, controller.reviseQuotation);

module.exports = router;
