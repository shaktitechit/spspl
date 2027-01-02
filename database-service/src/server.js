require('dotenv').config();
const express = require('express');
const registry = require('./registry');
const { getSyncStats } = require('./syncManager');
const { startDbGrpc } = require('./grpcServer');

const PORT = Number(process.env.PORT) || 7026;

const app = express();
app.use(express.json());

app.get('/health', (_req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'database-service',
    connections: registry.listConnections(),
    service_routes: registry.getServiceRoutes(),
    sync_queue: getSyncStats(),
  });
});

app.get('/connections', (_req, res) => {
  res.status(200).json({
    connections: registry.listConnections(),
    service_routes: registry.getServiceRoutes(),
    sync_queue: getSyncStats(),
  });
});

app.get('/ping/:connection', async (req, res) => {
  try {
    const { primary } = registry.resolveTarget(req.params.connection);
    const result = await primary.ping();
    res.status(result.ok ? 200 : 503).json(result);
  } catch (err) {
    res.status(404).json({ ok: false, error: err?.message || 'not_found' });
  }
});

async function start() {
  await registry.initAllConnections();
  app.listen(PORT, () => {
    console.log(`[database-service] HTTP server running on port ${PORT}`);
  });
  await startDbGrpc();
}

process.on('SIGTERM', async () => {
  await registry.closeAllConnections();
  process.exit(0);
});

start().catch((err) => {
  console.error('[database-service] Failed to start:', err);
  process.exit(1);
});
