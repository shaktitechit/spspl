import http from 'node:http';
import os from 'node:os';
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const PORT = Number(process.env.HOST_AGENT_PORT || 9110);
const BIND_HOST = '127.0.0.1';
const TOKEN = process.env.HOST_AGENT_TOKEN || '';
const BACKUP_SCRIPT = process.env.BACKUP_SCRIPT_PATH || '/opt/medica/server/security/backup-firewall-configs.sh';

if (!TOKEN) {
  console.error('FATAL: HOST_AGENT_TOKEN must be set.');
  process.exit(1);
}

const IP_CIDR_RE = /^[0-9a-fA-F.:\/]{3,45}$/;
const DURATION_RE = /^[0-9]{1,4}(m|h|d)$/;
const PORT_RE = /^[0-9]{1,5}$/;

async function run(cmd, args = [], timeout = 5000) {
  try {
    const { stdout, stderr } = await execFileAsync(cmd, args, { timeout, maxBuffer: 2 * 1024 * 1024 });
    return { ok: true, stdout: stdout.trim(), stderr: stderr.trim() };
  } catch (err) {
    return {
      ok: false,
      stdout: (err.stdout || '').trim(),
      stderr: (err.stderr || err.message || '').trim(),
      code: err.code ?? 1,
    };
  }
}

function isAuthorized(req) {
  const hdr = req.headers.authorization || '';
  if (!hdr.startsWith('Bearer ')) return false;
  const supplied = Buffer.from(hdr.slice(7));
  const expected = Buffer.from(TOKEN);
  return supplied.length === expected.length && crypto.timingSafeEqual(supplied, expected);
}

async function readBody(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  if (chunks.length === 0) return {};
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

function json(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(data));
}

async function getCpuTempC() {
  try {
    const entries = await fs.readdir('/sys/class/thermal');
    const temps = [];
    for (const ent of entries) {
      if (!ent.startsWith('thermal_zone')) continue;
      const raw = await fs.readFile(`/sys/class/thermal/${ent}/temp`, 'utf8');
      const val = Number(raw.trim());
      if (Number.isFinite(val) && val > 0) temps.push(Number((val / 1000).toFixed(1)));
    }
    return temps.length > 0 ? Math.max(...temps) : null;
  } catch {
    return null;
  }
}

async function getMemDetails() {
  try {
    const raw = await fs.readFile('/proc/meminfo', 'utf8');
    const map = {};
    for (const line of raw.split('\n')) {
      const m = line.match(/^(\w+):\s+(\d+)/);
      if (m) map[m[1]] = Number(m[2]) * 1024;
    }
    const total = map.MemTotal || os.totalmem();
    const avail = map.MemAvailable || os.freemem();
    const cached = (map.Cached || 0) + (map.Buffers || 0);
    return {
      totalGiB: Number((total / 1024 ** 3).toFixed(2)),
      usedGiB: Number(((total - avail) / 1024 ** 3).toFixed(2)),
      cachedGiB: Number((cached / 1024 ** 3).toFixed(2)),
      availableGiB: Number((avail / 1024 ** 3).toFixed(2)),
    };
  } catch {
    return null;
  }
}

async function getServiceStates() {
  const units = ['nginx', 'docker', 'crowdsec', 'crowdsec-firewall-bouncer', 'netdata', 'ssh', 'ufw', 'chrony'];
  const results = await Promise.all(
    units.map(async (u) => {
      const r = await run('systemctl', ['is-active', u], 2000);
      return { name: u, state: r.stdout || (r.ok ? 'active' : 'inactive') };
    })
  );
  return results;
}

