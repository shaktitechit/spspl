import 'dotenv/config';

export const config = {
  port: Number(process.env.PORT || 3100),
  bindHost: process.env.BIND_HOST || '127.0.0.1',
  authUser: process.env.OPS_AUTH_USER || '',
  authPass: process.env.OPS_AUTH_PASS || '',
  netdataUrl: (process.env.NETDATA_URL || 'http://127.0.0.1:19999').replace(/\/$/, ''),
  netdataIface: process.env.NETDATA_IFACE || 'enp0s31f6',
  uptimeKumaMetricsUrl: process.env.UPTIME_KUMA_METRICS_URL || 'http://127.0.0.1:3001/metrics',
  uptimeKumaApiKey: process.env.UPTIME_KUMA_API_KEY || '',
  crowdsecLapiUrl: (process.env.CROWDSEC_LAPI_URL || 'http://127.0.0.1:8080').replace(/\/$/, ''),
  crowdsecApiKey: process.env.CROWDSEC_API_KEY || '',
  goaccessJsonPath: process.env.GOACCESS_JSON_PATH || '/data/goaccess/report.json',
  nginxMetricsLogPath: process.env.NGINX_METRICS_LOG_PATH || '/var/log/nginx/api-metrics.access.log',
  probeUrls: (process.env.PROBE_URLS || '')
    .split(',')
    .map((u) => u.trim())
    .filter(Boolean),
};
