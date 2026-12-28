const express = require('express');
const controller = require('./salary.controller');

const router = express.Router({ mergeParams: true });

router.get('/components', controller.listComponents);
router.post('/components', controller.createComponent);
router.patch('/components/:id', controller.updateComponent);
router.delete('/components/:id', controller.deleteComponent);

router.get('/revision-policy', controller.getRevisionPolicy);
router.patch('/revision-policy', controller.updateRevisionPolicy);

router.get('/revisions', controller.listRevisions);
router.post('/revisions', controller.createRevision);
router.patch('/revisions/:id/decision', controller.decideRevision);

router.get('/templates', controller.listTemplates);
router.post('/templates', controller.createTemplate);
router.patch('/templates/:id', controller.updateTemplate);
router.delete('/templates/:id', controller.deleteTemplate);

router.get('/payslip-config', controller.getPayslipConfig);
router.patch('/payslip-config', controller.updatePayslipConfig);

module.exports = router;
