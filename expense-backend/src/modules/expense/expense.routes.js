/**
 * @fileoverview Express router for Expense Portal: Claims, Approvals, Advances, Ledgers, Settlements.
 * @module modules/expense/expense.routes
 */
const { Router } = require('express');
const router = Router();
const controller = require('./expense.controller');
const teamController = require('./team.controller');
const {
  requireExpensePortalAccess,
  requireExpenseAdmin,
  requireExpenseFinance,
  requireExpenseElevated,
  requireExpenseRole,
} = require('../../middlewares/expenseAuth.middleware');

const multer = require('multer');
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 }, // 25MB
});

// All routes require authenticated user with Expense Portal access (admin or finance)
router.use(requireExpensePortalAccess);

// 1. Work Planner Users Directory
router.get('/work-planner-users', controller.listWorkPlannerUsers);

// 1.1 Team Hierarchy & Reporting Edges (Identical to Work Planner)
router.get('/team/tree', requireExpenseElevated, teamController.getTree);
router.get('/team/my-team', requireExpenseElevated, teamController.getMyTeam);
router.get('/team/members', requireExpenseElevated, teamController.getMembers);
router.get('/team/edges', requireExpenseElevated, teamController.listEdges);
router.put('/team/edges', requireExpenseAdmin, teamController.upsertEdge);
router.delete('/team/edges/:subordinateId', requireExpenseAdmin, teamController.removeEdge);
router.delete('/team/edges/:subordinateId/:managerId', requireExpenseAdmin, teamController.removeEdge);

// 2. High-level KPI Summary & Analytics
router.get('/kpi-summary', controller.getExpenseKpiSummary);
router.get('/analytics/monthly', controller.getMonthlyExpenseAnalytics);

// 3. File Uploads (Receipts, Odometer pictures, Disbursement proofs, Voucher attachments)
router.post('/upload', upload.single('file'), controller.uploadExpenseFile);
router.post('/attachments/upload', upload.single('file'), controller.uploadExpenseFile);

// 4. Advances Management
router.get('/advances', controller.listAdvances);
router.post('/advances', requireExpenseAdmin, controller.createAdvance); // Admin creates advance for WP user
router.get('/advances/active', controller.getActiveAdvances);
router.get('/advances/active/:userId', controller.getActiveAdvances);

// Admin Advance Approvals
router.post('/advances/:id/approve', requireExpenseAdmin, controller.approveAdvance);
router.patch('/advances/:id/approve', requireExpenseAdmin, controller.approveAdvance);

router.post('/advances/:id/reject', requireExpenseAdmin, controller.rejectAdvance);
router.patch('/advances/:id/reject', requireExpenseAdmin, controller.rejectAdvance);

// Finance Advance Disbursements & Refunds
router.post('/advances/:id/disburse', requireExpenseFinance, controller.disburseAdvance);
router.patch('/advances/:id/disburse', requireExpenseFinance, controller.disburseAdvance);

router.post('/advances/:id/refund', requireExpenseFinance, controller.refundAdvance);
router.patch('/advances/:id/refund', requireExpenseFinance, controller.refundAdvance);

// 5. Settlements & Direct Payment Entries (Finance and Admin execution authority)
router.get('/settlements', controller.listSettlements);
router.get('/settlements/active-payments', controller.getActivePaymentEntries);
router.get('/settlements/active-payments/:userId', controller.getActivePaymentEntries);
router.get('/payments/active', controller.getActivePaymentEntries);
router.get('/payments/active/:userId', controller.getActivePaymentEntries);
router.get('/settlements/:id', controller.getSettlement);
router.post('/settlements', requireExpenseRole('finance', 'admin'), controller.createSettlement);
router.post('/settlements/entry', requireExpenseRole('finance', 'admin'), controller.recordPaymentEntry);
router.post('/payments/entry', requireExpenseRole('finance', 'admin'), controller.recordPaymentEntry);

// 6. Ledgers, Balances & Passbook (Accessible by both Admin and Finance, primary for Finance)
router.get('/balances', controller.getExecutiveBalances);
router.get('/ledgers', controller.getExecutiveBalances);
router.get('/passbook', controller.getExecutivePassbook);
router.get('/passbook/:userId', controller.getExecutivePassbook);

