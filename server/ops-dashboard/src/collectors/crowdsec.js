import { config } from '../config.js';

export async function collectCrowdSec() {
  if (!config.crowdsecApiKey) {
    return {
      status: 'unconfigured',
      message: 'Set CROWDSEC_API_KEY (from cscli bouncers add ops-dashboard) to query LAPI',
      activeBanCount: 0,
      activeDecisions: [],
      recentAlerts: [],
    };
  }

  const headers = { 'X-Api-Key': config.crowdsecApiKey };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);

  try {
    const [decRes, alertRes] = await Promise.all([
      fetch(`${config.crowdsecLapiUrl}/v1/decisions`, { headers, signal: controller.signal }),
      fetch(`${config.crowdsecLapiUrl}/v1/alerts?limit=30`, { headers, signal: controller.signal }),
    ]);

    const decisions = decRes.ok ? await decRes.json() : [];
    const alerts = alertRes.ok ? await alertRes.json() : [];

    return {
      status: 'ok',
      activeBanCount: Array.isArray(decisions) ? decisions.length : 0,
      activeDecisions: (Array.isArray(decisions) ? decisions : []).slice(0, 50).map((d) => ({
        id: d.id,
        ip: d.value,
        type: d.type,
        scenario: d.scenario,
        duration: d.duration,
        origin: d.origin,
      })),
      recentAlerts: (Array.isArray(alerts) ? alerts : []).slice(0, 25).map((a) => ({
        id: a.id,
        scenario: a.scenario,
        sourceIp: a.source?.ip || '',
        country: a.source?.cn || '',
        asName: a.source?.as_name || '',
        eventsCount: a.events_count,
        createdAt: a.created_at,
      })),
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
  if (!config.crowdsecApiKey) throw new Error('CROWDSEC_API_KEY not configured');
  const res = await fetch(`${config.crowdsecLapiUrl}/v1/decisions?ip=${encodeURIComponent(ip)}`, {
    method: 'DELETE',
    headers: { 'X-Api-Key': config.crowdsecApiKey },
  });
  if (!res.ok) throw new Error(`CrowdSec LAPI DELETE ${res.status}`);
  return await res.json();
}
