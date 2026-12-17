const asyncHandler = require('../../utils/asyncHandler');
const payrollService = require('./payroll.service');

exports.listRuns = asyncHandler(async (req, res) => {
  const data = await payrollService.listPayrollRuns(req.workspaceId);
  res.json({ success: true, data });
});

exports.generateRun = asyncHandler(async (req, res) => {
  const data = await payrollService.generatePayrollRun(req.workspaceId, req.body, req.user);
  res.status(201).json({ success: true, data });
});

exports.getRunPayslips = asyncHandler(async (req, res) => {
  const data = await payrollService.getRunPayslips(req.workspaceId, req.params.runId);
  res.json({ success: true, data });
});

exports.updateRunStatus = asyncHandler(async (req, res) => {
  const data = await payrollService.updatePayrollStatus(
    req.workspaceId,
    req.params.runId,
    req.body?.status
  );
  res.json({ success: true, data });
});
