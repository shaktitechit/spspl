import { callHostAgent } from './hostAgent.js';

const ALLOWED_PUBLIC_PORTS = new Set([80, 443, 41641]);

function parseListeningPorts(raw, { ufwActive = false, hasDockerUserDrop = false, ufwRaw = '' } = {}) {
  if (!raw) return [];
  const lines = raw.split('\n').slice(1).filter(Boolean);
  const sshPubliclyAllowed = /\b22\/tcp\s+ALLOW IN\s+Anywhere\b/i.test(ufwRaw);
  const ports = [];
  for (const line of lines) {
    const parts = line.trim().split(/\s+/);
    if (parts.length < 5) continue;
    const local = parts[3] || '';
    const idx = local.lastIndexOf(':');
    if (idx === -1) continue;
    const addr = local.slice(0, idx);
    const port = Number(local.slice(idx + 1));
    const proc = parts.slice(5).join(' ');
    const isPublic = addr === '0.0.0.0' || addr === '*' || addr === '[::]';

    let firewalledBy = null;
    if (isPublic && !ALLOWED_PUBLIC_PORTS.has(port)) {
      if (proc.includes('docker-proxy') && hasDockerUserDrop) {
        firewalledBy = 'DOCKER-USER';
      } else if (ufwActive && !(port === 22 && sshPubliclyAllowed)) {
        firewalledBy = 'UFW';
      }
    }

    const unexpected = isPublic && !ALLOWED_PUBLIC_PORTS.has(port) && !firewalledBy;
    ports.push({ addr, port, isPublic, firewalledBy, unexpected, process: proc });
  }
  return ports;
}

function parseDockerUserCounters(raw) {
  if (!raw) return { acceptedPackets: 0, droppedPackets: 0, rules: [] };
  const lines = raw.split('\n').filter(Boolean);
  let acceptedPackets = 0;
  let droppedPackets = 0;
  const rules = [];
  for (const line of lines) {
    const m = line.trim().match(/^(\d+)\s+(\d+[KMG]?)\s+(\S+)\s+(.*)$/);
    if (!m) continue;
    const pkts = Number(m[1]);
    const target = m[3];
    if (target === 'RETURN') acceptedPackets += pkts;
    if (target === 'DROP') droppedPackets += pkts;
    rules.push({ packets: pkts, bytes: m[2], target, detail: m[4] });
  }
  return { acceptedPackets, droppedPackets, rules };
}

export async function collectFirewallStatus() {
  const res = await callHostAgent('/firewall/status');
  if (res.status !== 'ok') {
    return {
      status: res.status,
      error: res.error,
      active: null,
      ports: [],
      unexpectedExposures: [],
      dockerUser: { acceptedPackets: 0, droppedPackets: 0, rules: [] },
      recentDrops: [],
      ufwRaw: '',
      nftRulesetRaw: '',
    };
  }

  const dockerUser = parseDockerUserCounters(res.dockerUserRaw);
  const hasDockerUserDrop = dockerUser.rules.some((r) => r.target === 'DROP');
  const ports = parseListeningPorts(res.listeningPortsRaw, {
    ufwActive: Boolean(res.active),
    hasDockerUserDrop,
    ufwRaw: res.ufwRaw || '',
  });

  return {
    status: 'ok',
    active: Boolean(res.active),
    ports,
    unexpectedExposures: ports.filter((p) => p.unexpected),
    dockerUser,
    recentDrops: res.recentDrops || [],
    ufwRaw: res.ufwRaw || '',
    nftRulesetRaw: res.nftRulesetRaw || '',
  };
}
