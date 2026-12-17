const express = require('express');
const controller = require('./payroll.controller');

const router = express.Router({ mergeParams: true });

router.get('/runs', controller.listRuns);
router.post('/runs/generate', controller.generateRun);
router.get('/runs/:runId/payslips', controller.getRunPayslips);
router.patch('/runs/:runId/status', controller.updateRunStatus);

module.exports = router;
