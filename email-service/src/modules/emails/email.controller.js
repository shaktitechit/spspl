/**
 * @fileoverview Email sending and status query controller.
 * @module modules/emails/email.controller
 */
const asyncHandler = require('../../utils/asyncHandler');
const emailService = require('./email.service');

exports.sendSingle = asyncHandler(async (req, res) => {
  const result = await emailService.sendSingleEmail(req.body, req.user);
  const statusCode = req.body?.sync === true ? 200 : 202;
  res.status(statusCode).json({ success: true, data: result });
});

exports.sendBulk = asyncHandler(async (req, res) => {
  const result = await emailService.sendBulkEmails(req.body, req.user);
  res.status(202).json({ success: true, data: result });
});

exports.getReceivedStatus = asyncHandler(async (req, res) => {
  const { from, to, batchId, since, includeRead, page, limit } = req.query;
  const result = await emailService.getStatusList('received', {
    from,
    to,
    batchId,
    since,
    includeRead: includeRead === 'true' || includeRead === '1',
    page,
    limit,
  });
  res.json({ success: true, ...result });
});

exports.getReadStatus = asyncHandler(async (req, res) => {
  const { from, to, batchId, since, page, limit } = req.query;
  const result = await emailService.getStatusList('read', { from, to, batchId, since, page, limit });
  res.json({ success: true, ...result });
});

exports.getFailedStatus = asyncHandler(async (req, res) => {
  const { from, to, batchId, isBounce, since, page, limit } = req.query;
  const result = await emailService.getStatusList('failed', {
    from,
    to,
    batchId,
    isBounce,
    since,
    page,
    limit,
  });
  res.json({ success: true, ...result });
});

exports.getEmailStatus = asyncHandler(async (req, res) => {
  const result = await emailService.getEmailStatus(req.params.emailId);
  res.json({ success: true, data: result });
});

exports.getBatchStatus = asyncHandler(async (req, res) => {
  const { includeItems, page, limit } = req.query;
  const result = await emailService.getBatchStatus(req.params.batchId, {
    includeItems: includeItems === 'true' || includeItems === '1',
    page,
    limit,
  });
  res.json({ success: true, data: result });
});
