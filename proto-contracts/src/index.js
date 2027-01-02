const path = require('path');
const crypto = require('crypto');
const grpc = require('@grpc/grpc-js');
const protoLoader = require('@grpc/proto-loader');

const PROTO_DIR = path.resolve(__dirname, '../proto');

const LOADER_OPTIONS = {
  keepCase: true,
  longs: String,
  enums: String,
  defaults: true,
  oneofs: true,
};

const CHANNEL_OPTIONS = {
  'grpc.keepalive_time_ms': 30000,
  'grpc.keepalive_timeout_ms': 5000,
  'grpc.keepalive_permit_without_calls': 1,
};

const protoCache = new Map();

/**
 * Loads and caches a .proto package by filename and dot-separated package path.
 */
function loadProtoPackage(protoFile, packagePath) {
  const key = `${protoFile}:${packagePath}`;
  if (protoCache.has(key)) return protoCache.get(key);

  const filePath = path.join(PROTO_DIR, protoFile);
  const packageDef = protoLoader.loadSync(filePath, LOADER_OPTIONS);
  let node = grpc.loadPackageDefinition(packageDef);
  for (const segment of packagePath.split('.')) {
    node = node?.[segment];
  }
  if (!node) {
    throw new Error(`Package ${packagePath} not found in ${protoFile}`);
  }
  protoCache.set(key, node);
  return node;
}

/**
 * Wraps async handler functions into gRPC unary callbacks with uniform error mapping.
 */
function wrapHandlers(handlers) {
  const wrapped = {};
  for (const [methodName, fn] of Object.entries(handlers)) {
    wrapped[methodName] = async (call, callback) => {
      try {
        const result = await fn(call.request);
        callback(null, result);
      } catch (err) {
        callback({
          code: grpc.status.INTERNAL,
          message: err?.message || 'Internal gRPC error',
        });
      }
    };
  }
  return wrapped;
}

/**
 * Starts an insecure internal gRPC server for any service contract.
 */
function startGrpcServer({
  protoFile,
  packagePath,
  serviceName,
  port,
  host = '0.0.0.0',
  handlers,
  streamHandlers = {},
}) {
  const pkg = loadProtoPackage(protoFile, packagePath);
  const serviceDef = pkg?.[serviceName]?.service;
  if (!serviceDef) {
    throw new Error(`Service ${serviceName} not found in ${packagePath}`);
  }

  const server = new grpc.Server(CHANNEL_OPTIONS);
  server.addService(serviceDef, {
    ...wrapHandlers(handlers),
    ...streamHandlers,
  });

  return new Promise((resolve, reject) => {
    server.bindAsync(
      `${host}:${port}`,
      grpc.ServerCredentials.createInsecure(),
      (err, boundPort) => {
        if (err) return reject(err);
        resolve({ server, port: boundPort });
      }
    );
  });
}

/**
 * Creates a reusable singleton-friendly gRPC client with promisified unary calls and deadlines.
 */
function createGrpcClient({ protoFile, packagePath, serviceName, address, deadlineMs = 2000 }) {
  const pkg = loadProtoPackage(protoFile, packagePath);
  const ClientCtor = pkg?.[serviceName];
  if (!ClientCtor) {
    throw new Error(`Service ${serviceName} not found in ${packagePath}`);
  }

  const client = new ClientCtor(address, grpc.credentials.createInsecure(), CHANNEL_OPTIONS);

  function callUnary(methodName, request) {
    return new Promise((resolve, reject) => {
      const deadline = new Date(Date.now() + deadlineMs);
      client[methodName](request, { deadline }, (err, response) => {
        if (err) return reject(err);
        resolve(response);
      });
    });
  }

  return {
    client,
    callUnary,
    close: () => client.close(),
  };
}

// --- Service-specific helpers ---

function loadAuthProto() {
  return loadProtoPackage('auth.proto', 'opms.auth.v1');
}

function startAuthGrpcServer({ port = 50051, host = '0.0.0.0', handlers }) {
  return startGrpcServer({
    protoFile: 'auth.proto',
    packagePath: 'opms.auth.v1',
    serviceName: 'AuthService',
    port,
    host,
    handlers: { VerifyToken: handlers.verifyToken },
  });
}

function createAuthGrpcClient(address, { deadlineMs = 2000 } = {}) {
  const base = createGrpcClient({
    protoFile: 'auth.proto',
    packagePath: 'opms.auth.v1',
    serviceName: 'AuthService',
    address,
    deadlineMs,
  });
  return {
    ...base,
    verifyToken: (token) => base.callUnary('VerifyToken', { token }),
  };
}

