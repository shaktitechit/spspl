/**
 * @fileoverview PartyCountries: business rules and persistence.
 */
const { getModels } = require('../../data/mongoRegistry');
const { toPlain } = require('../../utils/mongoJson');
const { ApiError } = require('../../utils/ApiError');
const activityService = require('../activity/activity.service');
const {
  normalizeGeoName,
  extractBulkItems,
  extractBulkDeleteIds,
  parseActiveFlag,
  aggregateActiveRefCounts,
  formatBlockerReason,
  pluralize,
} = require('../parties/partyGeoBulk.util');

function buildListFilter(query = {}) {
  const filter = { deletedAt: null };

  if (query.search) {
    filter.name = { $regex: String(query.search).trim(), $options: 'i' };
  }

  if (query.is_active !== undefined && query.is_active !== '') {
    filter.is_active = query.is_active === 'true' || query.is_active === true;
  } else if (query.status && query.status !== 'all') {
    if (query.status === 'active') filter.is_active = { $ne: false };
    else if (query.status === 'inactive') filter.is_active = false;
  }

  return filter;
}

async function list(query = {}) {
  const { PartyCountry } = getModels();
  const filter = buildListFilter(query);

  const limit = parseInt(query.limit, 10) || 100;
  const page = parseInt(query.page, 10) || 1;
  const skip = (page - 1) * limit;

  const [total, rows] = await Promise.all([
    PartyCountry.countDocuments(filter),
    PartyCountry.find(filter).sort({ name: 1 }).skip(skip).limit(limit).lean(),
  ]);

  return {
    total,
    page,
    limit,
    pages: Math.ceil(total / limit),
    data: rows.map(toPlain),
  };
}

async function get(id) {
  const { PartyCountry } = getModels();
  const record = await PartyCountry.findOne({ _id: id, deletedAt: null }).lean();
  if (!record) throw new ApiError(404, 'Country not found');
  return toPlain(record);
}

async function create(body, user) {
  const { PartyCountry } = getModels();
  const name = String(body.name || '').trim();

  const dup = await PartyCountry.findOne({ name, deletedAt: null }).lean();
  if (dup) throw new ApiError(409, `Country named "${name}" already exists`);

  const doc = new PartyCountry({
    name,
    iso_code: body.iso_code != null ? String(body.iso_code).trim().toUpperCase() : undefined,
    description: body.description,
    is_active: body.is_active !== false,
    created_by: user?._id,
  });

  await doc.save();

  await activityService.create({
    actor: user?._id,
    entity_type: 'party',
    entity_id: doc._id,
    action: 'created',
    message: `Created party country: ${name}`,
  });

  return toPlain(doc.toObject());
}

async function update(id, body, user) {
  const { PartyCountry } = getModels();
  const record = await PartyCountry.findOne({ _id: id, deletedAt: null });
  if (!record) throw new ApiError(404, 'Country not found');

  if (body.name !== undefined) {
    const name = String(body.name || '').trim();
    if (!name) throw new ApiError(400, 'name is required');
    const dup = await PartyCountry.findOne({ name, _id: { $ne: id }, deletedAt: null }).lean();
    if (dup) throw new ApiError(409, `Country named "${name}" already exists`);
    record.name = name;
  }

  if (body.iso_code !== undefined) {
    record.iso_code = body.iso_code != null ? String(body.iso_code).trim().toUpperCase() : '';
  }
  if (body.description !== undefined) record.description = body.description;
  if (body.is_active !== undefined) {
    record.is_active = body.is_active === true || body.is_active === 'true';
  }

  record.updated_by = user?._id;
  await record.save();

  await activityService.create({
    actor: user?._id,
    entity_type: 'party',
    entity_id: id,
    action: 'updated',
    message: `Updated party country: ${record.name}`,
  });

  return toPlain(record.toObject());
}

async function softDelete(id, user) {
  const { PartyCountry, PartyState, Party } = getModels();
  const record = await PartyCountry.findOne({ _id: id, deletedAt: null });
  if (!record) throw new ApiError(404, 'Country not found');

  const childStates = await PartyState.countDocuments({ country: id, deletedAt: null });
  if (childStates > 0) {
    throw new ApiError(409, 'Cannot delete country while states exist under it');
  }

  const partyRefs = await Party.countDocuments({ country_id: id, deletedAt: null });
  if (partyRefs > 0) {
    throw new ApiError(409, 'Cannot delete country while parties reference it');
  }

  record.deletedAt = new Date();
  record.updated_by = user?._id;
  await record.save();

  await activityService.create({
    actor: user?._id,
    entity_type: 'party',
    entity_id: id,
    action: 'deleted',
    message: `Deleted party country: ${record.name}`,
  });

  return { success: true };
}

