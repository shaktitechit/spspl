import http from 'node:http';
import { config } from '../config.js';

function dockerRequest(path, isRawStream = false) {
  return new Promise((resolve, reject) => {
    const target = config.dockerSocketPath || '/var/run/docker.sock';
    const isHttp = target.startsWith('http://');
    const opts = isHttp
      ? (() => {
          const u = new URL(target);
          return { hostname: u.hostname, port: u.port || 2375, path, method: 'GET', timeout: 4000 };
        })()
      : { socketPath: target, path, method: 'GET', timeout: 4000 };

    const req = http.request(opts, (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const buf = Buffer.concat(chunks);
          if (res.statusCode >= 400) {
            return reject(new Error(`Docker API ${res.statusCode}: ${buf.toString('utf8')}`));
          }
          if (isRawStream) return resolve(buf);
          try {
            return resolve(JSON.parse(buf.toString('utf8')));
          } catch (err) {
            return reject(err);
          }
        });
      }
    );
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy(new Error('Docker socket timeout'));
    });
    req.end();
  });
}

function demuxDockerStream(buf) {
  // Docker multiplexed stream uses 8-byte header: [type(1), 0,0,0, size(4 BE)]
  const lines = [];
  let offset = 0;
  while (offset + 8 <= buf.length) {
    const size = buf.readUInt32BE(offset + 4);
    offset += 8;
    if (offset + size > buf.length) break;
    lines.push(buf.subarray(offset, offset + size).toString('utf8'));
    offset += size;
  }
  if (lines.length === 0) return buf.toString('utf8');
  return lines.join('');
}

export async function collectDockerContainers() {
  try {
    const containers = await dockerRequest('/containers/json?all=1');
    return {
      status: 'ok',
      total: containers.length,
      running: containers.filter((c) => c.State === 'running').length,
      containers: containers
        .map((c) => ({
          id: c.Id.slice(0, 12),
          name: (c.Names?.[0] || '').replace(/^\//, ''),
          image: c.Image,
          state: c.State,
          status: c.Status,
          ports: (c.Ports || [])
            .filter((p) => p.PublicPort)
            .map((p) => `${p.IP || '0.0.0.0'}:${p.PublicPort}->${p.PrivatePort}/${p.Type}`),
        }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    };
  } catch (err) {
    return {
      status: 'unavailable',
      error: err.code === 'ENOENT' || err.code === 'EACCES' ? 'Docker socket not mounted/accessible' : err.message,
      total: 0,
      running: 0,
      containers: [],
    };
  }
}

export async function getContainerLogs(containerId, tail = 120) {
  const safeId = encodeURIComponent(containerId);
  const safeTail = Math.min(500, Math.max(10, Number(tail) || 120));
  const buf = await dockerRequest(`/containers/${safeId}/logs?stdout=1&stderr=1&timestamps=1&tail=${safeTail}`, true);
  return demuxDockerStream(buf);
}
