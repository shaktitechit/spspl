const { MongoClient, ObjectId } = require('mongodb');

function parseFilter(json) {
  if (!json) return {};
  const obj = JSON.parse(json);
  if (obj && typeof obj._id === 'string' && ObjectId.isValid(obj._id)) {
    obj._id = new ObjectId(obj._id);
  }
  return obj;
}

function createMongoAdapter(name, url) {
  const client = new MongoClient(url, {
    maxPoolSize: 20,
    serverSelectionTimeoutMS: 5000,
  });
  let db = null;
  let ready = false;

  async function connect() {
    if (ready && db) return db;
    await client.connect();
    db = client.db();
    ready = true;
    return db;
  }

  async function ping() {
    const t0 = Date.now();
    const database = await connect();
    await database.command({ ping: 1 });
    return { ok: true, latency_ms: Date.now() - t0, error: '' };
  }

  async function findOne({ collection, filter_json, projection_json }) {
    const database = await connect();
    const opts = projection_json ? { projection: JSON.parse(projection_json) } : {};
    const doc = await database.collection(collection).findOne(parseFilter(filter_json), opts);
    return doc ? { found: true, doc_json: JSON.stringify(doc), error: '' } : { found: false, doc_json: '', error: '' };
  }

  async function findMany({ collection, filter_json, sort_json, limit = 50, skip = 0 }) {
    const database = await connect();
    const filter = parseFilter(filter_json);
    const col = database.collection(collection);
    const cursor = col.find(filter);
    if (sort_json) cursor.sort(JSON.parse(sort_json));
    if (skip > 0) cursor.skip(Number(skip));
    cursor.limit(Math.min(Math.max(Number(limit) || 50, 1), 1000));
    const [docs, total] = await Promise.all([cursor.toArray(), col.countDocuments(filter)]);
    return { docs_json: JSON.stringify(docs), total, error: '' };
  }

  async function insertOne({ collection, doc_json }) {
    const database = await connect();
    const doc = JSON.parse(doc_json || '{}');
    const res = await database.collection(collection).insertOne(doc);
    return {
      ok: true,
      inserted_id: String(res.insertedId),
      doc_json: JSON.stringify({ _id: res.insertedId, ...doc }),
      error: '',
    };
  }

  async function updateOne({ collection, filter_json, update_json, upsert = false }) {
    const database = await connect();
    const update = JSON.parse(update_json || '{}');
    const res = await database
      .collection(collection)
      .updateOne(parseFilter(filter_json), update, { upsert: Boolean(upsert) });
    return {
      ok: true,
      matched_count: res.matchedCount || 0,
      modified_count: res.modifiedCount || 0,
      doc_json: '',
      error: '',
    };
  }

  async function deleteOne({ collection, filter_json }) {
    const database = await connect();
    const res = await database.collection(collection).deleteOne(parseFilter(filter_json));
    return { ok: true, deleted_count: res.deletedCount || 0, error: '' };
  }

  async function aggregate({ collection, pipeline_json }) {
    const database = await connect();
    const pipeline = JSON.parse(pipeline_json || '[]');
    const rows = await database.collection(collection).aggregate(pipeline).toArray();
    return { rows_json: JSON.stringify(rows), error: '' };
  }

  return {
    name,
    engine: 'mongodb',
    isReady: () => ready,
    connect,
    ping,
    findOne,
    findMany,
    insertOne,
    updateOne,
    deleteOne,
    aggregate,
    close: () => client.close(),
  };
}

module.exports = { createMongoAdapter };