async function bulkCreate(body, user) {
  const items = extractBulkItems(body, { entityLabel: 'countries' });
  const { PartyCountry } = getModels();

  const existingRows = await PartyCountry.find({ deletedAt: null }).select('name').lean();
  const existingNames = new Set(existingRows.map((r) => normalizeGeoName(r.name)));
  const seenInBatch = new Set();

  const toInsert = [];
  const rowMeta = [];
  const skipped = [];
  const failed = [];

  for (let index = 0; index < items.length; index++) {
    const item = items[index];
    if (!item || typeof item !== 'object') {
      failed.push({ index, name: '', reason: 'Row must be an object' });
      continue;
    }

    const name = item.name != null ? String(item.name).trim() : '';
    if (!name) {
      failed.push({ index, name: '', reason: 'name is required' });
      continue;
    }

    const norm = normalizeGeoName(name);
    if (existingNames.has(norm)) {
      skipped.push({ index, name, reason: `Country "${name}" already exists` });
      continue;
    }
    if (seenInBatch.has(norm)) {
      skipped.push({ index, name, reason: 'Duplicate entry in upload' });
      continue;
    }

    seenInBatch.add(norm);
    const isoRaw = item.iso_code != null ? String(item.iso_code).trim().toUpperCase() : '';
    const descRaw = item.description != null ? String(item.description).trim() : undefined;

    toInsert.push({
      name,
      iso_code: isoRaw || undefined,
      description: descRaw || undefined,
      is_active: parseActiveFlag(item.is_active, true),
      created_by: user?._id,
    });
    rowMeta.push({ index, name });
  }

  let created = [];
  if (toInsert.length > 0) {
    try {
      const inserted = await PartyCountry.insertMany(toInsert, { ordered: false });
      created = inserted.map((doc) => toPlain(doc.toObject()));
    } catch (err) {
      if (err && (err.code === 11000 || Array.isArray(err.writeErrors))) {
        const insertedDocs = Array.isArray(err.insertedDocs) ? err.insertedDocs : [];
        created = insertedDocs.map((doc) => toPlain(doc.toObject ? doc.toObject() : doc));
        for (const we of err.writeErrors || []) {
          const meta = rowMeta[we.index] || { index: we.index, name: '' };
          if (we.code === 11000) {
            skipped.push({
              index: meta.index,
              name: meta.name,
              reason: `Country "${meta.name}" already exists`,
            });
          } else {
            failed.push({
              index: meta.index,
              name: meta.name,
              reason: we.errmsg || 'Insert failed',
            });
          }
        }
      } else {
        throw err;
      }
    }
  }

  if (created.length > 0 && user) {
    await activityService.create({
      actor: user._id,
      entity_type: 'party',
      entity_id: created[0]._id,
      action: 'created',
      message: `Bulk uploaded ${created.length} party ${created.length === 1 ? 'country' : 'countries'}`,
    });
  }

  return {
    createdCount: created.length,
    skippedCount: skipped.length,
    failedCount: failed.length,
    created,
    skipped,
    failed,
  };
}

async function bulkDelete(body, user) {
  const { validObjectIds, validIdStrings, invalidIds } = extractBulkDeleteIds(body);
  if (validObjectIds.length === 0) {
    return {
      deletedCount: 0,
      deletedIds: [],
      blockedCount: 0,
      blocked: [],
      notFoundIds: invalidIds,
    };
  }

  const { PartyCountry, PartyState, Party } = getModels();
  const docs = await PartyCountry.find({ _id: { $in: validObjectIds }, deletedAt: null })
    .select('_id name')
    .lean();

  const foundMap = new Map(docs.map((d) => [String(d._id), d]));
  const notFoundIds = [
    ...invalidIds,
    ...validIdStrings.filter((id) => !foundMap.has(id)),
  ];

  const foundObjectIds = docs.map((d) => d._id);
  const [stateCounts, partyCounts] = await Promise.all([
    aggregateActiveRefCounts(PartyState, 'country', foundObjectIds),
    aggregateActiveRefCounts(Party, 'country_id', foundObjectIds),
  ]);

  const deletableObjectIds = [];
  const deletedIds = [];
  const deletedNames = [];
  const blocked = [];

  for (const doc of docs) {
    const idStr = String(doc._id);
    const statesCount = stateCounts.get(idStr) || 0;
    const partiesCount = partyCounts.get(idStr) || 0;

    if (statesCount > 0 || partiesCount > 0) {
      const parts = [];
      if (statesCount > 0) parts.push(pluralize(statesCount, 'state', 'states'));
      if (partiesCount > 0) parts.push(pluralize(partiesCount, 'party', 'parties'));
      blocked.push({
        id: idStr,
        name: doc.name,
        reason: formatBlockerReason(parts, 'country'),
      });
    } else {
      deletableObjectIds.push(doc._id);
      deletedIds.push(idStr);
      deletedNames.push(doc.name);
    }
  }

  if (deletableObjectIds.length > 0) {
    await PartyCountry.updateMany(
      { _id: { $in: deletableObjectIds }, deletedAt: null },
      { $set: { deletedAt: new Date(), updated_by: user?._id } }
    );

    if (user) {
      const preview =
        deletedNames.length > 10
          ? `${deletedNames.slice(0, 10).join(', ')} (+${deletedNames.length - 10} more)`
          : deletedNames.join(', ');
      await activityService.create({
        actor: user._id,
        entity_type: 'party',
        entity_id: deletedIds[0],
        action: 'deleted',
        message: `Bulk deleted ${deletedIds.length} party ${deletedIds.length === 1 ? 'country' : 'countries'}: ${preview}`,
      });
    }
  }

  return {
    deletedCount: deletedIds.length,
    deletedIds,
    blockedCount: blocked.length,
    blocked,
    notFoundIds,
  };
}

module.exports = { list, get, create, update, softDelete, bulkCreate, bulkDelete };
