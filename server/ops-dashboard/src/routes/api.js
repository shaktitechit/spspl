import express from 'express';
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
  const [availability, system, docker, traffic, security, latency] = await Promise.all([
    collectAvailability(),
    collectSystemAndBandwidth(range),
    collectDockerContainers(),
    collectGeoTraffic(),
    collectCrowdSec(),
    collectNginxLatencyAndErrors(),
  ]);
  const openIncidents = db.prepare("SELECT COUNT(*) AS c FROM incidents WHERE status != 'resolved'").get().c;
  res.json({
    ts: new Date().toISOString(),
    range,
    openIncidents,
    availability,
    system,
    docker,
    traffic,
    security,
    latency,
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
  res.json(await collectGeoTraffic());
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
