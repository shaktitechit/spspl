const axios = require('axios');
const { HRMS_SERVICE_URL } = require('../config/env');

async function proxyToHrmsService(req, res, next) {
  const baseUrl = (HRMS_SERVICE_URL || 'http://hrms-backend:7021').replace(/\/$/, '');
  const subPath = req.url === '/' ? '' : req.url;
  const targetUrl = `${baseUrl}/api/employee-attendance${subPath}`;

  try {
    const headers = { ...req.headers };
    delete headers.host;
    delete headers['content-length'];

    const response = await axios({
      method: req.method,
      url: targetUrl,
      data: ['GET', 'HEAD'].includes(req.method) ? undefined : req.body,
      headers,
      timeout: 5000,
      validateStatus: () => true,
    });

    return res.status(response.status).send(response.data);
  } catch (err) {
    // Fail-safe for navigation eligibility check so Work Planner nav never breaks
    if (req.path === '/eligibility') {
      return res.json({
        success: true,
        data: { hasWorkspace: false, workspaces: [], defaultWorkspaceId: null },
      });
    }
    return next(err);
  }
}

module.exports = { proxyToHrmsService };
