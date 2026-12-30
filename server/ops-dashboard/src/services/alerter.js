import nodemailer from 'nodemailer';
import { config } from '../config.js';
import { db, pruneOldRollups } from '../db.js';
import { collectSystemAndBandwidth } from '../collectors/netdata.js';
import { collectNginxLatencyAndErrors } from '../collectors/nginxLogs.js';
import { collectCrowdSec } from '../collectors/crowdsec.js';

let mailer = null;
if (config.gmailUser && config.gmailAppPassword) {
  mailer = nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: { user: config.gmailUser, pass: config.gmailAppPassword },
  });
}

async function sendAlertNotification(subject, body) {
  if (mailer && config.alertToEmail) {
    try {
      await mailer.sendMail({
        from: `spit Ops <${config.gmailUser}>`,
        to: config.alertToEmail,
        subject,
        text: body,
      });
    } catch (err) {
      console.error('Alert email failed:', err.message);
    }
  }
  if (config.alertWebhookUrl) {
    try {
      await fetch(config.alertWebhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: `${subject}\n${body}` }),
      });
    } catch (err) {
      console.error('Alert webhook failed:', err.message);
    }
  }
}

function compare(val, op, threshold) {
  if (val == null || Number.isNaN(val)) return false;
  if (op === '>') return val > threshold;
  if (op === '>=') return val >= threshold;
  if (op === '<') return val < threshold;
  if (op === '<=') return val <= threshold;
  return false;
}

export async function runRollupAndAlertTick() {
  try {
    const [sys, lat, sec] = await Promise.all([
      collectSystemAndBandwidth('5m'),
      collectNginxLatencyAndErrors(),
      collectCrowdSec(),
    ]);

    const nowSec = Math.floor(Date.now() / 1000);
    const metrics = {
      cpu_pct: sys.cpuUsedPct,
      ram_pct: sys.ramUsedPct,
      disk_pct: sys.diskUsedPct,
      rx_mbps: sys.bandwidth?.rxMbps ?? null,
      tx_mbps: sys.bandwidth?.txMbps ?? null,
      p95_ms: lat.status === 'ok' ? lat.latencyMs.p95 : null,
      err_5xx: lat.status === 'ok' ? lat.statusCounts['5xx'] : 0,
      active_bans: sec.activeBanCount || 0,
    };

    db.prepare(
      `INSERT INTO metric_rollups (ts, cpu_pct, ram_pct, disk_pct, rx_mbps, tx_mbps, p95_ms, err_5xx, active_bans)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      nowSec,
      metrics.cpu_pct,
      metrics.ram_pct,
      metrics.disk_pct,
      metrics.rx_mbps,
      metrics.tx_mbps,
      metrics.p95_ms,
      metrics.err_5xx,
      metrics.active_bans
    );

    const rules = db.prepare('SELECT * FROM alert_rules WHERE enabled = 1').all();
    for (const rule of rules) {
      const val = metrics[rule.metric];
      const breached = compare(val, rule.operator, rule.threshold);
      const openIncident = db
        .prepare("SELECT * FROM incidents WHERE rule_id = ? AND status != 'resolved' ORDER BY id DESC LIMIT 1")
        .get(rule.id);

      if (breached) {
        const cooldownSec = (rule.cooldown_minutes || 15) * 60;
        const canNotify = !rule.last_triggered_at || nowSec - rule.last_triggered_at >= cooldownSec;
        if (!openIncident) {
          db.prepare(
            "INSERT INTO incidents (rule_id, title, severity, status, metric_value) VALUES (?, ?, 'critical', 'open', ?)"
          ).run(rule.id, `${rule.name} (${val} ${rule.operator} ${rule.threshold})`, val);
        }
        if (canNotify) {
          db.prepare('UPDATE alert_rules SET last_triggered_at = ? WHERE id = ?').run(nowSec, rule.id);
          await sendAlertNotification(
            `[spit ALERT] ${rule.name}`,
            `Rule: ${rule.metric} ${rule.operator} ${rule.threshold}\nCurrent value: ${val}\nTime: ${new Date().toISOString()}`
          );
        }
      } else if (openIncident) {
        db.prepare("UPDATE incidents SET status = 'resolved', resolved_at = datetime('now') WHERE id = ?").run(
          openIncident.id
        );
      }
    }

    pruneOldRollups();
  } catch (err) {
    console.error('Rollup/alert tick error:', err.message);
  }
}

export function startBackgroundWorker() {
  // Run initial tick after 5s, then every 60s
  setTimeout(runRollupAndAlertTick, 5000);
  setInterval(runRollupAndAlertTick, 60000);
}
