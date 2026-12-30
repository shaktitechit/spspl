import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import Database from 'better-sqlite3';
import { config } from './config.js';

const dbDir = path.dirname(path.resolve(config.dbPath));
fs.mkdirSync(dbDir, { recursive: true });

export const db = new Database(path.resolve(config.dbPath));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  const [salt, keyHex] = String(storedHash || '').split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function initDb() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('admin', 'viewer')) DEFAULT 'viewer',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      last_login_at TEXT
    );

    CREATE TABLE IF NOT EXISTS metric_rollups (
      ts INTEGER NOT NULL,
      cpu_pct REAL,
      ram_pct REAL,
      disk_pct REAL,
      rx_mbps REAL,
      tx_mbps REAL,
      p95_ms REAL,
      err_5xx INTEGER DEFAULT 0,
      active_bans INTEGER DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_rollups_ts ON metric_rollups(ts);

    CREATE TABLE IF NOT EXISTS alert_rules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      metric TEXT NOT NULL,
      operator TEXT NOT NULL CHECK(operator IN ('>', '>=', '<', '<=')),
      threshold REAL NOT NULL,
      cooldown_minutes INTEGER NOT NULL DEFAULT 15,
      enabled INTEGER NOT NULL DEFAULT 1,
      last_triggered_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS incidents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      rule_id INTEGER REFERENCES alert_rules(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      severity TEXT NOT NULL CHECK(severity IN ('critical', 'warning', 'info')) DEFAULT 'warning',
      status TEXT NOT NULL CHECK(status IN ('open', 'acknowledged', 'resolved')) DEFAULT 'open',
      metric_value REAL,
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      acknowledged_at TEXT,
      acknowledged_by TEXT,
      resolved_at TEXT
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor TEXT NOT NULL,
      action TEXT NOT NULL,
      target TEXT,
      details TEXT,
      ip TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // Seed initial admin user if users table is empty
  const userCount = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
  if (userCount === 0) {
    db.prepare('INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)').run(
      config.authUser,
      hashPassword(config.authPass),
      'admin'
    );
  }

  // Seed default alert rules if empty
  const ruleCount = db.prepare('SELECT COUNT(*) AS c FROM alert_rules').get().c;
  if (ruleCount === 0) {
    const insertRule = db.prepare(
      'INSERT INTO alert_rules (name, metric, operator, threshold, cooldown_minutes, enabled) VALUES (?, ?, ?, ?, ?, 1)'
    );
    insertRule.run('High CPU Usage', 'cpu_pct', '>', 85, 15);
    insertRule.run('High Memory Usage', 'ram_pct', '>', 90, 15);
    insertRule.run('Low Disk Space', 'disk_pct', '>', 85, 60);
    insertRule.run('5xx Error Spike', 'err_5xx', '>', 10, 10);
    insertRule.run('High P95 Latency (ms)', 'p95_ms', '>', 2000, 15);
    insertRule.run('CrowdSec Active Ban Spike', 'active_bans', '>', 20, 30);
  }
}

export function logAudit(actor, action, target = null, details = null, ip = null) {
  try {
    db.prepare('INSERT INTO audit_logs (actor, action, target, details, ip) VALUES (?, ?, ?, ?, ?)').run(
      actor || 'system',
      action,
      target,
      details ? (typeof details === 'string' ? details : JSON.stringify(details)) : null,
      ip
    );
  } catch {
    // Non-fatal
  }
}

export function pruneOldRollups() {
  const cutoff = Math.floor(Date.now() / 1000) - config.retentionDays * 86400;
  db.prepare('DELETE FROM metric_rollups WHERE ts < ?').run(cutoff);
}
