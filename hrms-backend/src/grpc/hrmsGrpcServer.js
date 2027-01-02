const fs = require('fs');
const path = require('path');
const Employee = require('../models/Employee.model');
const { getEligibility } = require('../modules/employeeAttendance/employeeAttendance.service');
const { logger } = require('../utils/logger');

const GRPC_PORT = Number(process.env.GRPC_PORT) || 50063;

function resolveProtoContracts() {
  const dockerPath = '/proto-contracts';
  return require(
    fs.existsSync(dockerPath) ? dockerPath : path.resolve(__dirname, '../../../proto-contracts')
  );
}

async function checkEligibilityHandler({ user_id }) {
  if (!user_id) {
    return { eligible: false, reason: 'user_id is required', workspace_id: '', employee_id: '' };
  }
  try {
    const res = await getEligibility({ _id: String(user_id) });
    return {
      eligible: Boolean(res?.eligible),
      reason: String(res?.reason || ''),
      workspace_id: res?.workspace?._id ? String(res.workspace._id) : '',
      employee_id: res?.employee?._id ? String(res.employee._id) : '',
    };
  } catch (err) {
    return {
      eligible: false,
      reason: err?.message || 'eligibility_check_failed',
      workspace_id: '',
      employee_id: '',
    };
  }
}

async function getEmployeeByUserIdHandler({ user_id }) {
  if (!user_id) return { found: false, employee_json: '' };
  const emp = await Employee.findOne({
    $or: [{ authUserId: String(user_id) }, { userId: String(user_id) }],
  }).lean();
  if (!emp) return { found: false, employee_json: '' };
  return { found: true, employee_json: JSON.stringify(emp) };
}

async function startHrmsGrpc() {
  const { startHrmsGrpcServer } = resolveProtoContracts();
  const { server, port } = await startHrmsGrpcServer({
    port: GRPC_PORT,
    handlers: {
      checkEligibility: checkEligibilityHandler,
      getEmployeeByUserId: getEmployeeByUserIdHandler,
    },
  });
  logger.info(`hrms-backend gRPC listening on port ${port}`);
  return server;
}

module.exports = { startHrmsGrpc };
