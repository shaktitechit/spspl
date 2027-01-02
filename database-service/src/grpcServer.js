const fs = require('fs');
const path = require('path');
const registry = require('./registry');
const { enqueueSync } = require('./syncManager');

const GRPC_PORT = Number(process.env.GRPC_PORT) || 50064;

function resolveProtoContracts() {
  const dockerPath = '/proto-contracts';
  return require(
    fs.existsSync(dockerPath) ? dockerPath : path.resolve(__dirname, '../../proto-contracts')
  );
}

function requireMethod(adapter, methodName) {
  if (typeof adapter[methodName] !== 'function') {
    throw new Error(`Operation "${methodName}" is not supported for engine "${adapter.engine}"`);
  }
}

async function readWithFailover(connectionName, methodName, req) {
  const { primary, backup } = registry.resolveTarget(connectionName);
  requireMethod(primary, methodName);
  try {
    return await primary[methodName](req);
  } catch (primaryErr) {
    if (backup && typeof backup[methodName] === 'function' && backup.engine === primary.engine) {
      console.warn(
        `[database-service] Primary "${primary.name}" failed on ${methodName}; failing over to "${backup.name}": ${primaryErr?.message}`
      );
      return backup[methodName](req);
    }
    throw primaryErr;
  }
}

async function writeAndSync(connectionName, methodName, req) {
  const { primary, backup } = registry.resolveTarget(connectionName);
  requireMethod(primary, methodName);
  const result = await primary[methodName](req);
  enqueueSync(primary, backup, methodName, req, result);
  return result;
}

async function startDbGrpc() {
  const { startDbGrpcServer } = resolveProtoContracts();
  const { server, port } = await startDbGrpcServer({
    port: GRPC_PORT,
    handlers: {
      listConnections: async () => ({ connections: registry.listConnections() }),
      ping: async ({ connection }) => {
        try {
          const { primary } = registry.resolveTarget(connection);
          return await primary.ping();
        } catch (err) {
          return { ok: false, latency_ms: 0, error: err?.message || 'ping_failed' };
        }
      },
      findOne: (req) => readWithFailover(req.connection, 'findOne', req),
      findMany: (req) => readWithFailover(req.connection, 'findMany', req),
      aggregate: (req) => readWithFailover(req.connection, 'aggregate', req),
      querySql: (req) => readWithFailover(req.connection, 'querySql', req),
      insertOne: (req) => writeAndSync(req.connection, 'insertOne', req),
      updateOne: (req) => writeAndSync(req.connection, 'updateOne', req),
      deleteOne: (req) => writeAndSync(req.connection, 'deleteOne', req),
      execSql: (req) => writeAndSync(req.connection, 'execSql', req),
      runTransaction: (req) => writeAndSync(req.connection, 'runTransaction', req),
    },
  });
  console.log(`[database-service] gRPC server running on port ${port}`);
  return server;
}

module.exports = { startDbGrpc };
