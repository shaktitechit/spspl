import fs from 'node:fs/promises';
import path from 'node:path';
import { config } from '../config.js';
import { db } from '../db.js';

async function walkFiles(dir, depth = 0, maxDepth = 2) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  let files = [];
  for (const ent of entries) {
    const full = path.join(dir, ent.name);
    if (ent.isFile()) {
      const st = await fs.stat(full);
      files.push({
        name: path.relative(config.backupDir, full),
        sizeBytes: st.size,
        mtimeMs: st.mtimeMs,
        modifiedAt: new Date(st.mtimeMs).toISOString(),
      });
    } else if (ent.isDirectory() && depth < maxDepth) {
      files = files.concat(await walkFiles(full, depth + 1, maxDepth));
    }
  }
  return files;
}

export async function collectBackupsAndForecast() {
  let backups = {
    status: 'unavailable',
    dir: config.backupDir,
    totalFiles: 0,
    totalSizeBytes: 0,
    latest: null,
    recent: [],
  };

  try {
    const files = await walkFiles(config.backupDir);
    files.sort((a, b) => b.mtimeMs - a.mtimeMs);
    const totalSizeBytes = files.reduce((s, f) => s + f.sizeBytes, 0);
    const latest = files[0] || null;
    const ageHours = latest ? Number(((Date.now() - latest.mtimeMs) / 3600000).toFixed(1)) : null;

    let health = 'missing';
    if (latest) {
      health = latest.sizeBytes === 0 ? 'empty' : ageHours > 26 ? 'stale' : 'healthy';
    }

    backups = {
      status: 'ok',
      health,
      dir: config.backupDir,
      totalFiles: files.length,
      totalSizeBytes,
      latest: latest ? { ...latest, ageHours } : null,
      recent: files.slice(0, 12),
    };
  } catch (err) {
    backups.error = err.code === 'ENOENT' ? `Backup directory not found: ${config.backupDir}` : err.message;
  }

  // Disk exhaustion linear forecast from 7-day SQLite rollups
  const since = Math.floor(Date.now() / 1000) - 7 * 86400;
  const rows = db
    .prepare('SELECT ts, disk_pct FROM metric_rollups WHERE ts >= ? AND disk_pct IS NOT NULL ORDER BY ts ASC')
    .all(since);

  let diskForecast = { status: 'insufficient_data', currentPct: null, slopePctPerDay: 0, daysUntil90Pct: null };
  if (rows.length >= 2) {
    const n = rows.length;
    const t0 = rows[0].ts;
    let sumX = 0;
    let sumY = 0;
    let sumXY = 0;
    let sumXX = 0;
    for (const r of rows) {
      const x = (r.ts - t0) / 86400; // days
      const y = r.disk_pct;
      sumX += x;
      sumY += y;
      sumXY += x * y;
      sumXX += x * x;
    }
    const denom = n * sumXX - sumX * sumX;
    const slope = denom > 0 ? (n * sumXY - sumX * sumY) / denom : 0;
    const currentPct = rows[n - 1].disk_pct;
    const daysUntil90Pct = slope > 0.01 && currentPct < 90 ? Math.round((90 - currentPct) / slope) : null;
    diskForecast = {
      status: 'ok',
      currentPct,
      slopePctPerDay: Number(slope.toFixed(3)),
      daysUntil90Pct,
    };
  }

  return { backups, diskForecast };
}
