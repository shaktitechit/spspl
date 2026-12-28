/**
 * @fileoverview HRMS routes (protected by hrms admin portal access).
 * @module modules/hrms/hrms.routes
 */
const express = require('express');
const asyncHandler = require('../../utils/asyncHandler');
const { requireAuth } = require('../../middlewares/auth.middleware');
const { requireHrmsAccess, getHrmsAccessRoles } = require('../../middlewares/hrmsAuth.middleware');
const { resolveWorkspaceContext } = require('../../middlewares/workspaceContext.middleware');

const workspaceRoutes = require('../workspace/workspace.routes');
const directoryRoutes = require('../directory/directory.routes');
const employeeRoutes = require('../employee/employee.routes');
const attendanceRoutes = require('../attendance/attendance.routes');
const leaveRoutes = require('../leave/leave.routes');
const payrollRoutes = require('../payroll/payroll.routes');
const salaryRoutes = require('../salary/salary.routes');
const geolocationRoutes = require('../geolocation/geolocation.routes');

const router = express.Router();

router.use(requireAuth, requireHrmsAccess);

router.get(
  '/ping',
  asyncHandler(async (_req, res) => {
    res.json({
      success: true,
      service: 'hrms-backend',
      timestamp: new Date().toISOString(),
    });
  })
);

router.get(
  '/me',
  asyncHandler(async (req, res) => {
    res.json({
      success: true,
      data: req.user,
      hrms_roles: getHrmsAccessRoles(req.user),
    });
  })
);

// Auth-service directory proxy (users & departments)
router.use('/directory', directoryRoutes);
// Geolocation-service proxy (places & reverse geocode)
router.use('/geolocation', geolocationRoutes);

// Workspace management & workspace-scoped HRMS modules
router.use('/workspaces', workspaceRoutes);
router.use('/workspaces/:workspaceId/employees', resolveWorkspaceContext, employeeRoutes);
router.use('/workspaces/:workspaceId/attendance', resolveWorkspaceContext, attendanceRoutes);
router.use('/workspaces/:workspaceId/leaves', resolveWorkspaceContext, leaveRoutes);
router.use('/workspaces/:workspaceId/payroll', resolveWorkspaceContext, payrollRoutes);
router.use('/workspaces/:workspaceId/salary', resolveWorkspaceContext, salaryRoutes);

module.exports = router;