function startProductGrpcServer({ port = 50052, host = '0.0.0.0', handlers }) {
  return startGrpcServer({
    protoFile: 'product.proto',
    packagePath: 'opms.product.v1',
    serviceName: 'ProductService',
    port,
    host,
    handlers: {
      GetProduct: handlers.getProduct,
      ListProductsByIds: handlers.listProductsByIds,
    },
  });
}

function createProductGrpcClient(address, { deadlineMs = 2500 } = {}) {
  const base = createGrpcClient({
    protoFile: 'product.proto',
    packagePath: 'opms.product.v1',
    serviceName: 'ProductService',
    address,
    deadlineMs,
  });
  return {
    ...base,
    getProduct: (id) => base.callUnary('GetProduct', { id }),
    listProductsByIds: (ids) => base.callUnary('ListProductsByIds', { ids }),
  };
}

function startPartyGrpcServer({ port = 50053, host = '0.0.0.0', handlers }) {
  return startGrpcServer({
    protoFile: 'party.proto',
    packagePath: 'opms.party.v1',
    serviceName: 'PartyService',
    port,
    host,
    handlers: {
      GetParty: handlers.getParty,
      ListPartiesByIds: handlers.listPartiesByIds,
    },
  });
}

function createPartyGrpcClient(address, { deadlineMs = 2500 } = {}) {
  const base = createGrpcClient({
    protoFile: 'party.proto',
    packagePath: 'opms.party.v1',
    serviceName: 'PartyService',
    address,
    deadlineMs,
  });
  return {
    ...base,
    getParty: (id) => base.callUnary('GetParty', { id }),
    listPartiesByIds: (ids) => base.callUnary('ListPartiesByIds', { ids }),
  };
}

function startNotificationGrpcServer({ port = 50055, host = '0.0.0.0', handlers }) {
  return startGrpcServer({
    protoFile: 'notification.proto',
    packagePath: 'opms.notification.v1',
    serviceName: 'NotificationService',
    port,
    host,
    handlers: {
      CreateForUser: handlers.createForUser,
      NotifyOrderTransition: handlers.notifyOrderTransition,
    },
    streamHandlers: handlers.streamNotifications
      ? { StreamNotifications: handlers.streamNotifications }
      : {},
  });
}

function createNotificationGrpcClient(address, { deadlineMs = 3000 } = {}) {
  const base = createGrpcClient({
    protoFile: 'notification.proto',
    packagePath: 'opms.notification.v1',
    serviceName: 'NotificationService',
    address,
    deadlineMs,
  });
  return {
    ...base,
    createForUser: (payload) => base.callUnary('CreateForUser', payload),
    notifyOrderTransition: (payload) => base.callUnary('NotifyOrderTransition', payload),
    streamNotifications: (user_id) =>
      base.client.StreamNotifications({ user_id: String(user_id || '') }),
  };
}

/**
 * Bridges a gRPC server-streaming NotificationService.StreamNotifications call
 * to an Express HTTP SSE response with proper headers, heartbeat, and cancel-on-close.
 */
function bridgeNotificationSse(req, res, { notificationClient, userId }) {
  res.writeHead(200, {
    'content-type': 'text/event-stream',
    'cache-control': 'no-cache, no-transform',
    'x-accel-buffering': 'no',
    connection: 'keep-alive',
  });
  if (typeof res.flushHeaders === 'function') res.flushHeaders();

  const stream = notificationClient.streamNotifications(userId);
  let closed = false;

  const cleanup = () => {
    if (closed) return;
    closed = true;
    try {
      stream.cancel();
    } catch {
      // ignore
    }
    if (!res.writableEnded) {
      try {
        res.end();
      } catch {
        // ignore
      }
    }
  };

  stream.on('data', (msg) => {
    if (closed || res.writableEnded) return;
    const ev = msg?.event || 'notification';
    if (ev === 'heartbeat') {
      res.write(': heartbeat\n\n');
    } else {
      res.write(`event: ${ev}\ndata: ${msg?.data_json || '{}'}\n\n`);
    }
  });

  stream.on('error', () => cleanup());
  stream.on('end', () => cleanup());
  req.on('close', () => cleanup());
}

