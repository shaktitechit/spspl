import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';
import { db, hashPassword, verifyPassword, logAudit } from '../db.js';
import {
  clearSessionCookie,
  loginRateLimiter,
  requireAuth,
  requireRole,
  setSessionCookie,
} from '../middleware/auth.js';
import { collectAvailability } from '../collectors/availability.js';
import { collectSystemAndBandwidth } from '../collectors/netdata.js';
import { collectDockerContainers, getContainerLogs } from '../collectors/docker.js';
import { collectGeoTraffic } from '../collectors/goaccess.js';
import { collectNginxLatencyAndErrors } from '../collectors/nginxLogs.js';
import { collectCrowdSec, deleteCrowdSecDecisionByIp } from '../collectors/crowdsec.js';
import { collectDatabases } from '../collectors/databases.js';
import { collectBackupsAndForecast } from '../collectors/backups.js';
import { callHostAgent } from '../collectors/hostAgent.js';
import { collectFirewallStatus } from '../collectors/firewall.js';
import { createLogTailer } from '../services/logTailer.js';

export const apiRouter = express.Router();

// -------------------- Auth Routes --------------------
apiRouter.post('/auth/login', loginRateLimiter, (req, res) => {
  const { username, password } = req.body || {};
  const ip = req.ip || req.socket?.remoteAddress || 'unknown';
  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password required' });
  }
  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(String(username).trim());
  if (!user || !verifyPassword(String(password), user.password_hash)) {
    res.locals.recordFailedLogin?.();
    logAudit(username, 'LOGIN_FAILED', null, null, ip);
    return res.status(401).json({ error: 'Invalid credentials' });
  }
  res.locals.clearFailedLogin?.();
  db.prepare("UPDATE users SET last_login_at = datetime('now') WHERE id = ?").run(user.id);
  setSessionCookie(res, user);
  logAudit(user.username, 'LOGIN_SUCCESS', null, null, ip);
  return res.json({ user: { id: user.id, username: user.username, role: user.role } });
});

apiRouter.post('/auth/logout', (req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

apiRouter.get('/auth/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

apiRouter.post('/auth/change-password', requireAuth, (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!currentPassword || !newPassword || String(newPassword).length < 8) {
    return res.status(400).json({ error: 'New password must be at least 8 characters' });
  }
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!verifyPassword(String(currentPassword), user.password_hash)) {
    return res.status(401).json({ error: 'Current password is incorrect' });
  }
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(String(newPassword)), user.id);
  logAudit(req.user.username, 'PASSWORD_CHANGED', req.user.username, null, req.ip);
  return res.json({ ok: true });
});

// -------------------- Protected Telemetry Routes --------------------
apiRouter.use(requireAuth);

apiRouter.get('/overview', async (req, res) => {
  const range = String(req.query.range || '15m');
  const [availability, system, docker, traffic, security, latency, host] = await Promise.all([
    collectAvailability(),
    collectSystemAndBandwidth(range),
    collectDockerContainers(),
    collectGeoTraffic(),
    collectCrowdSec(),
    collectNginxLatencyAndErrors(),
    callHostAgent('/host/metrics'),
  ]);
  const openIncidents = db.prepare("SELECT COUNT(*) AS c FROM incidents WHERE status != 'resolved'").get().c;
  const since24h = Math.floor(Date.now() / 1000) - 24 * 3600;
  const rollups = db
    .prepare('SELECT ts, cpu_pct, ram_pct, rx_mbps, tx_mbps, p95_ms, err_5xx, active_bans FROM metric_rollups WHERE ts >= ? ORDER BY ts ASC')
    .all(since24h);

  // Compute aggregated infrastructure health score (0-100)
  let healthScore = 100;
  if (system.cpuUsedPct > 85) healthScore -= 15;
  if (system.ramUsedPct > 90) healthScore -= 15;
  if (system.diskUsedPct > 85) healthScore -= 15;
  if (availability.summary?.down > 0) healthScore -= Math.min(30, availability.summary.down * 10);
  if (openIncidents > 0) healthScore -= Math.min(20, openIncidents * 5);
  healthScore = Math.max(0, healthScore);

  res.json({
    ts: new Date().toISOString(),
    range,
    healthScore,
    openIncidents,
    availability,
    system,
    host: host.status === 'ok' ? host : null,
    docker,
    traffic,
    security,
    latency,
    rollups,
  });
});

