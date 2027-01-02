const { createMongoAdapter } = require('./adapters/mongoAdapter');
const { createPostgresAdapter } = require('./adapters/postgresAdapter');
const { createMysqlAdapter } = require('./adapters/mysqlAdapter');

function detectEngine(url) {
  const s = String(url || '').trim().toLowerCase();
  if (s.startsWith('mongodb://') || s.startsWith('mongodb+srv://')) return 'mongodb';
  if (s.startsWith('postgres://') || s.startsWith('postgresql://')) return 'postgres';
  if (s.startsWith('mysql://') || s.startsWith('mysql2://')) return 'mysql';
  return null;
}

function createAdapter(name, url) {
  const engine = detectEngine(url);
  if (engine === 'mongodb') return createMongoAdapter(name, url);
  if (engine === 'postgres') return createPostgresAdapter(name, url);
  if (engine === 'mysql') return createMysqlAdapter(name, url);
  return null;
}

function parseServiceRoutes(raw) {
  const routes = new Map();
  const text = String(raw || '').trim();
  if (!text) return routes;
  for (const pair of text.split(',')) {
    const [svc, target] = pair.split(':').map((s) => String(s || '').trim());
    if (svc && target) routes.set(svc, target);
  }
  return routes;
}

/**
 * Discovers database URLs and backup pairs from env:
 * - MONGO_URI / MONGODB_URI -> "mongo"
 * - POSTGRES_URI / PG_URI / DATABASE_URL -> "postgres"
 * - MYSQL_URI -> "mysql"
 * - DB_<NAME>_URL / DB_<NAME>_URI -> "<name>"
 * - DB_<NAME>_BACKUP_URL / DB_<NAME>_BACKUP_URI -> "<name>_backup" paired to "<name>"
 */
function discoverConnections(env = process.env) {
  const map = new Map();
  const backupPairs = new Map();

  const register = (name, url) => {
    const cleanUrl = String(url || '').trim();
    if (!cleanUrl || map.has(name)) return;
    const adapter = createAdapter(name, cleanUrl);
    if (adapter) map.set(name, adapter);
  };

  register('mongo', env.MONGO_URI || env.MONGODB_URI);
  register('postgres', env.POSTGRES_URI || env.PG_URI || env.DATABASE_URL);
  register('mysql', env.MYSQL_URI);

  for (const [key, val] of Object.entries(env)) {
    const backupMatch = /^DB_([A-Z0-9_]+)_BACKUP_(?:URL|URI)$/.exec(key);
    if (backupMatch && val) {
      const primaryName = backupMatch[1].toLowerCase();
      const backupName = `${primaryName}_backup`;
      register(backupName, val);
      if (map.has(backupName)) backupPairs.set(primaryName, backupName);
      continue;
    }

    const dbMatch = /^DB_([A-Z0-9_]+)_(?:URL|URI)$/.exec(key);
    if (dbMatch && val) {
      register(dbMatch[1].toLowerCase(), val);
    }
  }

  const serviceRoutes = parseServiceRoutes(env.DB_SERVICE_ROUTES);
  return { connections: map, backupPairs, serviceRoutes };
}

const state = discoverConnections();

async function initAllConnections() {
  const results = [];
  for (const adapter of state.connections.values()) {
    try {
      await adapter.ping();
      console.log(`[database-service] Connected ${adapter.name} (${adapter.engine})`);
      results.push({ name: adapter.name, engine: adapter.engine, ready: true });
    } catch (err) {
      console.warn(`[database-service] ${adapter.name} (${adapter.engine}) deferred: ${err.message}`);
      results.push({ name: adapter.name, engine: adapter.engine, ready: false });
    }
  }
  return results;
}

function getConnection(name) {
  const adapter = state.connections.get(String(name || '').trim());
  if (!adapter) {
    throw new Error(`Database connection "${name}" is not configured`);
  }
  return adapter;
}

function resolveTarget(connectionOrService) {
  const key = String(connectionOrService || '').trim();
  const mappedName = state.serviceRoutes.get(key) || key;
  const primary = getConnection(mappedName);
  const backupName = state.backupPairs.get(mappedName);
  const backup = backupName ? state.connections.get(backupName) || null : null;
  return { resolvedName: mappedName, primary, backup };
}

function listConnections() {
  return Array.from(state.connections.values()).map((a) => ({
    name: a.name,
    engine: a.engine,
    ready: a.isReady(),
    backup: state.backupPairs.get(a.name) || null,
  }));
}

function getServiceRoutes() {
  return Object.fromEntries(state.serviceRoutes.entries());
}

async function closeAllConnections() {
  await Promise.allSettled(Array.from(state.connections.values()).map((a) => a.close()));
}

module.exports = {
  detectEngine,
  parseServiceRoutes,
  discoverConnections,
  initAllConnections,
  getConnection,
  resolveTarget,
  listConnections,
  getServiceRoutes,
  closeAllConnections,
};
