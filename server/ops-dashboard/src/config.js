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
  crowdsecMachineId: process.env.CROWDSEC_MACHINE_ID || '',
  crowdsecMachinePassword: process.env.CROWDSEC_MACHINE_PASSWORD || '',
  goaccessJsonPath: process.env.GOACCESS_JSON_PATH || '/data/goaccess/report.json',
  nginxMetricsLogPath: process.env.NGINX_METRICS_LOG_PATH || '/var/log/nginx/api-metrics.access.log',
  nginxErrorLogPath: process.env.NGINX_ERROR_LOG_PATH || '/var/log/nginx/error.log',
  nginxAuthLogPath: process.env.NGINX_AUTH_LOG_PATH || '/var/log/nginx/auth-login.access.log',

  probeUrls: (
    process.env.PROBE_URLS ||
    [
      'https://app.spspl.com',
      'https://opms.spspl.com',
      'https://users.spspl.com',
      'https://plans.spspl.com',
      'https://leads.spspl.com',
      'https://expense.spspl.com',
      'https://hrms.spspl.com',
      'https://api-opms.spspl.com',
      'https://auth.spspl.com',
      'https://api-products.spspl.com',
      'https://api-parties.spspl.com',
      'https://api-plans.spspl.com',
      'https://api-leads.spspl.com',
      'https://api-message.spspl.com',
      'https://api-notification.spspl.com',
      'https://api-expense.spspl.com',
      'https://api-hrms.spspl.com',
      'https://api-email.spspl.com',
      'https://app.medicaent.in',
      'https://opms.medicaent.in',
      'https://users.medicaent.in',
      'https://plans.medicaent.in',
      'https://leads.medicaent.in',
      'https://expense.medicaent.in',
      'https://hrms.medicaent.in',
      'https://api.medicaent.in',
      'https://auth.medicaent.in',
      'https://api-products.medicaent.in',
      'https://api-parties.medicaent.in',
      'https://api-plans.medicaent.in',
      'https://api-leads.medicaent.in',
      'https://api-expense.medicaent.in',
      'https://api-hrms.medicaent.in',
      'https://api-email.medicaent.in',
    ].join(',')
  )
    .split(',')
    .map((u) => u.trim())
    .filter(Boolean),

  // Alerting Channels
  gmailUser: process.env.GMAIL_USER || '',
  gmailAppPassword: (process.env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, ''),
  alertToEmail: process.env.ALERT_TO || '',
  alertWebhookUrl: process.env.ALERT_WEBHOOK_URL || '',

  // v3.1 Databases & Backups
  mongoUri: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017',
  redisProdHost: process.env.REDIS_PROD_HOST || '127.0.0.1',
  redisProdPort: Number(process.env.REDIS_PROD_PORT || 7014),
  redisProdPassword: process.env.REDIS_PROD_PASSWORD || '',
  redisDevHost: process.env.REDIS_DEV_HOST || '127.0.0.1',
  redisDevPort: Number(process.env.REDIS_DEV_PORT || 5014),
  redisDevPassword: process.env.REDIS_DEV_PASSWORD || '',
  cacheServiceUrl: (process.env.CACHE_SERVICE_URL || 'http://127.0.0.1:7025').replace(/\/$/, ''),
  databaseServiceUrl: (process.env.DATABASE_SERVICE_URL || 'http://127.0.0.1:7026').replace(/\/$/, ''),
  backupDir: process.env.BACKUP_DIR || '/opt/backups/mongodb',

  // V2.1 Host Agent (allowlisted localhost helper)
  hostAgentUrl: (process.env.HOST_AGENT_URL || 'http://127.0.0.1:9110').replace(/\/$/, ''),
  hostAgentToken: process.env.HOST_AGENT_TOKEN || '',
  probeTargetHost: process.env.PROBE_TARGET_HOST || '',
};
