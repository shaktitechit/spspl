const SalaryComponent = require('../../models/SalaryComponent.model');
const SalaryRevisionPolicy = require('../../models/SalaryRevisionPolicy.model');
const SalaryRevisionRequest = require('../../models/SalaryRevisionRequest.model');
const SalaryTemplate = require('../../models/SalaryTemplate.model');
const PayslipConfig = require('../../models/PayslipConfig.model');
const { ApiError } = require('../../utils/ApiError');

// ---- Salary Components ----
async function listComponents(workspaceId) {
  let items = await SalaryComponent.find({ workspaceId }).sort({ type: 1, name: 1 }).lean();
  if (items.length === 0) {
    // Seed sensible defaults on first access
    const defaults = [
      { workspaceId, name: 'Basic Salary', code: 'BASIC', type: 'earning', category: 'basic', calculationType: 'percent_of_gross', defaultValue: 50, isTaxable: true, isStatutory: false },
      { workspaceId, name: 'House Rent Allowance', code: 'HRA', type: 'earning', category: 'hra', calculationType: 'percent_of_basic', defaultValue: 40, isTaxable: true, isStatutory: false },
      { workspaceId, name: 'Special Allowance', code: 'SPECIAL', type: 'earning', category: 'allowance', calculationType: 'fixed', defaultValue: 5000, isTaxable: true, isStatutory: false },
      { workspaceId, name: 'Provident Fund (EPF)', code: 'PF', type: 'deduction', category: 'statutory', calculationType: 'percent_of_basic', defaultValue: 12, isTaxable: false, isStatutory: true },
      { workspaceId, name: 'Professional Tax', code: 'PT', type: 'deduction', category: 'statutory', calculationType: 'fixed', defaultValue: 200, isTaxable: false, isStatutory: true },
    ];
    items = await SalaryComponent.insertMany(defaults);
  }
  return items;
}

async function createComponent(workspaceId, payload) {
  const name = String(payload?.name || '').trim();
  const code = String(payload?.code || '').trim().toUpperCase();
  if (!name || !code) throw new ApiError(400, 'Component name and code are required');
  const exists = await SalaryComponent.findOne({ workspaceId, code });
  if (exists) throw new ApiError(409, `Component with code "${code}" already exists`);
  return SalaryComponent.create({ ...payload, workspaceId, name, code });
}

async function updateComponent(workspaceId, id, payload) {
  const doc = await SalaryComponent.findOneAndUpdate(
    { _id: id, workspaceId },
    { $set: payload },
    { new: true, runValidators: true }
  );
  if (!doc) throw new ApiError(404, 'Salary component not found');
  return doc;
}

async function deleteComponent(workspaceId, id) {
  const doc = await SalaryComponent.findOneAndDelete({ _id: id, workspaceId });
  if (!doc) throw new ApiError(404, 'Salary component not found');
}

// ---- Revision Policy & Requests ----
async function getRevisionPolicy(workspaceId) {
  let doc = await SalaryRevisionPolicy.findOne({ workspaceId }).lean();
  if (!doc) {
    doc = await SalaryRevisionPolicy.create({ workspaceId });
  }
  return doc;
}

async function updateRevisionPolicy(workspaceId, payload) {
  return SalaryRevisionPolicy.findOneAndUpdate(
    { workspaceId },
    { $set: { ...payload, workspaceId } },
    { new: true, upsert: true, runValidators: true }
  );
}

async function listRevisions(workspaceId) {
  return SalaryRevisionRequest.find({ workspaceId })
    .populate('employeeId', 'firstName lastName employeeCode department designation')
    .sort({ createdAt: -1 })
    .lean();
}

async function createRevision(workspaceId, payload) {
  if (!payload?.employeeId) throw new ApiError(400, 'Employee is required');
  return SalaryRevisionRequest.create({ ...payload, workspaceId });
}

async function decideRevision(workspaceId, id, payload, user) {
  const status = payload?.status;
  if (!['approved', 'rejected'].includes(status)) {
    throw new ApiError(400, 'Status must be approved or rejected');
  }
  const doc = await SalaryRevisionRequest.findOneAndUpdate(
    { _id: id, workspaceId },
    {
      $set: {
        status,
        approvedByUserId: String(user?._id || user?.id || ''),
        approvedByName: user?.name || '',
        reviewedAt: new Date(),
      },
    },
    { new: true }
  );
  if (!doc) throw new ApiError(404, 'Salary revision request not found');
  return doc;
}

