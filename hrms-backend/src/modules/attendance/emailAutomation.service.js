const AttendanceSettings = require('../../models/AttendanceSettings.model');
const EmailAutomationLog = require('../../models/EmailAutomationLog.model');
const Employee = require('../../models/Employee.model');
const Workspace = require('../../models/Workspace.model');
const { shootCompanyTemplateEmail } = require('../../utils/messageServiceEmail');
const { logger } = require('../../utils/logger');

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function textToHtmlBody(text) {
  const paragraphs = String(text || '')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p style="margin:0 0 12px 0;">${escapeHtml(p).replace(/\n/g, '<br/>')}</p>`);
  return paragraphs.length > 0 ? paragraphs.join('\n') : `<p>${escapeHtml(text)}</p>`;
}

function renderTemplate(template, context = {}) {
  if (!template) return '';
  return String(template).replace(/\{\{(\w+)\}\}/g, (_, key) => {
    const val = context[key];
    return val !== undefined && val !== null ? String(val) : '';
  });
}

function buildWorkspaceBrandingParams(workspace) {
  const profile = workspace?.organizationProfile;
  if (!profile) return {};

  const params = {};
  const name = profile.tradeName || profile.legalName;
  if (name) params.companyName = name;
  if (profile.legalName) params.companyLegalName = profile.legalName;
  if (profile.logoUrl) params.companyLogo = profile.logoUrl;
  if (profile.website) params.companyWebsite = profile.website;
  if (profile.primaryContact?.email) params.companyEmail = profile.primaryContact.email;
  if (profile.primaryContact?.phone) params.companyPhone = profile.primaryContact.phone;
  if (profile.taxIds?.gstin) params.companyGstin = profile.taxIds.gstin;

  const addr = profile.registeredAddress;
  if (addr) {
    const formatted = [addr.line1, addr.line2, addr.city, addr.state, addr.postalCode, addr.country]
      .filter(Boolean)
      .join(', ');
    if (formatted) params.companyAddress = formatted;
  }

  return params;
}

async function resolveRecipients({ workspace, employee, emailRules }) {
  const toSet = new Set();

  // Include the concerned employee whenever the rule is for an employee event
  if (employee?.email) {
    toSet.add(employee.email.trim().toLowerCase());
  }

  // Always include HR (configured HR sender/reply email or workspace primary contact)
  const hrCandidates = [
    emailRules?.hrSenderEmail,
    emailRules?.replyToEmail,
    workspace?.organizationProfile?.primaryContact?.email,
  ];
  for (const addr of hrCandidates) {
    if (addr && String(addr).includes('@')) {
      toSet.add(String(addr).trim().toLowerCase());
    }
  }

  const ccList = (Array.isArray(emailRules?.ccEmails) ? emailRules.ccEmails : [])
    .map((e) => String(e).trim().toLowerCase())
    .filter((e) => e.includes('@') && !toSet.has(e));

  return { to: Array.from(toSet), cc: ccList };
}

async function dispatchEmail({
  workspace,
  workspaceId,
  employeeId = null,
  date,
  ruleKey,
  to,
  cc = [],
  subject,
  text,
  templateName = 'company_letterhead',
  hrSenderName = '',
  hrSenderEmail = '',
  replyHandlerName = '',
  replyToEmail = '',
}) {
  const messageBodyHtml = textToHtmlBody(text);
  const brandingParams = buildWorkspaceBrandingParams(workspace);

  const effectiveSenderEmail =
    hrSenderEmail || workspace?.organizationProfile?.primaryContact?.email || '';
  const effectiveSenderName =
    hrSenderName ||
    workspace?.organizationProfile?.primaryContact?.name ||
    brandingParams.companyName ||
    workspace?.name ||
    '';

  if (effectiveSenderEmail) {
    brandingParams.from = effectiveSenderName
      ? `"${effectiveSenderName}" <${effectiveSenderEmail}>`
      : effectiveSenderEmail;
  }

  const effectiveReplyEmail = replyToEmail || effectiveSenderEmail;
  if (effectiveReplyEmail) {
    brandingParams.replyTo = replyHandlerName
      ? `"${replyHandlerName}" <${effectiveReplyEmail}>`
      : effectiveReplyEmail;
    brandingParams.companyEmail = effectiveReplyEmail;
  }

  for (const recipientEmail of to) {
    let status = 'sent';
    let errorMsg = '';

    try {
      const result = await shootCompanyTemplateEmail({
        recipient: recipientEmail,
        templateName: templateName || 'company_letterhead',
        subject,
        messageBodyHtml,
        cc,
        templateParams: brandingParams,
      });
      if (result?.skipped) {
        status = 'skipped';
        errorMsg = result.reason || 'Message service skipped';
      }
    } catch (err) {
      status = 'failed';
      errorMsg =
        err?.response?.data?.message || err?.message || 'Failed to enqueue via message-service';
      logger.error(`[EmailAutomation] Failed sending ${ruleKey} to ${recipientEmail}:`, errorMsg);
    }

    await EmailAutomationLog.create({
      workspaceId,
      employeeId,
      date,
      ruleKey,
      recipientEmail,
      subject,
      templateName: templateName || 'company_letterhead',
      status,
      error: errorMsg,
      triggeredAt: new Date(),
    });
  }
}

async function triggerRuleEmail({ workspaceId, employeeId = null, date, ruleKey, context = {} }) {
  try {
    const [settings, workspace] = await Promise.all([
      AttendanceSettings.findOne({ workspaceId }).lean(),
      Workspace.findById(workspaceId).lean(),
    ]);

    const emailRules = settings?.emailAutomationRules;
    if (!emailRules?.enabled) return;

    const ruleConfig = emailRules[ruleKey];
    if (!ruleConfig?.enabled) return;

    if (
      ruleKey === 'lateArrivalAlert' &&
      Number(ruleConfig.minLateMinutes || 0) > 0 &&
      Number(context.lateMinutes || 0) < Number(ruleConfig.minLateMinutes)
    ) {
      return;
    }

    // Deduplicate once per employee/date/ruleKey (except regularisation updates)
    if (ruleKey !== 'regularisationRequestAlert' && employeeId) {
      const alreadyLogged = await EmailAutomationLog.exists({
        workspaceId,
        employeeId,
        date,
        ruleKey,
      });
      if (alreadyLogged) return;
    }

    const employee = employeeId
      ? await Employee.findById(employeeId).select('name employeeCode email reportingManagerId').lean()
      : null;

    const { to, cc } = await resolveRecipients({
      workspace,
      employee,
      emailRules,
    });

    if (to.length === 0) return;

    const mergedContext = {
      workspaceName: workspace?.name || 'Workspace',
      employeeName: employee?.name || 'Employee',
      employeeCode: employee?.employeeCode || '',
      date,
      ...context,
    };

    const subject = renderTemplate(ruleConfig.subjectTemplate, mergedContext);
    const text = renderTemplate(ruleConfig.bodyTemplate, mergedContext);

    await dispatchEmail({
      workspace,
      workspaceId,
      employeeId,
      date,
      ruleKey,
      to,
      cc,
      subject,
      text,
      templateName: emailRules.templateName || 'company_letterhead',
      hrSenderName: emailRules.hrSenderName || emailRules.senderName || '',
      hrSenderEmail: emailRules.hrSenderEmail || '',
      replyHandlerName: emailRules.replyHandlerName || '',
      replyToEmail: emailRules.replyToEmail || '',
    });
  } catch (err) {
    logger.error(`[EmailAutomation] Error triggering ${ruleKey}:`, err);
  }
}

async function sendTestEmail(workspaceId, { ruleKey, testEmail }) {
  if (!testEmail || !testEmail.includes('@')) {
    const err = new Error('Valid testEmail is required');
    err.statusCode = 400;
    throw err;
  }

  const [settings, workspace] = await Promise.all([
    AttendanceSettings.findOne({ workspaceId }).lean(),
    Workspace.findById(workspaceId).lean(),
  ]);

  const emailRules = settings?.emailAutomationRules || {};
  const ruleConfig = emailRules[ruleKey];
  if (!ruleConfig) {
    const err = new Error('Invalid email automation ruleKey');
    err.statusCode = 400;
    throw err;
  }

  const today = new Date().toISOString().slice(0, 10);
  const sampleContext = {
    workspaceName: workspace?.name || 'Demo Workspace',
    employeeName: 'Alex Morgan',
    employeeCode: 'EMP-001',
    date: today,
    shiftName: 'General Shift',
    punchTime: '09:42',
    lateMinutes: 27,
    earlyOutMinutes: 20,
    breakMinutes: 75,
    overtimeMinutes: 65,
    status: 'Approved',
    presentCount: 24,
    lateCount: 3,
    absentCount: 2,
    overtimeCount: 4,
  };

  const subject = `[TEST] ${renderTemplate(ruleConfig.subjectTemplate, sampleContext)}`;
  const text = renderTemplate(ruleConfig.bodyTemplate, sampleContext);

  await dispatchEmail({
    workspace,
    workspaceId,
    employeeId: null,
    date: today,
    ruleKey,
    to: [testEmail.trim().toLowerCase()],
    cc: [],
    subject,
    text,
    templateName: emailRules.templateName || 'company_letterhead',
    hrSenderName: emailRules.hrSenderName || emailRules.senderName || '',
    hrSenderEmail: emailRules.hrSenderEmail || '',
    replyHandlerName: emailRules.replyHandlerName || '',
    replyToEmail: emailRules.replyToEmail || '',
  });

  const latest = await EmailAutomationLog.findOne({ workspaceId, ruleKey })
    .sort({ createdAt: -1 })
    .lean();

  return latest;
}

async function getEmailLogs(workspaceId, { page = 1, limit = 20, ruleKey, status } = {}) {
  const query = { workspaceId };
  if (ruleKey) query.ruleKey = ruleKey;
  if (status) query.status = status;

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(100, Math.max(1, Number(limit) || 20));
  const skip = (pageNum - 1) * limitNum;

  const [logs, total] = await Promise.all([
    EmailAutomationLog.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .populate('employeeId', 'name employeeCode email')
      .lean(),
    EmailAutomationLog.countDocuments(query),
  ]);

  return {
    logs,
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      totalPages: Math.max(1, Math.ceil(total / limitNum)),
    },
  };
}

module.exports = {
  triggerRuleEmail,
  sendTestEmail,
  getEmailLogs,
};
