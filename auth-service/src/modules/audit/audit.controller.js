const auditService = require('./audit.service');

async function listAuditLogs(req, res, next) {
  try {
    const result = await auditService.listAuditLogs(req.query);
    res.json({
      success: true,
      data: result.items,
      logs: result.items,
      pagination: result.pagination,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listAuditLogs,
};
