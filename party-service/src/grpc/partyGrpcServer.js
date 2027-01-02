const fs = require('fs');
const path = require('path');
const { GRPC_PORT } = require('../config/env');
const { getModels } = require('../data/mongoRegistry');

function resolveProtoContracts() {
  const dockerPath = '/proto-contracts';
  return require(
    fs.existsSync(dockerPath) ? dockerPath : path.resolve(__dirname, '../../../proto-contracts')
  );
}

const PARTY_CACHE_TTL_SEC = 300;

function getPartyCache() {
  return resolveProtoContracts().createNamespaceCache('party', () => process.env.CACHE_GRPC_ADDR || '');
}

function toProtoParty(doc) {
  if (!doc) return null;
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : doc;
  return {
    id: String(obj._id || obj.id || ''),
    name: String(obj.name || obj.party_name || ''),
    party_type: String(obj.party_type || obj.type || ''),
    phone: String(obj.phone || obj.mobile || ''),
    email: String(obj.email || ''),
    gstin: String(obj.gstin || ''),
    city: String(obj.city || ''),
    state: String(obj.state || ''),
    is_active: obj.is_active !== false && !obj.deleted_at,
    json_payload: JSON.stringify(obj),
  };
}

async function getPartyHandler({ id }) {
  if (!id) return { found: false, party: null, error: 'Missing id' };
  const cache = getPartyCache();
  const cached = await cache.get(`item:${id}`);
  if (cached) {
    return { found: true, party: toProtoParty(cached), error: '' };
  }
  const { Party } = getModels();
  const doc = await Party.findById(id).lean();
  if (!doc) return { found: false, party: null, error: 'not_found' };
  void cache.set(`item:${doc._id}`, doc, PARTY_CACHE_TTL_SEC);
  return { found: true, party: toProtoParty(doc), error: '' };
}

async function listPartiesByIdsHandler({ ids }) {
  const cleanIds = Array.isArray(ids) ? ids.filter(Boolean).map(String) : [];
  if (!cleanIds.length) return { parties: [] };

  const cache = getPartyCache();
  const keys = cleanIds.map((id) => `item:${id}`);
  const hitMap = await cache.mget(keys);

  const byId = new Map();
  const missingIds = [];
  for (const id of cleanIds) {
    const hit = hitMap.get(`item:${id}`);
    if (hit) {
      byId.set(id, toProtoParty(hit));
    } else {
      missingIds.push(id);
    }
  }

  if (missingIds.length > 0) {
    const { Party } = getModels();
    const docs = await Party.find({ _id: { $in: missingIds } }).lean();
    const toCache = [];
    for (const doc of docs) {
      const id = String(doc._id);
      byId.set(id, toProtoParty(doc));
      toCache.push({ key: `item:${id}`, value: doc });
    }
    if (toCache.length > 0) {
      void cache.mset(toCache, PARTY_CACHE_TTL_SEC);
    }
  }

  return { parties: cleanIds.map((id) => byId.get(id)).filter(Boolean) };
}

async function startPartyGrpc() {
  const { startPartyGrpcServer } = resolveProtoContracts();
  const { server, port } = await startPartyGrpcServer({
    port: GRPC_PORT,
    handlers: {
      getParty: getPartyHandler,
      listPartiesByIds: listPartiesByIdsHandler,
    },
  });
  console.log(`[party-service] gRPC server running on port ${port}`);
  return server;
}

module.exports = { startPartyGrpc, getPartyHandler, listPartiesByIdsHandler };
