/**
 * @fileoverview PartyDistricts: business rules and persistence.
 */
const { getModels } = require('../../data/mongoRegistry');
const { toPlain } = require('../../utils/mongoJson');
const { ApiError } = require('../../utils/ApiError');
const activityService = require('../activity/activity.service');
const indiaGeoAliases = require('../../data/indiaGeoAliases.json');
const { resolveStateAlias } = require('../parties/partyGeo.resolve');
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

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildListFilter(query = {}) {
  const filter = { deletedAt: null };

  if (query.state_id) {
    filter.state = query.state_id;
  }

  if (query.search && String(query.search).trim()) {
    const rx = new RegExp(escapeRegex(String(query.search).trim()), 'i');
    filter.$or = [{ name: rx }, { code: rx }];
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
  const { PartyDistrict, PartyState } = getModels();
  const filter = buildListFilter(query);

  if (!query.state_id && query.country_id) {
    const stateIds = await PartyState.find({
      country: query.country_id,
      deletedAt: null,
    }).distinct('_id');
    filter.state = { $in: stateIds };
  }

  const limit = parseInt(query.limit, 10) || 100;
  const page = parseInt(query.page, 10) || 1;
  const skip = (page - 1) * limit;

  const [total, rows] = await Promise.all([
    PartyDistrict.countDocuments(filter),
    PartyDistrict.find(filter)
      .sort({ name: 1 })
      .skip(skip)
      .limit(limit)
      .populate({ path: 'state', populate: { path: 'country' } })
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
  const { PartyDistrict } = getModels();
  const record = await PartyDistrict.findOne({ _id: id, deletedAt: null })
    .populate({ path: 'state', populate: { path: 'country' } })
    .lean();
  if (!record) throw new ApiError(404, 'District not found');
  return toPlain(record);
}

async function assertStateExists(stateId) {
  const { PartyState } = getModels();
  const state = await PartyState.findOne({ _id: stateId, deletedAt: null }).lean();
  if (!state) throw new ApiError(400, 'Invalid state');
  return state;
}

async function create(body, user) {
  const { PartyDistrict } = getModels();
  const name = String(body.name || '').trim();
  const stateId = String(body.state || '').trim();

  await assertStateExists(stateId);

  const dup = await PartyDistrict.findOne({
    name: new RegExp(`^${escapeRegex(name)}$`, 'i'),
    state: stateId,
    deletedAt: null,
  }).lean();
  if (dup) throw new ApiError(409, `District named "${name}" already exists in this state`);

  const doc = new PartyDistrict({
    name,
    state: stateId,
    code: body.code != null && String(body.code).trim() ? String(body.code).trim().toUpperCase() : undefined,
    description: body.description,
    is_active: body.is_active !== false,
    created_by: user?._id,
  });

  await doc.save();
  const populated = await PartyDistrict.findById(doc._id)
    .populate({ path: 'state', populate: { path: 'country' } })
    .lean();

  await activityService.create({
    actor: user?._id,
    entity_type: 'party',
    entity_id: doc._id,
    action: 'created',
    message: `Created party district: ${name}`,
  });

  return toPlain(populated);
}

async function update(id, body, user) {
  const { PartyDistrict, PartyCity, Party } = getModels();
  const record = await PartyDistrict.findOne({ _id: id, deletedAt: null });
  if (!record) throw new ApiError(404, 'District not found');

  let stateId = String(record.state);

  if (body.state !== undefined) {
    const nextStateId = String(body.state || '').trim();
    if (!nextStateId) throw new ApiError(400, 'state is required');
    if (nextStateId !== stateId) {
      await assertStateExists(nextStateId);
      const [childCities, partyRefs] = await Promise.all([
        PartyCity.countDocuments({ district: id, deletedAt: null }),
        Party.countDocuments({ district_id: id, deletedAt: null }),
      ]);
      if (childCities > 0 || partyRefs > 0) {
        throw new ApiError(
          409,
          'Cannot move district to another state while cities/towns or parties reference it'
        );
      }
      stateId = nextStateId;
      record.state = nextStateId;
    }
  }

  if (body.name !== undefined) {
    const name = String(body.name || '').trim();
    if (!name) throw new ApiError(400, 'name is required');
    const dup = await PartyDistrict.findOne({
      name: new RegExp(`^${escapeRegex(name)}$`, 'i'),
      state: stateId,
      _id: { $ne: id },
      deletedAt: null,
    }).lean();
    if (dup) throw new ApiError(409, `District named "${name}" already exists in this state`);
    record.name = name;
  }

  if (body.code !== undefined) {
    record.code = body.code != null ? String(body.code).trim().toUpperCase() : '';
  }
  if (body.description !== undefined) record.description = body.description;
  if (body.is_active !== undefined) {
    record.is_active = body.is_active === true || body.is_active === 'true';
  }

  record.updated_by = user?._id;
  await record.save();

  const populated = await PartyDistrict.findById(record._id)
    .populate({ path: 'state', populate: { path: 'country' } })
    .lean();

  await activityService.create({
    actor: user?._id,
    entity_type: 'party',
    entity_id: id,
    action: 'updated',
    message: `Updated party district: ${record.name}`,
  });

  return toPlain(populated);
}

async function softDelete(id, user) {
  const { PartyDistrict, PartyCity, Party } = getModels();
  const record = await PartyDistrict.findOne({ _id: id, deletedAt: null });
  if (!record) throw new ApiError(404, 'District not found');

  const childCities = await PartyCity.countDocuments({ district: id, deletedAt: null });
  if (childCities > 0) {
    throw new ApiError(409, 'Cannot delete district while cities/towns exist under it');
  }

  const partyRefs = await Party.countDocuments({ district_id: id, deletedAt: null });
  if (partyRefs > 0) {
    throw new ApiError(409, 'Cannot delete district while parties reference it');
  }

  record.deletedAt = new Date();
  record.updated_by = user?._id;
  await record.save();

  await activityService.create({
    actor: user?._id,
    entity_type: 'party',
    entity_id: id,
    action: 'deleted',
    message: `Deleted party district: ${record.name}`,
  });

  return { success: true };
}

async function bulkCreate(body, user) {
  const items = extractBulkItems(body, { entityLabel: 'districts' });
  const { PartyCountry, PartyState, PartyDistrict } = getModels();

  const [countries, states, existingDistricts] = await Promise.all([
    PartyCountry.find({ deletedAt: null }).select('_id name iso_code').lean(),
    PartyState.find({ deletedAt: null }).select('_id name country').lean(),
    PartyDistrict.find({ deletedAt: null }).select('name state').lean(),
  ]);

  const countryById = new Map();
  const countryByNorm = new Map();
  const countryByIso = new Map();
  for (const c of countries) {
    countryById.set(String(c._id), c);
    countryByNorm.set(normalizeGeoName(c.name), c);
    if (c.iso_code) countryByIso.set(normalizeGeoName(c.iso_code), c);
  }

  const stateById = new Map();
  const statesByNorm = new Map();
  const stateByCountryAndNorm = new Map();
  for (const s of states) {
    const sid = String(s._id);
    const cid = String(s.country);
    const sNorm = normalizeGeoName(s.name);
    stateById.set(sid, s);
    if (!statesByNorm.has(sNorm)) statesByNorm.set(sNorm, []);
    statesByNorm.get(sNorm).push(s);
    stateByCountryAndNorm.set(`${cid}::${sNorm}`, s);
  }

  const existingKeys = new Set(
    existingDistricts.map((d) => `${String(d.state)}::${normalizeGeoName(d.name)}`)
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

    let countryDoc = null;
    if (countryRaw) {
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
    }

    const stateRaw =
      item.state != null && String(item.state).trim() !== ''
        ? String(item.state).trim()
        : item.state_id != null && String(item.state_id).trim() !== ''
          ? String(item.state_id).trim()
          : item.state_name != null && String(item.state_name).trim() !== ''
            ? String(item.state_name).trim()
            : '';

    if (!stateRaw) {
      failed.push({ index, name, reason: 'state is required' });
      continue;
    }

    let stateDoc = null;
    if (isObjectIdString(stateRaw)) {
      stateDoc = stateById.get(stateRaw) || null;
      if (!stateDoc) {
        failed.push({ index, name, reason: `State "${stateRaw}" not found` });
        continue;
      }
      if (countryDoc && String(stateDoc.country) !== String(countryDoc._id)) {
        failed.push({
          index,
          name,
          reason: `State "${stateDoc.name}" does not belong to country "${countryDoc.name}"`,
        });
        continue;
      }
    } else {
      const canonicalState = resolveStateAlias(stateRaw, indiaGeoAliases.states);
      const sNorm = normalizeGeoName(canonicalState);
      const rawNorm = normalizeGeoName(stateRaw);
      if (countryDoc) {
        const cid = String(countryDoc._id);
        stateDoc =
          stateByCountryAndNorm.get(`${cid}::${sNorm}`) ||
          stateByCountryAndNorm.get(`${cid}::${rawNorm}`) ||
          null;
        if (!stateDoc) {
          failed.push({
            index,
            name,
            reason: `State "${stateRaw}" not found in ${countryDoc.name}`,
          });
          continue;
        }
      } else {
        const matches = statesByNorm.get(sNorm) || statesByNorm.get(rawNorm) || [];
        if (matches.length === 0) {
          failed.push({ index, name, reason: `State "${stateRaw}" not found` });
          continue;
        }
        if (matches.length > 1) {
          failed.push({
            index,
            name,
            reason: `State "${stateRaw}" matches multiple countries; please specify country`,
          });
          continue;
        }
        stateDoc = matches[0];
      }
    }

    const stateIdStr = String(stateDoc._id);
    const key = `${stateIdStr}::${normalizeGeoName(name)}`;
    if (existingKeys.has(key)) {
      skipped.push({
        index,
        name,
        reason: `District "${name}" already exists in ${stateDoc.name}`,
      });
      continue;
    }
    if (seenInBatch.has(key)) {
      skipped.push({ index, name, reason: 'Duplicate entry in upload' });
      continue;
    }

    seenInBatch.add(key);
    const codeRaw = item.code != null ? String(item.code).trim().toUpperCase() : '';
    const descRaw = item.description != null ? String(item.description).trim() : undefined;

    toInsert.push({
      name,
      state: stateDoc._id,
      code: codeRaw || undefined,
      description: descRaw || undefined,
      is_active: parseActiveFlag(item.is_active, true),
      created_by: user?._id,
    });
    rowMeta.push({ index, name, stateName: stateDoc.name });
  }

  let created = [];
  if (toInsert.length > 0) {
    let insertedIds = [];
    try {
      const inserted = await PartyDistrict.insertMany(toInsert, { ordered: false });
      insertedIds = inserted.map((doc) => doc._id);
    } catch (err) {
      if (err && (err.code === 11000 || Array.isArray(err.writeErrors))) {
        const insertedDocs = Array.isArray(err.insertedDocs) ? err.insertedDocs : [];
        insertedIds = insertedDocs.map((doc) => doc._id);
        for (const we of err.writeErrors || []) {
          const meta = rowMeta[we.index] || { index: we.index, name: '', stateName: '' };
          if (we.code === 11000) {
            skipped.push({
              index: meta.index,
              name: meta.name,
              reason: `District "${meta.name}" already exists in ${meta.stateName || 'this state'}`,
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
      const populated = await PartyDistrict.find({ _id: { $in: insertedIds } })
        .populate({ path: 'state', populate: { path: 'country' } })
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
      message: `Bulk uploaded ${created.length} party ${created.length === 1 ? 'district' : 'districts'}`,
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

  const { PartyDistrict, PartyCity, Party } = getModels();
  const docs = await PartyDistrict.find({ _id: { $in: validObjectIds }, deletedAt: null })
    .select('_id name')
    .lean();

  const foundMap = new Map(docs.map((d) => [String(d._id), d]));
  const notFoundIds = [
    ...invalidIds,
    ...validIdStrings.filter((id) => !foundMap.has(id)),
  ];

  const foundObjectIds = docs.map((d) => d._id);
  const [cityCounts, partyCounts] = await Promise.all([
    aggregateActiveRefCounts(PartyCity, 'district', foundObjectIds),
    aggregateActiveRefCounts(Party, 'district_id', foundObjectIds),
  ]);

  const deletableObjectIds = [];
  const deletedIds = [];
  const deletedNames = [];
  const blocked = [];

  for (const doc of docs) {
    const idStr = String(doc._id);
    const cCount = cityCounts.get(idStr) || 0;
    const pCount = partyCounts.get(idStr) || 0;

    if (cCount > 0 || pCount > 0) {
      const parts = [];
      if (cCount > 0) parts.push(pluralize(cCount, 'city/town', 'cities/towns'));
      if (pCount > 0) parts.push(pluralize(pCount, 'party', 'parties'));
      blocked.push({
        id: idStr,
        name: doc.name,
        reason: formatBlockerReason(parts, 'district'),
      });
    } else {
      deletableObjectIds.push(doc._id);
      deletedIds.push(idStr);
      deletedNames.push(doc.name);
    }
  }

  if (deletableObjectIds.length > 0) {
    await PartyDistrict.updateMany(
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
        message: `Bulk deleted ${deletedIds.length} party ${deletedIds.length === 1 ? 'district' : 'districts'}: ${preview}`,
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
