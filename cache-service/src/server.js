require('dotenv').config();
const express = require('express');
const store = require('./redisStore');
const { startCacheGrpc } = require('./grpcServer');

const PORT = Number(process.env.PORT) || 7025;

const app = express();
app.use(express.json());

app.get('/health', (_req, res) => {
  const stats = store.getStats();
  res.status(200).json({ status: 'ok', service: 'cache-service', ...stats });
});

app.get('/stats', (_req, res) => {
  res.status(200).json(store.getStats());
});

app.post('/invalidate', async (req, res) => {
  const { namespace = 'default', prefix = '' } = req.body || {};
  const result = await store.cacheInvalidatePrefix(namespace, prefix);
  res.status(200).json(result);
});

async function start() {
  store.getClient();
  app.listen(PORT, () => {
    console.log(`[cache-service] HTTP server running on port ${PORT}`);
  });
  await startCacheGrpc();
}

start().catch((err) => {
  console.error('[cache-service] Failed to start:', err);
  process.exit(1);
});