// 7. Expense Claims (Manager/Coordinator authorizes; Admin approves; Finance reviews approved)
router.get('/claims', controller.listExpenses);
router.get('/claims/:id', controller.getExpenseById);
router.post('/claims', controller.createExpense);

// Authorization & Amendment (Line Manager / Coordinator / Admin)
router.post('/claims/:id/authorize', requireExpenseElevated, controller.authorizeExpense);
router.patch('/claims/:id/authorize', requireExpenseElevated, controller.authorizeExpense);
router.post('/claims/:id/amend-authorization', requireExpenseElevated, controller.amendExpenseAuthorization);
router.patch('/claims/:id/amend-authorization', requireExpenseElevated, controller.amendExpenseAuthorization);

// Final Approval & Amendment (Admin only)
router.post('/claims/:id/approve', requireExpenseAdmin, controller.approveExpense);
router.patch('/claims/:id/approve', requireExpenseAdmin, controller.approveExpense);
router.post('/claims/:id/amend', requireExpenseAdmin, controller.amendExpenseApproval);
router.patch('/claims/:id/amend', requireExpenseAdmin, controller.amendExpenseApproval);
router.post('/claims/:id/amend-approval', requireExpenseAdmin, controller.amendExpenseApproval);
router.patch('/claims/:id/amend-approval', requireExpenseAdmin, controller.amendExpenseApproval);
router.post('/claims/bulk-approve', requireExpenseAdmin, controller.bulkApproveExpenses);
router.post('/claims/bulk-authorize', requireExpenseElevated, controller.bulkAuthorizeExpenses);
router.post('/claims/bulk-reject', requireExpenseElevated, controller.bulkRejectExpenses);
router.post('/claims/bulk-revert', requireExpenseElevated, controller.bulkRevertRejectedExpenses);

// Rejection & Revert (Elevated: Line Manager when submitted, Admin when submitted/authorized)
router.post('/claims/:id/reject', requireExpenseElevated, controller.rejectExpense);
router.patch('/claims/:id/reject', requireExpenseElevated, controller.rejectExpense);
router.post('/claims/:id/revert', requireExpenseElevated, controller.revertRejectedExpense);
router.patch('/claims/:id/revert', requireExpenseElevated, controller.revertRejectedExpense);

// Authority Remarks / Directives on claims
const remarkRoles = requireExpenseRole('admin', 'manager', 'coordinator', 'finance');
router.post('/claims/:id/authority-remarks', remarkRoles, controller.addExpenseAuthorityRemark);
router.post('/claims/:id/remarks', remarkRoles, controller.addExpenseAuthorityRemark);
router.patch('/claims/:id/remarks/status', remarkRoles, controller.updateExpenseRemarkStatus);
router.post('/claims/:id/remarks/status', remarkRoles, controller.updateExpenseRemarkStatus);

// Direct root aliases for claims
router.get('/', controller.listExpenses);
router.get('/:id', controller.getExpenseById);
router.post('/', controller.createExpense);
router.post('/:id/authorize', requireExpenseElevated, controller.authorizeExpense);
router.patch('/:id/authorize', requireExpenseElevated, controller.authorizeExpense);
router.post('/:id/approve', requireExpenseAdmin, controller.approveExpense);
router.patch('/:id/approve', requireExpenseAdmin, controller.approveExpense);
router.post('/:id/amend', requireExpenseAdmin, controller.amendExpenseApproval);
router.patch('/:id/amend', requireExpenseAdmin, controller.amendExpenseApproval);
router.post('/:id/reject', requireExpenseElevated, controller.rejectExpense);
router.patch('/:id/reject', requireExpenseElevated, controller.rejectExpense);
router.post('/:id/revert', requireExpenseElevated, controller.revertRejectedExpense);
router.patch('/:id/revert', requireExpenseElevated, controller.revertRejectedExpense);
router.post('/:id/authority-remarks', remarkRoles, controller.addExpenseAuthorityRemark);
router.post('/:id/remarks', remarkRoles, controller.addExpenseAuthorityRemark);
router.patch('/:id/remarks/status', remarkRoles, controller.updateExpenseRemarkStatus);
router.post('/:id/remarks/status', remarkRoles, controller.updateExpenseRemarkStatus);

module.exports = router;

