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

const PRODUCT_CACHE_TTL_SEC = 300;

function getProductCache() {
  return resolveProtoContracts().createNamespaceCache('product', () => process.env.CACHE_GRPC_ADDR || '');
}

function toProtoProduct(doc) {
  if (!doc) return null;
  const obj = typeof doc.toObject === 'function' ? doc.toObject() : doc;
  return {
    id: String(obj._id || obj.id || ''),
    name: String(obj.name || obj.product_name || ''),
    sku: String(obj.sku || obj.code || ''),
    category: String(obj.category || ''),
    unit: String(obj.unit || ''),
    price: Number(obj.price || obj.rate || 0),
    is_active: obj.is_active !== false && !obj.deleted_at,
    json_payload: JSON.stringify(obj),
  };
}

async function getProductHandler({ id }) {
  if (!id) return { found: false, product: null, error: 'Missing id' };
  const cache = getProductCache();
  const cached = await cache.get(`item:${id}`);
  if (cached) {
    return { found: true, product: toProtoProduct(cached), error: '' };
  }
  const { Product } = getModels();
  const doc = await Product.findById(id).lean();
  if (!doc) return { found: false, product: null, error: 'not_found' };
  void cache.set(`item:${doc._id}`, doc, PRODUCT_CACHE_TTL_SEC);
  return { found: true, product: toProtoProduct(doc), error: '' };
}

async function listProductsByIdsHandler({ ids }) {
  const cleanIds = Array.isArray(ids) ? ids.filter(Boolean).map(String) : [];
  if (!cleanIds.length) return { products: [] };

  const cache = getProductCache();
  const keys = cleanIds.map((id) => `item:${id}`);
  const hitMap = await cache.mget(keys);

  const byId = new Map();
  const missingIds = [];
  for (const id of cleanIds) {
    const hit = hitMap.get(`item:${id}`);
    if (hit) {
      byId.set(id, toProtoProduct(hit));
    } else {
      missingIds.push(id);
    }
  }

  if (missingIds.length > 0) {
    const { Product } = getModels();
    const docs = await Product.find({ _id: { $in: missingIds } }).lean();
    const toCache = [];
    for (const doc of docs) {
      const id = String(doc._id);
      byId.set(id, toProtoProduct(doc));
      toCache.push({ key: `item:${id}`, value: doc });
    }
    if (toCache.length > 0) {
      void cache.mset(toCache, PRODUCT_CACHE_TTL_SEC);
    }
  }

  return { products: cleanIds.map((id) => byId.get(id)).filter(Boolean) };
}

async function startProductGrpc() {
  const { startProductGrpcServer } = resolveProtoContracts();
  const { server, port } = await startProductGrpcServer({
    port: GRPC_PORT,
    handlers: {
      getProduct: getProductHandler,
      listProductsByIds: listProductsByIdsHandler,
    },
  });
  console.log(`[product-service] gRPC server running on port ${port}`);
  return server;
}

module.exports = { startProductGrpc, getProductHandler, listProductsByIdsHandler };
