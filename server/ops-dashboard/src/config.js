import 'dotenv/config';
import crypto from 'node:crypto';

export const config = {
  port: Number(process.env.PORT || 3100),
  bindHost: process.env.BIND_HOST || '127.0.0.1',
  dbPath: process.env.OPS_DB_PATH || './data/ops.db',
  retentionDays: Number(process.env.OPS_RETENTION_DAYS || 14),

  // Auth & Sessions
  authUser: process.env.OPS_AUTH_USER || 'admin',
  authPass: process.env.OPS_AUTH_PASS || 'Admin@2026',
  sessionSecret:
    process.env.OPS_SESSION_SECRET ||
    crypto.createHash('sha256').update(process.env.OPS_AUTH_PASS || 'spit-ops-secret').digest('hex'),
  sessionTtlHours: Number(process.env.OPS_SESSION_TTL_HOURS || 12),

  // Upstream Collectors
  netdataUrl: (process.env.NETDATA_URL || 'http://127.0.0.1:19999').replace(/\/$/, ''),
  netdataIface: process.env.NETDATA_IFACE || 'enp0s31f6',
  dockerSocketPath: process.env.DOCKER_SOCKET_PATH || '/var/run/docker.sock',
  uptimeKumaMetricsUrl: process.env.UPTIME_KUMA_METRICS_URL || 'http://127.0.0.1:3001/metrics',
  uptimeKumaApiKey: process.env.UPTIME_KUMA_API_KEY || '',
  crowdsecLapiUrl: (process.env.CROWDSEC_LAPI_URL || 'http://127.0.0.1:8080').replace(/\/$/, ''),
  crowdsecApiKey: process.env.CROWDSEC_API_KEY || '',
  goaccessJsonPath: process.env.GOACCESS_JSON_PATH || '/data/goaccess/report.json',
  nginxMetricsLogPath: process.env.NGINX_METRICS_LOG_PATH || '/var/log/nginx/api-metrics.access.log',
  nginxAuthLogPath: process.env.NGINX_AUTH_LOG_PATH || '/var/log/nginx/auth-login.access.log',

  probeUrls: (
    process.env.PROBE_URLS ||
    'https://app.spspl.com,https://opms.spspl.com,https://users.spspl.com,https://plans.spspl.com,https://leads.spspl.com,https://expense.spspl.com,https://hrms.spspl.com,https://app.medicaent.in,https://opms.medicaent.in'
  )
    .split(',')
    .map((u) => u.trim())
    .filter(Boolean),

  // Alerting Channels
  gmailUser: process.env.GMAIL_USER || '',
  gmailAppPassword: (process.env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, ''),
  alertToEmail: process.env.ALERT_TO || '',
  alertWebhookUrl: process.env.ALERT_WEBHOOK_URL || '',
};