apiRouter.get('/rollups', (req, res) => {
  const hours = Math.min(168, Math.max(1, Number(req.query.hours || 24)));
  const since = Math.floor(Date.now() / 1000) - hours * 3600;
  const rows = db.prepare('SELECT * FROM metric_rollups WHERE ts >= ? ORDER BY ts ASC').all(since);
  res.json({ hours, rows });
});

apiRouter.get('/services', async (_req, res) => {
  const [availability, docker] = await Promise.all([collectAvailability(), collectDockerContainers()]);
  res.json({ availability, docker });
});

apiRouter.get('/services/containers/:id/logs', async (req, res) => {
  try {
    const logs = await getContainerLogs(req.params.id, req.query.tail || 120);
    res.json({ id: req.params.id, logs });
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

apiRouter.get('/traffic', async (_req, res) => {
  const [geo, nginx] = await Promise.all([collectGeoTraffic(), collectNginxLatencyAndErrors()]);
  res.json({
    ...geo,
    methodCounts: nginx.methodCounts || {},
    topSourceIps: nginx.topSourceIps || [],
    topEndpoints: nginx.topEndpoints || [],
    statusCounts: nginx.statusCounts || {},
  });
});

apiRouter.get('/stream/traffic', (req, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  });
  res.write(': connected\n\n');

  let tickReqs = 0;
  let tickErrs = 0;
  let tickBytes = 0;

  const stopTail = createLogTailer(config.nginxMetricsLogPath, {
    initialMaxLines: 30,
    intervalMs: 1000,
    onLines: (lines, isInitial) => {
      const events = [];
      for (const line of lines) {
        try {
          const e = JSON.parse(line);
          const s = Number(e.status || 0);
          const b = Number(e.bytes_sent || 0);
          if (!isInitial) {
            tickReqs++;
            if (s >= 400) tickErrs++;
            tickBytes += b;
          }
          events.push({
            ts: e.ts,
            ip: e.remote_addr || '',
            host: e.host || '',
            method: e.method || 'GET',
            uri: e.uri || '/',
            status: s,
            bytes: b,
            ms: Number((Number(e.request_time || 0) * 1000).toFixed(1)),
          });
        } catch {
          // ignore malformed line
        }
      }
      if (events.length > 0) {
        res.write(`event: entries\ndata: ${JSON.stringify({ isInitial, events })}\n\n`);
      }
    },
    onError: (err) => {
      res.write(`event: stream_error\ndata: ${JSON.stringify({ error: err.message })}\n\n`);
    },
  });

  const statsTimer = setInterval(() => {
    res.write(`event: stats\ndata: ${JSON.stringify({ rps: tickReqs, eps: tickErrs, bps: tickBytes })}\n\n`);
    tickReqs = 0;
    tickErrs = 0;
    tickBytes = 0;
  }, 1000);

  req.on('close', () => {
    clearInterval(statsTimer);
    stopTail();
  });
});

function parseNginxErrorLine(line) {
  const m = line.match(/^(\d{4}\/\d{2}\/\d{2}\s+\d{2}:\d{2}:\d{2})\s+\[(\w+)\]\s+(\d+#\d+):\s+(.*)$/);
  if (!m) return { ts: '', level: 'info', pid: '', message: line, raw: line };
  return { ts: m[1], level: m[2].toLowerCase(), pid: m[3], message: m[4], raw: line };
}

apiRouter.get('/stream/errors', (req, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  });
  res.write(': connected\n\n');

  const stopTail = createLogTailer(config.nginxErrorLogPath, {
    initialMaxLines: 40,
    intervalMs: 1000,
    onLines: (lines, isInitial) => {
      const entries = lines.map(parseNginxErrorLine);
      if (entries.length > 0) {
        res.write(`event: entries\ndata: ${JSON.stringify({ isInitial, entries })}\n\n`);
      }
    },
    onError: (err) => {
      res.write(`event: stream_error\ndata: ${JSON.stringify({ error: err.message })}\n\n`);
    },
  });

  const pingTimer = setInterval(() => {
    res.write(': ping\n\n');
  }, 15000);

  req.on('close', () => {
    clearInterval(pingTimer);
    stopTail();
  });
});

apiRouter.get('/firewall', async (_req, res) => {
  res.json(await collectFirewallStatus());
});

apiRouter.post('/firewall/allow', requireRole('admin'), async (req, res) => {
  const r = await callHostAgent('/firewall/allow', { method: 'POST', body: req.body || {} });
  if (!r.ok) return res.status(r.httpStatus || 502).json({ error: r.error || r.stderr || 'Failed' });
  logAudit(req.user.username, 'FIREWALL_ALLOW', req.body?.ip, req.body, req.ip);
  res.json(r);
});

apiRouter.post('/firewall/deny', requireRole('admin'), async (req, res) => {
  const r = await callHostAgent('/firewall/deny', { method: 'POST', body: req.body || {} });
  if (!r.ok) return res.status(r.httpStatus || 502).json({ error: r.error || r.stderr || 'Failed' });
  logAudit(req.user.username, 'FIREWALL_DENY', req.body?.ip, req.body, req.ip);
  res.json(r);
});

apiRouter.post('/firewall/backup', requireRole('admin'), async (req, res) => {
  const r = await callHostAgent('/firewall/backup', { method: 'POST', body: {} });
  if (!r.ok) return res.status(r.httpStatus || 502).json({ error: r.error || r.stderr || 'Backup failed' });
  logAudit(req.user.username, 'FIREWALL_BACKUP', 'spit', r.stdout, req.ip);
  res.json(r);
});

apiRouter.get('/apm', async (req, res) => {
  const { host, status, q } = req.query;
  res.json(await collectNginxLatencyAndErrors({ host, status, q }));
});

apiRouter.get('/security', async (_req, res) => {
  res.json(await collectCrowdSec());
});

apiRouter.get('/databases', async (_req, res) => {
  const [dbs, bf] = await Promise.all([collectDatabases(), collectBackupsAndForecast()]);
  res.json({ ...dbs, ...bf });
});

apiRouter.get('/databases/backups/download', requireRole('admin'), (req, res) => {
  const rel = String(req.query.file || '').trim();
  if (!rel) return res.status(400).json({ error: 'Missing file parameter' });

  try {
    const baseDir = fs.realpathSync(path.resolve(config.backupDir));
    const target = fs.realpathSync(path.resolve(baseDir, rel));
    if (!target.startsWith(baseDir + path.sep)) {
      return res.status(400).json({ error: 'Invalid backup path' });
    }
    if (!fs.statSync(target).isFile()) {
      return res.status(404).json({ error: 'Backup file not found' });
    }
    logAudit(req.user.username, 'BACKUP_DOWNLOAD', rel, null, req.ip);
    return res.download(target, path.basename(target));
  } catch (err) {
    return res.status(404).json({ error: 'Backup file not found' });
  }
});

apiRouter.post('/security/decisions', requireRole('admin'), async (req, res) => {
  const r = await callHostAgent('/crowdsec/ban', { method: 'POST', body: req.body || {} });
  if (!r.ok) return res.status(r.httpStatus || 502).json({ error: r.error || r.stderr || 'Ban failed' });
  logAudit(req.user.username, 'CROWDSEC_BAN', req.body?.ip, req.body, req.ip);
  res.json(r);
});

apiRouter.delete('/security/decisions/:ip', requireRole('admin'), async (req, res) => {
  try {
    const ip = req.params.ip;
    const result = await deleteCrowdSecDecisionByIp(ip);
    logAudit(req.user.username, 'CROWDSEC_UNBAN', ip, result, req.ip);
    res.json({ ok: true, ip, result });
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

// -------------------- Alerts & Incidents --------------------
apiRouter.get('/alerts', (_req, res) => {
  const rules = db.prepare('SELECT * FROM alert_rules ORDER BY id ASC').all();
  const incidents = db.prepare('SELECT * FROM incidents ORDER BY id DESC LIMIT 100').all();
  res.json({ rules, incidents });
});

apiRouter.post('/alerts/rules', requireRole('admin'), (req, res) => {
  const { name, metric, operator, threshold, cooldown_minutes } = req.body || {};
  if (!name || !metric || !operator || threshold == null) {
    return res.status(400).json({ error: 'Missing required rule fields' });
  }
  const info = db
    .prepare(
      'INSERT INTO alert_rules (name, metric, operator, threshold, cooldown_minutes, enabled) VALUES (?, ?, ?, ?, ?, 1)'
    )
    .run(name, metric, operator, Number(threshold), Number(cooldown_minutes || 15));
  logAudit(req.user.username, 'ALERT_RULE_CREATED', name, req.body, req.ip);
  return res.status(201).json({ id: info.lastInsertRowid });
});

apiRouter.patch('/alerts/rules/:id', requireRole('admin'), (req, res) => {
  const { enabled, threshold } = req.body || {};
  const existing = db.prepare('SELECT * FROM alert_rules WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Rule not found' });
  db.prepare('UPDATE alert_rules SET enabled = ?, threshold = ? WHERE id = ?').run(
    enabled != null ? (enabled ? 1 : 0) : existing.enabled,
    threshold != null ? Number(threshold) : existing.threshold,
    existing.id
  );
  logAudit(req.user.username, 'ALERT_RULE_UPDATED', existing.name, req.body, req.ip);
  return res.json({ ok: true });
});

apiRouter.post('/alerts/incidents/:id/ack', requireRole('admin'), (req, res) => {
  db.prepare(
    "UPDATE incidents SET status = 'acknowledged', acknowledged_at = datetime('now'), acknowledged_by = ? WHERE id = ?"
  ).run(req.user.username, req.params.id);
  logAudit(req.user.username, 'INCIDENT_ACK', String(req.params.id), null, req.ip);
  res.json({ ok: true });
});

apiRouter.post('/alerts/incidents/:id/resolve', requireRole('admin'), (req, res) => {
  db.prepare("UPDATE incidents SET status = 'resolved', resolved_at = datetime('now') WHERE id = ?").run(req.params.id);
  logAudit(req.user.username, 'INCIDENT_RESOLVE', String(req.params.id), null, req.ip);
  res.json({ ok: true });
});

// -------------------- Audit & Users (Admin) --------------------
apiRouter.get('/audit', requireRole('admin'), (_req, res) => {
  const logs = db.prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 200').all();
  res.json({ logs });
});

apiRouter.get('/users', requireRole('admin'), (_req, res) => {
  const users = db.prepare('SELECT id, username, role, created_at, last_login_at FROM users ORDER BY id ASC').all();
  res.json({ users });
});

apiRouter.post('/users', requireRole('admin'), (req, res) => {
  const { username, password, role } = req.body || {};
  if (!username || !password || String(password).length < 8) {
    return res.status(400).json({ error: 'Username and password (8+ chars) required' });
  }
  const safeRole = role === 'admin' ? 'admin' : 'viewer';
  try {
    const info = db
      .prepare('INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)')
      .run(String(username).trim(), hashPassword(String(password)), safeRole);
    logAudit(req.user.username, 'USER_CREATED', username, { role: safeRole }, req.ip);
    return res.status(201).json({ id: info.lastInsertRowid });
  } catch {
    return res.status(409).json({ error: 'Username already exists' });
  }
});

apiRouter.delete('/users/:id', requireRole('admin'), (req, res) => {
  if (Number(req.params.id) === req.user.id) {
    return res.status(400).json({ error: 'Cannot delete your own account' });
  }
  db.prepare('DELETE FROM users WHERE id = ?').run(req.params.id);
  logAudit(req.user.username, 'USER_DELETED', String(req.params.id), null, req.ip);
  return res.json({ ok: true });
});