// ---- Salary Templates ----
async function listTemplates(workspaceId) {
  return SalaryTemplate.find({ workspaceId })
    .populate('items.componentId', 'name code type calculationType')
    .sort({ createdAt: -1 })
    .lean();
}

async function createTemplate(workspaceId, payload) {
  const name = String(payload?.name || '').trim();
  const code = String(payload?.code || '').trim().toUpperCase();
  if (!name || !code) throw new ApiError(400, 'Template name and code are required');
  const exists = await SalaryTemplate.findOne({ workspaceId, code });
  if (exists) throw new ApiError(409, `Template with code "${code}" already exists`);
  if (payload?.isDefault) {
    await SalaryTemplate.updateMany({ workspaceId }, { $set: { isDefault: false } });
  }
  return SalaryTemplate.create({ ...payload, workspaceId, name, code });
}

async function updateTemplate(workspaceId, id, payload) {
  if (payload?.isDefault) {
    await SalaryTemplate.updateMany({ workspaceId, _id: { $ne: id } }, { $set: { isDefault: false } });
  }
  const doc = await SalaryTemplate.findOneAndUpdate(
    { _id: id, workspaceId },
    { $set: payload },
    { new: true, runValidators: true }
  );
  if (!doc) throw new ApiError(404, 'Salary template not found');
  return doc;
}

async function deleteTemplate(workspaceId, id) {
  const doc = await SalaryTemplate.findOneAndDelete({ _id: id, workspaceId });
  if (!doc) throw new ApiError(404, 'Salary template not found');
}

// ---- Payslip Customization ----
async function getPayslipConfig(workspaceId) {
  let doc = await PayslipConfig.findOne({ workspaceId }).lean();
  if (!doc) {
    doc = await PayslipConfig.create({ workspaceId });
  }
  return doc;
}

async function updatePayslipConfig(workspaceId, payload) {
  return PayslipConfig.findOneAndUpdate(
    { workspaceId },
    { $set: { ...payload, workspaceId } },
    { new: true, upsert: true, runValidators: true }
  );
}

const { getHrmsCache, withInvalidation } = require('../../utils/hrmsCache');

const invSalary = (fn) => withInvalidation(fn, { prefixes: ['salary:', 'payroll:', 'emp:'] });

module.exports = {
  listComponents: (...args) => {
    const wsId = String(args[0] || 'default');
    return getHrmsCache().getOrSet(`salary:comp:${wsId}`, () => listComponents(...args), 180);
  },
  createComponent: invSalary(createComponent),
  updateComponent: invSalary(updateComponent),
  deleteComponent: invSalary(deleteComponent),
  getRevisionPolicy: (...args) => {
    const wsId = String(args[0] || 'default');
    return getHrmsCache().getOrSet(`salary:policy:${wsId}`, () => getRevisionPolicy(...args), 180);
  },
  updateRevisionPolicy: invSalary(updateRevisionPolicy),
  listRevisions: (...args) => {
    const cache = getHrmsCache();
    const wsId = String(args[0] || 'default');
    return cache.getOrSet(
      `salary:rev:${wsId}:${cache.hashQuery(args[1])}`,
      () => listRevisions(...args),
      60
    );
  },
  createRevision: invSalary(createRevision),
  decideRevision: invSalary(decideRevision),
  listTemplates: (...args) => {
    const wsId = String(args[0] || 'default');
    return getHrmsCache().getOrSet(`salary:tpl:${wsId}`, () => listTemplates(...args), 180);
  },
  createTemplate: invSalary(createTemplate),
  updateTemplate: invSalary(updateTemplate),
  deleteTemplate: invSalary(deleteTemplate),
  getPayslipConfig: (...args) => {
    const wsId = String(args[0] || 'default');
    return getHrmsCache().getOrSet(`salary:payslipcfg:${wsId}`, () => getPayslipConfig(...args), 180);
  },
  updatePayslipConfig: invSalary(updatePayslipConfig),
};
