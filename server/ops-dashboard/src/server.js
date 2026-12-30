import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { config } from './config.js';
import { collectAvailability } from './collectors/availability.js';
import { collectSystemAndBandwidth } from './collectors/netdata.js';
import { collectGeoTraffic } from './collectors/goaccess.js';
import { collectCrowdSec } from './collectors/crowdsec.js';
import { collectNginxLatencyAndErrors } from './collectors/nginxLogs.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();

// Optional Basic Auth middleware
app.use((req, res, next) => {
  if (req.path === '/health' || !config.authUser || !config.authPass) return next();
  const header = req.headers.authorization || '';
  if (header.startsWith('Basic ')) {
    const decoded = Buffer.from(header.slice(6), 'base64').toString('utf8');
    const [user, ...rest] = decoded.split(':');
    if (user === config.authUser && rest.join(':') === config.authPass) {
      return next();
    }
  }
  res.setHeader('WWW-Authenticate', 'Basic realm="spit Ops Dashboard"');
  return res.status(401).send('Authentication required');
});

app.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'spit-ops-dashboard', ts: new Date().toISOString() });
});

app.get('/api/overview', async (_req, res) => {
  const [availability, system, traffic, security, latency] = await Promise.all([
    collectAvailability(),
    collectSystemAndBandwidth(),
    collectGeoTraffic(),
    collectCrowdSec(),
    collectNginxLatencyAndErrors(),
  ]);
  res.json({
    ts: new Date().toISOString(),
    availability,
    system,
    traffic,
    security,
    latency,
  });
});

app.get('/api/availability', async (_req, res) => res.json(await collectAvailability()));
app.get('/api/system', async (_req, res) => res.json(await collectSystemAndBandwidth()));
app.get('/api/traffic', async (_req, res) => res.json(await collectGeoTraffic()));
app.get('/api/security', async (_req, res) => res.json(await collectCrowdSec()));
app.get('/api/latency', async (_req, res) => res.json(await collectNginxLatencyAndErrors()));

app.use(express.static(path.join(__dirname, '..', 'public')));

app.listen(config.port, config.bindHost, () => {
  console.log(`spit-ops-dashboard listening on http://${config.bindHost}:${config.port}`);
});
