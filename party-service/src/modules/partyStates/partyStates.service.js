/**
 * @fileoverview PartyStates: business rules and persistence.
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
  isObjectIdString,
  aggregateActiveRefCounts,
  formatBlockerReason,
  pluralize,
} = require('../parties/partyGeoBulk.util');

function buildListFilter(query = {}) {
  const filter = { deletedAt: null };

  if (query.country_id) {
    filter.country = query.country_id;
  }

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
  const { PartyState } = getModels();
  const filter = buildListFilter(query);

  const limit = parseInt(query.limit, 10) || 100;
  const page = parseInt(query.page, 10) || 1;
  const skip = (page - 1) * limit;

  const [total, rows] = await Promise.all([
    PartyState.countDocuments(filter),
    PartyState.find(filter)
      .sort({ name: 1 })
      .skip(skip)
      .limit(limit)
      .populate('country')
      .lean(),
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
  const { PartyState } = getModels();
  const record = await PartyState.findOne({ _id: id, deletedAt: null }).populate('country').lean();
  if (!record) throw new ApiError(404, 'State not found');
  return toPlain(record);
}

async function assertCountryExists(countryId) {
  const { PartyCountry } = getModels();
  const country = await PartyCountry.findOne({ _id: countryId, deletedAt: null }).lean();
  if (!country) throw new ApiError(400, 'Invalid country');
  return country;
}

async function create(body, user) {
  const { PartyState } = getModels();
  const name = String(body.name || '').trim();
  const countryId = String(body.country || '').trim();

  await assertCountryExists(countryId);

  const dup = await PartyState.findOne({ name, country: countryId, deletedAt: null }).lean();
  if (dup) throw new ApiError(409, `State named "${name}" already exists in this country`);

  const doc = new PartyState({
    name,
    country: countryId,
    description: body.description,
    is_active: body.is_active !== false,
    created_by: user?._id,
  });

  await doc.save();
  const populated = await PartyState.findById(doc._id).populate('country').lean();

  await activityService.create({
    actor: user?._id,
    entity_type: 'party',
    entity_id: doc._id,
    action: 'created',
    message: `Created party state: ${name}`,
  });

  return toPlain(populated);
}

async function update(id, body, user) {
  const { PartyState } = getModels();
  const record = await PartyState.findOne({ _id: id, deletedAt: null });
  if (!record) throw new ApiError(404, 'State not found');

  let countryId = record.country;

  if (body.country !== undefined) {
    countryId = String(body.country || '').trim();
    if (!countryId) throw new ApiError(400, 'country is required');
    await assertCountryExists(countryId);
    record.country = countryId;
  }

  if (body.name !== undefined) {
    const name = String(body.name || '').trim();
    if (!name) throw new ApiError(400, 'name is required');
    const dup = await PartyState.findOne({
      name,
      country: countryId,
      _id: { $ne: id },
      deletedAt: null,
    }).lean();
    if (dup) throw new ApiError(409, `State named "${name}" already exists in this country`);
    record.name = name;
  }

  if (body.description !== undefined) record.description = body.description;
  if (body.is_active !== undefined) {
    record.is_active = body.is_active === true || body.is_active === 'true';
  }

  record.updated_by = user?._id;
  await record.save();

  const populated = await PartyState.findById(record._id).populate('country').lean();

  await activityService.create({
    actor: user?._id,
    entity_type: 'party',
    entity_id: id,
    action: 'updated',
    message: `Updated party state: ${record.name}`,
  });

  return toPlain(populated);
}

async function softDelete(id, user) {
  const { PartyState, PartyDistrict, PartyCity, Party } = getModels();
  const record = await PartyState.findOne({ _id: id, deletedAt: null });
  if (!record) throw new ApiError(404, 'State not found');

  const childDistricts = await PartyDistrict.countDocuments({ state: id, deletedAt: null });
  if (childDistricts > 0) {
    throw new ApiError(409, 'Cannot delete state while districts exist under it');
  }

  const childCities = await PartyCity.countDocuments({ state: id, deletedAt: null });
  if (childCities > 0) {
    throw new ApiError(409, 'Cannot delete state while cities/towns exist under it');
  }

  const partyRefs = await Party.countDocuments({ state_id: id, deletedAt: null });
  if (partyRefs > 0) {
    throw new ApiError(409, 'Cannot delete state while parties reference it');
  }

  record.deletedAt = new Date();
  record.updated_by = user?._id;
  await record.save();

  await activityService.create({
    actor: user?._id,
    entity_type: 'party',
    entity_id: id,
    action: 'deleted',
    message: `Deleted party state: ${record.name}`,
  });

  return { success: true };
}

async function bulkCreate(body, user) {
  const items = extractBulkItems(body, { entityLabel: 'states' });
  const { PartyState, PartyCountry } = getModels();

  const [countries, existingStates] = await Promise.all([
    PartyCountry.find({ deletedAt: null }).select('_id name iso_code').lean(),
    PartyState.find({ deletedAt: null }).select('name country').lean(),
  ]);

  const countryById = new Map();
  const countryByNorm = new Map();
  const countryByIso = new Map();
  for (const c of countries) {
    const idStr = String(c._id);
    countryById.set(idStr, c);
    countryByNorm.set(normalizeGeoName(c.name), c);
    if (c.iso_code) countryByIso.set(normalizeGeoName(c.iso_code), c);
  }

  const existingKeys = new Set(
    existingStates.map((s) => `${String(s.country)}::${normalizeGeoName(s.name)}`)
  );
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

    const countryRaw =
      item.country != null && String(item.country).trim() !== ''
        ? String(item.country).trim()
        : item.country_id != null && String(item.country_id).trim() !== ''
          ? String(item.country_id).trim()
          : item.country_name != null && String(item.country_name).trim() !== ''
            ? String(item.country_name).trim()
            : '';

    if (!countryRaw) {
      failed.push({ index, name, reason: 'country is required' });
      continue;
    }

    let countryDoc = null;
    if (isObjectIdString(countryRaw)) {
      countryDoc = countryById.get(countryRaw) || null;
    } else {
      const cNorm = normalizeGeoName(countryRaw);
      countryDoc = countryByNorm.get(cNorm) || countryByIso.get(cNorm) || null;
    }

    if (!countryDoc) {
      failed.push({ index, name, reason: `Country "${countryRaw}" not found` });
      continue;
    }

    const countryIdStr = String(countryDoc._id);
    const key = `${countryIdStr}::${normalizeGeoName(name)}`;
    if (existingKeys.has(key)) {
      skipped.push({
        index,
        name,
        reason: `State "${name}" already exists in ${countryDoc.name}`,
      });
      continue;
    }
    if (seenInBatch.has(key)) {
      skipped.push({ index, name, reason: 'Duplicate entry in upload' });
      continue;
    }

    seenInBatch.add(key);
    const descRaw = item.description != null ? String(item.description).trim() : undefined;

    toInsert.push({
      name,
      country: countryDoc._id,
      description: descRaw || undefined,
      is_active: parseActiveFlag(item.is_active, true),
      created_by: user?._id,
    });
    rowMeta.push({ index, name, countryName: countryDoc.name });
  }

  let created = [];
  if (toInsert.length > 0) {
    let insertedIds = [];
    try {
      const inserted = await PartyState.insertMany(toInsert, { ordered: false });
      insertedIds = inserted.map((doc) => doc._id);
    } catch (err) {
      if (err && (err.code === 11000 || Array.isArray(err.writeErrors))) {
        const insertedDocs = Array.isArray(err.insertedDocs) ? err.insertedDocs : [];
        insertedIds = insertedDocs.map((doc) => doc._id);
        for (const we of err.writeErrors || []) {
          const meta = rowMeta[we.index] || { index: we.index, name: '', countryName: '' };
          if (we.code === 11000) {
            skipped.push({
              index: meta.index,
              name: meta.name,
              reason: `State "${meta.name}" already exists in ${meta.countryName || 'this country'}`,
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

    if (insertedIds.length > 0) {
      const populated = await PartyState.find({ _id: { $in: insertedIds } })
        .populate('country')
        .lean();
      created = populated.map(toPlain);
    }
  }

  if (created.length > 0 && user) {
    await activityService.create({
      actor: user._id,
      entity_type: 'party',
      entity_id: created[0]._id,
      action: 'created',
      message: `Bulk uploaded ${created.length} party ${created.length === 1 ? 'state' : 'states'}`,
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

  const { PartyState, PartyDistrict, PartyCity, Party } = getModels();
  const docs = await PartyState.find({ _id: { $in: validObjectIds }, deletedAt: null })
    .select('_id name')
    .lean();

  const foundMap = new Map(docs.map((d) => [String(d._id), d]));
  const notFoundIds = [
    ...invalidIds,
    ...validIdStrings.filter((id) => !foundMap.has(id)),
  ];

  const foundObjectIds = docs.map((d) => d._id);
  const [districtCounts, cityCounts, partyCounts] = await Promise.all([
    aggregateActiveRefCounts(PartyDistrict, 'state', foundObjectIds),
    aggregateActiveRefCounts(PartyCity, 'state', foundObjectIds),
    aggregateActiveRefCounts(Party, 'state_id', foundObjectIds),
  ]);

  const deletableObjectIds = [];
  const deletedIds = [];
  const deletedNames = [];
  const blocked = [];

  for (const doc of docs) {
    const idStr = String(doc._id);
    const dCount = districtCounts.get(idStr) || 0;
    const cCount = cityCounts.get(idStr) || 0;
    const pCount = partyCounts.get(idStr) || 0;

    if (dCount > 0 || cCount > 0 || pCount > 0) {
      const parts = [];
      if (dCount > 0) parts.push(pluralize(dCount, 'district', 'districts'));
      if (cCount > 0) parts.push(pluralize(cCount, 'city/town', 'cities/towns'));
      if (pCount > 0) parts.push(pluralize(pCount, 'party', 'parties'));
      blocked.push({
        id: idStr,
        name: doc.name,
        reason: formatBlockerReason(parts, 'state'),
      });
    } else {
      deletableObjectIds.push(doc._id);
      deletedIds.push(idStr);
      deletedNames.push(doc.name);
    }
  }

  if (deletableObjectIds.length > 0) {
    await PartyState.updateMany(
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
        message: `Bulk deleted ${deletedIds.length} party ${deletedIds.length === 1 ? 'state' : 'states'}: ${preview}`,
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
