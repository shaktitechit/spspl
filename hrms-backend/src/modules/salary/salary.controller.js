const asyncHandler = require('../../utils/asyncHandler');
const salaryService = require('./salary.service');

exports.listComponents = asyncHandler(async (req, res) => {
  const data = await salaryService.listComponents(req.workspaceId);
  res.json({ success: true, data });
});

exports.createComponent = asyncHandler(async (req, res) => {
  const data = await salaryService.createComponent(req.workspaceId, req.body);
  res.status(201).json({ success: true, data });
});

exports.updateComponent = asyncHandler(async (req, res) => {
  const data = await salaryService.updateComponent(req.workspaceId, req.params.id, req.body);
  res.json({ success: true, data });
});

exports.deleteComponent = asyncHandler(async (req, res) => {
  await salaryService.deleteComponent(req.workspaceId, req.params.id);
  res.json({ success: true, message: 'Component deleted' });
});

exports.getRevisionPolicy = asyncHandler(async (req, res) => {
  const data = await salaryService.getRevisionPolicy(req.workspaceId);
  res.json({ success: true, data });
});

exports.updateRevisionPolicy = asyncHandler(async (req, res) => {
  const data = await salaryService.updateRevisionPolicy(req.workspaceId, req.body);
  res.json({ success: true, data });
});

exports.listRevisions = asyncHandler(async (req, res) => {
  const data = await salaryService.listRevisions(req.workspaceId);
  res.json({ success: true, data });
});

exports.createRevision = asyncHandler(async (req, res) => {
  const data = await salaryService.createRevision(req.workspaceId, req.body);
  res.status(201).json({ success: true, data });
});

exports.decideRevision = asyncHandler(async (req, res) => {
  const data = await salaryService.decideRevision(req.workspaceId, req.params.id, req.body, req.user);
  res.json({ success: true, data });
});

exports.listTemplates = asyncHandler(async (req, res) => {
  const data = await salaryService.listTemplates(req.workspaceId);
  res.json({ success: true, data });
});

exports.createTemplate = asyncHandler(async (req, res) => {
  const data = await salaryService.createTemplate(req.workspaceId, req.body);
  res.status(201).json({ success: true, data });
});

exports.updateTemplate = asyncHandler(async (req, res) => {
  const data = await salaryService.updateTemplate(req.workspaceId, req.params.id, req.body);
  res.json({ success: true, data });
});

exports.deleteTemplate = asyncHandler(async (req, res) => {
  await salaryService.deleteTemplate(req.workspaceId, req.params.id);
  res.json({ success: true, message: 'Template deleted' });
});

exports.getPayslipConfig = asyncHandler(async (req, res) => {
  const data = await salaryService.getPayslipConfig(req.workspaceId);
  res.json({ success: true, data });
});

exports.updatePayslipConfig = asyncHandler(async (req, res) => {
  const data = await salaryService.updatePayslipConfig(req.workspaceId, req.body);
  res.json({ success: true, data });
});
