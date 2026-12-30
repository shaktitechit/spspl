import { config } from '../config.js';

export async function callHostAgent(path, { method = 'GET', body = null, timeoutMs = 4500 } = {}) {
  if (!config.hostAgentToken) {
    return { status: 'unconfigured', error: 'HOST_AGENT_TOKEN not set' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const opts = {
      method,
      headers: {
        Authorization: `Bearer ${config.hostAgentToken}`,
        'Content-Type': 'application/json',
      },
      signal: controller.signal,
    };
    if (body !== null) opts.body = JSON.stringify(body);

    const res = await fetch(`${config.hostAgentUrl}${path}`, opts);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { status: 'error', httpStatus: res.status, error: data.error || `HTTP ${res.status}`, ...data };
    }
    return { status: 'ok', ...data };
  } catch (err) {
    return { status: 'unavailable', error: err.message };
  } finally {
    clearTimeout(timer);
  }
}
