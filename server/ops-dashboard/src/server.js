import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cookieParser from 'cookie-parser';
import { config } from './config.js';
import { initDb } from './db.js';
import { requireAuth } from './middleware/auth.js';
import { apiRouter } from './routes/api.js';
import { startBackgroundWorker } from './services/alerter.js';
import { collectSystemAndBandwidth } from './collectors/netdata.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
initDb();
startBackgroundWorker();

const app = express();
app.set('trust proxy', true);
app.use(express.json());
app.use(cookieParser());

app.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'spit-ops-dashboard', version: '2.0.0', ts: new Date().toISOString() });
});

// SSE Live Stream for authenticated UI clients
app.get('/api/stream', requireAuth, (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  let closed = false;
  const sendTick = async () => {
    if (closed) return;
    try {
      const sys = await collectSystemAndBandwidth('5m');
      res.write(`data: ${JSON.stringify({ ts: new Date().toISOString(), system: sys })}\n\n`);
    } catch {
      // Ignore transient tick errors
    }
  };

  sendTick();
  const interval = setInterval(sendTick, 5000);
  req.on('close', () => {
    closed = true;
    clearInterval(interval);
  });
});

app.use('/api', apiRouter);

// Serve React Vite build if present, otherwise fallback to legacy public/
const clientDist = path.join(__dirname, '..', 'client', 'dist');
const staticDir = fs.existsSync(clientDist) ? clientDist : path.join(__dirname, '..', 'public');
app.use(express.static(staticDir));

app.get('*', (_req, res) => {
  res.sendFile(path.join(staticDir, 'index.html'));
});

app.listen(config.port, config.bindHost, () => {
  console.log(`spit-ops-dashboard v2 listening on http://${config.bindHost}:${config.port}`);
});
