import { config } from '../config.js';
import { callHostAgent } from './hostAgent.js';

function classifyScenario(scenario = '') {
  const s = scenario.toLowerCase();
  if (s.includes('brute') || s.includes('ssh')) return 'Brute Force';
  if (s.includes('cve') || s.includes('exploit') || s.includes('sqli') || s.includes('xss')) return 'CVE / Exploit';
  if (s.includes('probing') || s.includes('crawl') || s.includes('scan') || s.includes('sensitive')) return 'HTTP Probing';
  return 'Other';
}

function summarizeAlerts(recentAlerts = []) {
  const ipMap = new Map();
  const catMap = new Map();
  const geoMap = new Map();

  for (const a of recentAlerts) {
    if (a.sourceIp) {
      const cur = ipMap.get(a.sourceIp) || { ip: a.sourceIp, country: a.country || '', alerts: 0, events: 0 };
      cur.alerts++;
      cur.events += Number(a.eventsCount || 0);
      ipMap.set(a.sourceIp, cur);
    }
    const cat = classifyScenario(a.scenario);
    catMap.set(cat, (catMap.get(cat) || 0) + 1);
    const cn = a.country || 'Unknown';
    geoMap.set(cn, (geoMap.get(cn) || 0) + 1);
  }

  return {
    topAttackingIps: Array.from(ipMap.values()).sort((a, b) => b.alerts - a.alerts).slice(0, 10),
    attackCategories: Array.from(catMap.entries()).map(([category, count]) => ({ category, count })),
    countryStats: Array.from(geoMap.entries())
      .map(([country, count]) => ({ country, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10),
  };
}

let cachedJwt = null;
let jwtExpiresAt = 0;

async function getWatcherJwt() {
  if (!config.crowdsecMachineId || !config.crowdsecMachinePassword) return null;
  if (cachedJwt && Date.now() < jwtExpiresAt - 60000) return cachedJwt;

  const res = await fetch(`${config.crowdsecLapiUrl}/v1/watchers/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': 'spit-ops/2.0.0' },
    body: JSON.stringify({
      machine_id: config.crowdsecMachineId,
      password: config.crowdsecMachinePassword,
    }),
  });
  if (!res.ok) throw new Error(`CrowdSec watcher login HTTP ${res.status}`);
  const data = await res.json();
  cachedJwt = data.token;
  jwtExpiresAt = data.expire ? new Date(data.expire).getTime() : Date.now() + 3600000;
  return cachedJwt;
}

export async function collectCrowdSec() {
  if (!config.crowdsecMachineId && !config.crowdsecApiKey) {
    return {
      status: 'unconfigured',
      message: 'Set CROWDSEC_MACHINE_ID + CROWDSEC_MACHINE_PASSWORD (from /etc/crowdsec/local_api_credentials.yaml)',
      activeBanCount: 0,
      activeDecisions: [],
      recentAlerts: [],
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);

  try {
    // 1. Prefer Watcher JWT (gives full access to both /v1/decisions and /v1/alerts)
    const jwt = await getWatcherJwt();
    if (jwt) {
      const headers = { Authorization: `Bearer ${jwt}`, 'User-Agent': 'spit-ops/2.0.0' };
      const [activeRes, alertRes] = await Promise.all([
        fetch(`${config.crowdsecLapiUrl}/v1/alerts?has_active_decision=true&limit=50`, {
          headers,
          signal: controller.signal,
        }),
        fetch(`${config.crowdsecLapiUrl}/v1/alerts?limit=30`, { headers, signal: controller.signal }),
      ]);

      const activeAlerts = activeRes.ok ? await activeRes.json() : [];
      const alerts = alertRes.ok ? await alertRes.json() : [];
      const decisions = (Array.isArray(activeAlerts) ? activeAlerts : []).flatMap((a) => a.decisions || []);

      const recentAlerts = (Array.isArray(alerts) ? alerts : []).slice(0, 25).map((a) => ({
        id: a.id,
        scenario: a.scenario,
        sourceIp: a.source?.ip || '',
        country: a.source?.cn || '',
        asName: a.source?.as_name || '',
        eventsCount: a.events_count,
        createdAt: a.created_at,
      }));
      const hostDetails = await callHostAgent('/crowdsec/details');

      return {
        status: 'ok',
        activeBanCount: decisions.length,
        activeDecisions: decisions.slice(0, 50).map((d) => ({
          id: d.id,
          ip: d.value,
          type: d.type,
          scenario: d.scenario,
          duration: d.duration,
          origin: d.origin,
        })),
        recentAlerts,
        ...summarizeAlerts(recentAlerts),
        hostDetails: hostDetails.status === 'ok' ? hostDetails : null,
      };
    }

    // 2. Fallback: Bouncer X-Api-Key via /v1/decisions/stream?startup=true
    const streamRes = await fetch(`${config.crowdsecLapiUrl}/v1/decisions/stream?startup=true`, {
      headers: { 'X-Api-Key': config.crowdsecApiKey },
      signal: controller.signal,
    });
    if (!streamRes.ok) {
      return {
        status: 'unavailable',
        error: `CrowdSec LAPI HTTP ${streamRes.status} (set CROWDSEC_MACHINE_ID/PASSWORD for full access)`,
        activeBanCount: 0,
        activeDecisions: [],
        recentAlerts: [],
      };
    }
    const streamData = await streamRes.json();
    const decisions = Array.isArray(streamData?.new) ? streamData.new : [];
    return {
      status: 'ok',
      activeBanCount: decisions.length,
      activeDecisions: decisions.slice(0, 50).map((d) => ({
        id: d.id,
        ip: d.value,
        type: d.type,
        scenario: d.scenario,
        duration: d.duration,
        origin: d.origin,
      })),
      recentAlerts: [],
    };
  } catch (err) {
    return {
      status: 'unavailable',
      error: err.message,
      activeBanCount: 0,
      activeDecisions: [],
      recentAlerts: [],
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function deleteCrowdSecDecisionByIp(ip) {
  const jwt = await getWatcherJwt();
  const headers = jwt
    ? { Authorization: `Bearer ${jwt}` }
    : config.crowdsecApiKey
    ? { 'X-Api-Key': config.crowdsecApiKey }
    : null;
  if (!headers) throw new Error('CrowdSec credentials not configured');

  const res = await fetch(`${config.crowdsecLapiUrl}/v1/decisions?ip=${encodeURIComponent(ip)}`, {
    method: 'DELETE',
    headers,
  });
  if (!res.ok) throw new Error(`CrowdSec LAPI DELETE ${res.status}`);
  return await res.json();
}