const server = http.createServer(async (req, res) => {
  if (!isAuthorized(req)) return json(res, 401, { error: 'Unauthorized' });

  const url = new URL(req.url, `http://${BIND_HOST}:${PORT}`);
  const pathname = url.pathname;

  try {
    if (req.method === 'GET' && pathname === '/host/metrics') {
      const [tempC, mem, services] = await Promise.all([getCpuTempC(), getMemDetails(), getServiceStates()]);
      const [load1, load5, load15] = os.loadavg().map((n) => Number(n.toFixed(2)));
      return json(res, 200, {
        status: 'ok',
        hostname: os.hostname(),
        uptimeSec: Math.floor(os.uptime()),
        cpuCores: os.cpus().length,
        load: { load1, load5, load15 },
        tempC,
        mem,
        services,
      });
    }

    if (req.method === 'GET' && pathname === '/firewall/status') {
      const [ufw, dockerUser, ports, drops, nft] = await Promise.all([
        run('ufw', ['status', 'verbose']),
        run('iptables', ['-L', 'DOCKER-USER', '-n', '-v']),
        run('ss', ['-tlnp']),
        run('journalctl', ['-k', '-g', 'SPIT-DOCKER-DROP', '-n', '25', '--no-pager']),
        run('nft', ['list', 'ruleset']),
      ]);
      const active = /^Status:\s+active/m.test(ufw.stdout);
      return json(res, 200, {
        status: 'ok',
        active,
        ufwRaw: ufw.stdout,
        dockerUserRaw: dockerUser.stdout,
        listeningPortsRaw: ports.stdout,
        recentDrops: drops.stdout ? drops.stdout.split('\n').filter(Boolean) : [],
        nftRulesetRaw: nft.ok ? nft.stdout.slice(0, 12000) : '',
      });
    }

    if (req.method === 'POST' && (pathname === '/firewall/allow' || pathname === '/firewall/deny')) {
      const body = await readBody(req);
      const ip = String(body.ip || '').trim();
      const port = body.port ? String(body.port).trim() : '';
      const comment = String(body.comment || 'ops-dashboard').replace(/[^a-zA-Z0-9 _.-]/g, '').slice(0, 48);

      if (!IP_CIDR_RE.test(ip)) return json(res, 400, { error: 'Invalid IP or CIDR' });
      if (port && !PORT_RE.test(port)) return json(res, 400, { error: 'Invalid port' });

      const action = pathname === '/firewall/allow' ? 'allow' : 'deny';
      const args = [action, 'from', ip];
      if (port) args.push('to', 'any', 'port', port);
      if (comment) args.push('comment', comment);

      const r = await run('ufw', args, 5000);
      return json(res, r.ok ? 200 : 500, { ok: r.ok, stdout: r.stdout, stderr: r.stderr });
    }

    if (req.method === 'POST' && pathname === '/firewall/backup') {
      const r = await run('bash', [BACKUP_SCRIPT], 15000);
      return json(res, r.ok ? 200 : 500, { ok: r.ok, stdout: r.stdout, stderr: r.stderr });
    }

    if (req.method === 'GET' && pathname === '/crowdsec/details') {
      const [bouncers, metrics, scenarios] = await Promise.all([
        run('cscli', ['bouncers', 'list', '-o', 'json']),
        run('cscli', ['metrics', '-o', 'json']),
        run('cscli', ['scenarios', 'list', '-o', 'json']),
      ]);
      const parseSafe = (s) => {
        try {
          return JSON.parse(s);
        } catch {
          return null;
        }
      };
      return json(res, 200, {
        status: 'ok',
        bouncers: parseSafe(bouncers.stdout) || [],
        metrics: parseSafe(metrics.stdout) || {},
        scenarios: parseSafe(scenarios.stdout)?.scenarios || parseSafe(scenarios.stdout) || [],
      });
    }

    if (req.method === 'POST' && pathname === '/crowdsec/ban') {
      const body = await readBody(req);
      const ip = String(body.ip || '').trim();
      const duration = String(body.duration || '4h').trim();
      const reason = String(body.reason || 'manual-ops-ban').replace(/[^a-zA-Z0-9 _.-]/g, '').slice(0, 64);

      if (!IP_CIDR_RE.test(ip)) return json(res, 400, { error: 'Invalid IP or CIDR' });
      if (!DURATION_RE.test(duration)) return json(res, 400, { error: 'Invalid duration (e.g. 4h, 24h)' });

      const r = await run('cscli', ['decisions', 'add', '--ip', ip, '--duration', duration, '--reason', reason]);
      return json(res, r.ok ? 200 : 500, { ok: r.ok, stdout: r.stdout, stderr: r.stderr });
    }

    if (req.method === 'GET' && pathname === '/nginx/details') {
      const [svc, testRes, errLog, modsecLog, sites] = await Promise.all([
        run('systemctl', ['is-active', 'nginx']),
        run('nginx', ['-t']),
        run('tail', ['-n', '50', '/var/log/nginx/error.log']),
        run('tail', ['-n', '50', '/var/log/nginx/modsec_audit.log']),
        fs.readdir('/etc/nginx/sites-enabled').catch(() => []),
      ]);
      return json(res, 200, {
        status: 'ok',
        serviceState: svc.stdout || 'unknown',
        configValid: testRes.ok,
        configTestOutput: testRes.stderr || testRes.stdout,
        sitesEnabled: sites,
        errorLog: errLog.stdout ? errLog.stdout.split('\n') : [],
        modsecLog: modsecLog.ok && modsecLog.stdout ? modsecLog.stdout.split('\n') : [],
      });
    }

    if (req.method === 'POST' && pathname === '/nginx/reload') {
      const testRes = await run('nginx', ['-t']);
      if (!testRes.ok) return json(res, 400, { ok: false, error: testRes.stderr || 'nginx -t failed' });
      const reloadRes = await run('systemctl', ['reload', 'nginx']);
      return json(res, reloadRes.ok ? 200 : 500, { ok: reloadRes.ok, stdout: reloadRes.stdout, stderr: reloadRes.stderr });
    }

    return json(res, 404, { error: 'Not found' });
  } catch (err) {
    return json(res, 500, { error: err.message });
  }
});

server.listen(PORT, BIND_HOST, () => {
  console.log(`spit-host-agent listening on http://${BIND_HOST}:${PORT}`);
});