function startMessageGrpcServer({ port = 50054, host = '0.0.0.0', handlers }) {
  return startGrpcServer({
    protoFile: 'message.proto',
    packagePath: 'opms.message.v1',
    serviceName: 'MessageService',
    port,
    host,
    handlers: { SendMessage: handlers.sendMessage },
  });
}

function createMessageGrpcClient(address, { deadlineMs = 3000 } = {}) {
  const base = createGrpcClient({
    protoFile: 'message.proto',
    packagePath: 'opms.message.v1',
    serviceName: 'MessageService',
    address,
    deadlineMs,
  });
  return {
    ...base,
    sendMessage: (payload) => base.callUnary('SendMessage', payload),
  };
}

function startEmailGrpcServer({ port = 50058, host = '0.0.0.0', handlers }) {
  return startGrpcServer({
    protoFile: 'email.proto',
    packagePath: 'opms.email.v1',
    serviceName: 'EmailService',
    port,
    host,
    handlers: { SendEmail: handlers.sendEmail },
  });
}

function createEmailGrpcClient(address, { deadlineMs = 3000 } = {}) {
  const base = createGrpcClient({
    protoFile: 'email.proto',
    packagePath: 'opms.email.v1',
    serviceName: 'EmailService',
    address,
    deadlineMs,
  });
  return {
    ...base,
    sendEmail: (payload) => base.callUnary('SendEmail', payload),
  };
}

function startCacheGrpcServer({ port = 50059, host = '0.0.0.0', handlers }) {
  return startGrpcServer({
    protoFile: 'cache.proto',
    packagePath: 'opms.cache.v1',
    serviceName: 'CacheService',
    port,
    host,
    handlers: {
      Get: handlers.get,
      Set: handlers.set,
      MGet: handlers.mget,
      MSet: handlers.mset,
      Delete: handlers.del,
      DeleteMany: handlers.delMany,
      InvalidatePrefix: handlers.invalidatePrefix,
      GetStats: handlers.getStats,
    },
  });
}

function createCacheGrpcClient(address, { deadlineMs = 1000 } = {}) {
  const base = createGrpcClient({
    protoFile: 'cache.proto',
    packagePath: 'opms.cache.v1',
    serviceName: 'CacheService',
    address,
    deadlineMs,
  });
  return {
    ...base,
    get: (namespace, key) => base.callUnary('Get', { namespace, key }),
    set: (namespace, key, value_json, ttl_sec = 300) =>
      base.callUnary('Set', { namespace, key, value_json, ttl_sec }),
    mget: (namespace, keys) => base.callUnary('MGet', { namespace, keys }),
    mset: (namespace, entries, ttl_sec = 300) =>
      base.callUnary('MSet', { namespace, entries, ttl_sec }),
    del: (namespace, key) => base.callUnary('Delete', { namespace, key }),
    delMany: (namespace, keys) => base.callUnary('DeleteMany', { namespace, keys }),
    invalidatePrefix: (namespace, prefix) =>
      base.callUnary('InvalidatePrefix', { namespace, prefix }),
    getStats: () => base.callUnary('GetStats', {}),
  };
}

function startGeolocationGrpcServer({ port = 50057, host = '0.0.0.0', handlers }) {
  return startGrpcServer({
    protoFile: 'geolocation.proto',
    packagePath: 'opms.geolocation.v1',
    serviceName: 'GeolocationService',
    port,
    host,
    handlers: {
      Geocode: handlers.geocode,
      ReverseGeocode: handlers.reverseGeocode,
      DistanceMatrix: handlers.distanceMatrix,
      ValidateGeofence: handlers.validateGeofence,
    },
  });
}

function createGeolocationGrpcClient(address, { deadlineMs = 5000 } = {}) {
  const base = createGrpcClient({
    protoFile: 'geolocation.proto',
    packagePath: 'opms.geolocation.v1',
    serviceName: 'GeolocationService',
    address,
    deadlineMs,
  });
  return {
    ...base,
    geocode: (addressText) => base.callUnary('Geocode', { address: addressText }),
    reverseGeocode: (lat, lng) => base.callUnary('ReverseGeocode', { lat, lng }),
    distanceMatrix: (payload) => base.callUnary('DistanceMatrix', payload),
    validateGeofence: (payload) => base.callUnary('ValidateGeofence', payload),
  };
}

function startAudioGrpcServer({ port = 50060, host = '0.0.0.0', handlers }) {
  return startGrpcServer({
    protoFile: 'media.proto',
    packagePath: 'opms.media.v1',
    serviceName: 'AudioService',
    port,
    host,
    handlers: { IssueRoomToken: handlers.issueRoomToken },
  });
}

