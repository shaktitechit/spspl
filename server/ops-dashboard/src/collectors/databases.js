import net from 'node:net';
import { MongoClient } from 'mongodb';
import { config } from '../config.js';

async function collectMongo() {
  if (!config.mongoUri) return { status: 'unconfigured' };
  const client = new MongoClient(config.mongoUri, {
    serverSelectionTimeoutMS: 2500,
    connectTimeoutMS: 2500,
  });
  try {
    await client.connect();
    const admin = client.db('admin').admin();
    const [serverStatus, dbList] = await Promise.all([admin.serverStatus(), admin.listDatabases()]);
    return {
      status: 'ok',
      version: serverStatus.version,
      uptimeSec: serverStatus.uptime,
      connections: {
        current: serverStatus.connections?.current ?? 0,
        available: serverStatus.connections?.available ?? 0,
      },
      opcounters: {
        insert: serverStatus.opcounters?.insert ?? 0,
        query: serverStatus.opcounters?.query ?? 0,
        update: serverStatus.opcounters?.update ?? 0,
        delete: serverStatus.opcounters?.delete ?? 0,
      },
      memResidentMb: serverStatus.mem?.resident ?? 0,
      totalSizeBytes: dbList.totalSize ?? 0,
      databases: (dbList.databases || [])
        .map((d) => ({ name: d.name, sizeBytes: d.sizeOnDisk ?? 0 }))
        .sort((a, b) => b.sizeBytes - a.sizeBytes),
    };
  } catch (err) {
    return { status: 'unavailable', error: err.message };
  } finally {
    await client.close().catch(() => {});
  }
}

function queryRedisInfo(host, port, password) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port, timeout: 2500 });
    let buffer = '';
    let sentInfo = false;

    const finish = (res) => {
      socket.destroy();
      resolve(res);
    };

    socket.on('connect', () => {
      if (password) {
        socket.write(`AUTH ${password}\r\nINFO\r\nQUIT\r\n`);
      } else {
        socket.write(`INFO\r\nQUIT\r\n`);
      }
      sentInfo = true;
    });

    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      if (sentInfo && buffer.includes('# Keyspace')) {
        const kv = {};
        for (const line of buffer.split('\r\n')) {
          if (line && !line.startsWith('#') && line.includes(':')) {
            const idx = line.indexOf(':');
            kv[line.slice(0, idx)] = line.slice(idx + 1);
          }
        }
        const hits = Number(kv.keyspace_hits || 0);
        const misses = Number(kv.keyspace_misses || 0);
        const hitRate = hits + misses > 0 ? Number(((hits / (hits + misses)) * 100).toFixed(1)) : null;
        finish({
          status: 'ok',
          port,
          version: kv.redis_version || '',
          uptimeSec: Number(kv.uptime_in_seconds || 0),
          connectedClients: Number(kv.connected_clients || 0),
          blockedClients: Number(kv.blocked_clients || 0),
          usedMemoryHuman: kv.used_memory_human || '0B',
          evictedKeys: Number(kv.evicted_keys || 0),
          hitRatePct: hitRate,
        });
      }
    });

    socket.on('error', (err) => finish({ status: 'unavailable', port, error: err.message }));
    socket.on('timeout', () => finish({ status: 'unavailable', port, error: 'timeout' }));
  });
}

export async function collectDatabases() {
  const [mongo, redisProd, redisDev] = await Promise.all([
    collectMongo(),
    queryRedisInfo(config.redisProdHost, config.redisProdPort, config.redisProdPassword),
    queryRedisInfo(config.redisDevHost, config.redisDevPort, config.redisDevPassword),
  ]);
  return { mongo, redis: { prod: redisProd, dev: redisDev } };
}
