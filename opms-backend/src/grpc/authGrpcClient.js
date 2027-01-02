const fs = require('fs');
const path = require('path');
const { AUTH_GRPC_ADDR } = require('../config/env');

let clientInstance = null;

function resolveProtoContracts() {
  const dockerPath = '/proto-contracts';
  if (fs.existsSync(dockerPath)) {
    return require(dockerPath);
  }
  return require(path.resolve(__dirname, '../../../proto-contracts'));
}

function getAuthGrpcClient() {
  if (!AUTH_GRPC_ADDR) return null;
  if (clientInstance) return clientInstance;
  const { createAuthGrpcClient } = resolveProtoContracts();
  clientInstance = createAuthGrpcClient(AUTH_GRPC_ADDR, { deadlineMs: 2000 });
  return clientInstance;
}

function fromProtoUser(u) {
  if (!u) return null;
  return {
    _id: String(u.id || ''),
    name: u.name || '',
    email: u.email || '',
    phone: u.phone || '',
    department: u.department || '',
    roles: Array.isArray(u.roles) ? u.roles : [],
    role_codes: Array.isArray(u.role_codes) ? u.role_codes : [],
    role_names: Array.isArray(u.role_names) ? u.role_names : [],
    portals: Array.isArray(u.portals) ? u.portals : [],
    is_active: u.is_active !== false,
  };
}

async function verifyTokenViaGrpc(token) {
  const client = getAuthGrpcClient();
  if (!client) return null;
  const resp = await client.verifyToken(token);
  return {
    valid: Boolean(resp && resp.valid),
    user: resp && resp.valid && resp.user ? fromProtoUser(resp.user) : null,
    error: resp?.error || '',
  };
}

module.exports = {
  getAuthGrpcClient,
  verifyTokenViaGrpc,
};