function createAudioGrpcClient(address, { deadlineMs = 3000 } = {}) {
  const base = createGrpcClient({
    protoFile: 'media.proto',
    packagePath: 'opms.media.v1',
    serviceName: 'AudioService',
    address,
    deadlineMs,
  });
  return {
    ...base,
    issueRoomToken: (payload) => base.callUnary('IssueRoomToken', payload),
  };
}

function startVideoGrpcServer({ port = 50061, host = '0.0.0.0', handlers }) {
  return startGrpcServer({
    protoFile: 'media.proto',
    packagePath: 'opms.media.v1',
    serviceName: 'VideoService',
    port,
    host,
    handlers: { IssueRoomToken: handlers.issueRoomToken },
  });
}

function createVideoGrpcClient(address, { deadlineMs = 3000 } = {}) {
  const base = createGrpcClient({
    protoFile: 'media.proto',
    packagePath: 'opms.media.v1',
    serviceName: 'VideoService',
    address,
    deadlineMs,
  });
  return {
    ...base,
    issueRoomToken: (payload) => base.callUnary('IssueRoomToken', payload),
  };
}

function startChatGrpcServer({ port = 50056, host = '0.0.0.0', handlers }) {
  return startGrpcServer({
    protoFile: 'chat.proto',
    packagePath: 'opms.chat.v1',
    serviceName: 'ChatService',
    port,
    host,
    handlers: {
      SendMessage: handlers.sendMessage,
      GetUserConversationIds: handlers.getUserConversationIds,
    },
  });
}

function createChatGrpcClient(address, { deadlineMs = 3000 } = {}) {
  const base = createGrpcClient({
    protoFile: 'chat.proto',
    packagePath: 'opms.chat.v1',
    serviceName: 'ChatService',
    address,
    deadlineMs,
  });
  return {
    ...base,
    sendMessage: (payload) => base.callUnary('SendMessage', payload),
    getUserConversationIds: (user_id) =>
      base.callUnary('GetUserConversationIds', { user_id }),
  };
}

function startSocketGrpcServer({ port = 50062, host = '0.0.0.0', handlers }) {
  return startGrpcServer({
    protoFile: 'socket.proto',
    packagePath: 'opms.socket.v1',
    serviceName: 'SocketService',
    port,
    host,
    handlers: {
      EmitToUser: handlers.emitToUser,
      EmitToRoom: handlers.emitToRoom,
      GetOnlineUsers: handlers.getOnlineUsers,
    },
  });
}

function createSocketGrpcClient(address, { deadlineMs = 2000 } = {}) {
  const base = createGrpcClient({
    protoFile: 'socket.proto',
    packagePath: 'opms.socket.v1',
    serviceName: 'SocketService',
    address,
    deadlineMs,
  });
  return {
    ...base,
    emitToUser: (payload) => base.callUnary('EmitToUser', payload),
    emitToRoom: (payload) => base.callUnary('EmitToRoom', payload),
    getOnlineUsers: (user_ids) => base.callUnary('GetOnlineUsers', { user_ids }),
  };
}

function startHrmsGrpcServer({ port = 50063, host = '0.0.0.0', handlers }) {
  return startGrpcServer({
    protoFile: 'hrms.proto',
    packagePath: 'opms.hrms.v1',
    serviceName: 'HrmsService',
    port,
    host,
    handlers: {
      CheckEligibility: handlers.checkEligibility,
      GetEmployeeByUserId: handlers.getEmployeeByUserId,
    },
  });
}

function createHrmsGrpcClient(address, { deadlineMs = 3000 } = {}) {
  const base = createGrpcClient({
    protoFile: 'hrms.proto',
    packagePath: 'opms.hrms.v1',
    serviceName: 'HrmsService',
    address,
    deadlineMs,
  });
  return {
    ...base,
    checkEligibility: (user_id) => base.callUnary('CheckEligibility', { user_id }),
    getEmployeeByUserId: (user_id) => base.callUnary('GetEmployeeByUserId', { user_id }),
  };
}

function startDbGrpcServer({ port = 50064, host = '0.0.0.0', handlers }) {
  return startGrpcServer({
    protoFile: 'db.proto',
    packagePath: 'opms.db.v1',
    serviceName: 'DatabaseService',
    port,
    host,
    handlers: {
      ListConnections: handlers.listConnections,
      Ping: handlers.ping,
      FindOne: handlers.findOne,
      FindMany: handlers.findMany,
      InsertOne: handlers.insertOne,
      UpdateOne: handlers.updateOne,
      DeleteOne: handlers.deleteOne,
      Aggregate: handlers.aggregate,
      QuerySql: handlers.querySql,
      ExecSql: handlers.execSql,
      RunTransaction: handlers.runTransaction,
    },
  });
}

function createDbGrpcClient(address, { deadlineMs = 5000 } = {}) {
  const base = createGrpcClient({
    protoFile: 'db.proto',
    packagePath: 'opms.db.v1',
    serviceName: 'DatabaseService',
    address,
    deadlineMs,
  });
  return {
    ...base,
    listConnections: () => base.callUnary('ListConnections', {}),
    ping: (connection) => base.callUnary('Ping', { connection }),
    findOne: (payload) => base.callUnary('FindOne', payload),
    findMany: (payload) => base.callUnary('FindMany', payload),
    insertOne: (payload) => base.callUnary('InsertOne', payload),
    updateOne: (payload) => base.callUnary('UpdateOne', payload),
    deleteOne: (payload) => base.callUnary('DeleteOne', payload),
    aggregate: (payload) => base.callUnary('Aggregate', payload),
    querySql: (payload) => base.callUnary('QuerySql', payload),
    execSql: (payload) => base.callUnary('ExecSql', payload),
    runTransaction: (payload) => base.callUnary('RunTransaction', payload),
  };
}

const singletonClients = new Map();

function getOrCreateClient(kind, address, factory) {
  if (!address) return null;
  const key = `${kind}:${address}`;
  if (!singletonClients.has(key)) {
    singletonClients.set(key, factory(address));
  }
  return singletonClients.get(key);
}

function fromProtoAuthUser(u) {
  if (!u) return null;
  return {
    _id: String(u.id || ''),
    name: u.name || '',
    email: u.email || '',
    phone: u.phone || '',
    department: u.department || '',
    roles: Array.isArray(u.roles) ? u.roles : [],
    role_codes: Array.isArray(u.role_codes) ? u.role_codes : [],
    role_names: Array.isArray(u.role_names) ? u.role_names : [],
    portals: Array.isArray(u.portals) ? u.portals : [],
    is_active: u.is_active !== false,
  };
}

async function verifyAuthTokenWithAddr(address, token) {
  const client = getOrCreateClient('auth', address, (a) => createAuthGrpcClient(a));
  if (!client) return null;
  const resp = await client.verifyToken(token);
  return {
    valid: Boolean(resp && resp.valid),
    user: resp && resp.valid && resp.user ? fromProtoAuthUser(resp.user) : null,
    error: resp?.error || '',
  };
}

function hashCacheQuery(query) {
  const obj = query && typeof query === 'object' ? query : {};
  const sorted = Object.keys(obj)
    .sort()
    .reduce((acc, k) => {
      if (obj[k] !== undefined && obj[k] !== '') acc[k] = obj[k];
      return acc;
    }, {});
  return crypto.createHash('sha1').update(JSON.stringify(sorted)).digest('hex').slice(0, 16);
}

/**
 * Fail-open namespaced cache wrapper backed by CacheService gRPC.
 */
function createNamespaceCache(namespace, getAddressFn) {
  function client() {
    const addr = typeof getAddressFn === 'function' ? getAddressFn() : getAddressFn;
    return addr ? getOrCreateClient('cache', addr, (a) => createCacheGrpcClient(a)) : null;
  }

  async function get(key) {
    const c = client();
    if (!c || !key) return null;
    try {
      const res = await c.get(namespace, String(key));
      if (!res?.hit || !res.value_json) return null;
      return JSON.parse(res.value_json);
    } catch {
      return null;
    }
  }

  async function set(key, value, ttlSec = 300) {
    const c = client();
    if (!c || !key || value === undefined) return false;
    try {
      const res = await c.set(namespace, String(key), JSON.stringify(value), Number(ttlSec) || 0);
      return Boolean(res?.ok);
    } catch {
      return false;
    }
  }

  async function mget(keys) {
    const c = client();
    const out = new Map();
    const clean = Array.isArray(keys) ? keys.filter(Boolean).map(String) : [];
    if (!c || !clean.length) return out;
    try {
      const res = await c.mget(namespace, clean);
      const entries = res?.entries || {};
      for (const k of clean) {
        if (entries[k]) {
          try {
            out.set(k, JSON.parse(entries[k]));
          } catch {
            // ignore corrupt entry
          }
        }
      }
    } catch {
      // fail-open
    }
    return out;
  }

  async function mset(entries, ttlSec = 300) {
    const c = client();
    const list = Array.isArray(entries)
      ? entries
          .filter((e) => e && e.key && e.value !== undefined)
          .map((e) => ({ key: String(e.key), value_json: JSON.stringify(e.value) }))
      : [];
    if (!c || !list.length) return false;
    try {
      const res = await c.mset(namespace, list, Number(ttlSec) || 0);
      return Boolean(res?.ok);
    } catch {
      return false;
    }
  }

  async function delMany(keys) {
    const c = client();
    const clean = Array.isArray(keys) ? keys.filter(Boolean).map(String) : [];
    if (!c || !clean.length) return 0;
    try {
      const res = await c.delMany(namespace, clean);
      return Number(res?.deleted_count || 0);
    } catch {
      return 0;
    }
  }

  async function invalidatePrefix(prefix) {
    const c = client();
    if (!c) return 0;
    try {
      const res = await c.invalidatePrefix(namespace, String(prefix || ''));
      return Number(res?.deleted_count || 0);
    } catch {
      return 0;
    }
  }

  async function getOrSet(key, fetchFn, ttlSec = 300) {
    const cached = await get(key);
    if (cached !== null) return cached;
    const fresh = await fetchFn();
    if (fresh !== undefined && fresh !== null) {
      void set(key, fresh, ttlSec);
    }
    return fresh;
  }

  return {
    get,
    set,
    mget,
    mset,
    delMany,
    invalidatePrefix,
    getOrSet,
    hashQuery: hashCacheQuery,
  };
}

module.exports = {
  grpc,
  loadProtoPackage,
  startGrpcServer,
  createGrpcClient,
  loadAuthProto,
  startAuthGrpcServer,
  createAuthGrpcClient,
  startProductGrpcServer,
  createProductGrpcClient,
  startPartyGrpcServer,
  createPartyGrpcClient,
  startNotificationGrpcServer,
  createNotificationGrpcClient,
  startMessageGrpcServer,
  createMessageGrpcClient,
  startEmailGrpcServer,
  createEmailGrpcClient,
  startCacheGrpcServer,
  createCacheGrpcClient,
  startGeolocationGrpcServer,
  createGeolocationGrpcClient,
  startAudioGrpcServer,
  createAudioGrpcClient,
  startVideoGrpcServer,
  createVideoGrpcClient,
  startChatGrpcServer,
  createChatGrpcClient,
  startSocketGrpcServer,
  createSocketGrpcClient,
  startHrmsGrpcServer,
  createHrmsGrpcClient,
  startDbGrpcServer,
  createDbGrpcClient,
  fromProtoAuthUser,
  verifyAuthTokenWithAddr,
  getProductClient: (address) => getOrCreateClient('product', address, (a) => createProductGrpcClient(a)),
  getPartyClient: (address) => getOrCreateClient('party', address, (a) => createPartyGrpcClient(a)),
  getNotificationClient: (address) =>
    getOrCreateClient('notification', address, (a) => createNotificationGrpcClient(a)),
  getMessageClient: (address) => getOrCreateClient('message', address, (a) => createMessageGrpcClient(a)),
  getEmailClient: (address) => getOrCreateClient('email', address, (a) => createEmailGrpcClient(a)),
  getCacheClient: (address) => getOrCreateClient('cache', address, (a) => createCacheGrpcClient(a)),
  getGeolocationClient: (address) =>
    getOrCreateClient('geolocation', address, (a) => createGeolocationGrpcClient(a)),
  getAudioClient: (address) => getOrCreateClient('audio', address, (a) => createAudioGrpcClient(a)),
  getVideoClient: (address) => getOrCreateClient('video', address, (a) => createVideoGrpcClient(a)),
  getChatClient: (address) => getOrCreateClient('chat', address, (a) => createChatGrpcClient(a)),
  getSocketClient: (address) => getOrCreateClient('socket', address, (a) => createSocketGrpcClient(a)),
  getHrmsClient: (address) => getOrCreateClient('hrms', address, (a) => createHrmsGrpcClient(a)),
  getDbClient: (address) => getOrCreateClient('db', address, (a) => createDbGrpcClient(a)),
  bridgeNotificationSse,
  hashCacheQuery,
  createNamespaceCache,
};
