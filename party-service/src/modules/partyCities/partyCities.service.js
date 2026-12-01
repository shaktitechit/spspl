/**
 * @fileoverview PartyCities: business rules and persistence (Cities / Towns under State & District).
 */
const { getModels } = require('../../data/mongoRegistry');
const { toPlain } = require('../../utils/mongoJson');
const { ApiError } = require('../../utils/ApiError');
const activityService = require('../activity/activity.service');
const indiaGeoAliases = require('../../data/indiaGeoAliases.json');
const { resolveStateAlias, resolveDistrictAlias } = require('../parties/partyGeo.resolve');
const { VALID_LOCALITY_TYPES } = require('./partyCities.validation');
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

const CITY_POPULATE = [
  { path: 'state', populate: { path: 'country' } },
  { path: 'district', populate: { path: 'state', populate: { path: 'country' } } },
];

function buildListFilter(query = {}) {
  const filter = { deletedAt: null };

  if (query.unassigned_district === 'true' || query.unassigned_district === true) {
    filter.district = null;
  } else if (query.district_id) {
    filter.district = query.district_id;
  }

  if (query.state_id) {
    filter.state = query.state_id;
  }

  if (query.locality_type && ['city', 'town', 'other'].includes(String(query.locality_type))) {
    filter.locality_type = String(query.locality_type);
  }

  if (query.search && String(query.search).trim()) {
    filter.name = { $regex: escapeRegex(String(query.search).trim()), $options: 'i' };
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
  const { PartyCity, PartyState } = getModels();
  const filter = buildListFilter(query);

  if (!query.state_id && !query.district_id && query.country_id) {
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
    PartyCity.countDocuments(filter),
    PartyCity.find(filter)
      .sort({ name: 1 })
      .skip(skip)
      .limit(limit)
      .populate(CITY_POPULATE)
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
  const { PartyCity } = getModels();
  const record = await PartyCity.findOne({ _id: id, deletedAt: null })
    .populate(CITY_POPULATE)
    .lean();
  if (!record) throw new ApiError(404, 'City / Town not found');
  return toPlain(record);
}

async function assertStateExists(stateId) {
  const { PartyState } = getModels();
  const state = await PartyState.findOne({ _id: stateId, deletedAt: null }).lean();
  if (!state) throw new ApiError(400, 'Invalid state');
  return state;
}

async function assertDistrictExists(districtId) {
  const { PartyDistrict } = getModels();
  const district = await PartyDistrict.findOne({ _id: districtId, deletedAt: null }).lean();
  if (!district) throw new ApiError(400, 'Invalid district');
  return district;
}

async function create(body, user) {
  const { PartyCity, PartyDistrict } = getModels();
  const name = String(body.name || '').trim();
  let stateId = body.state != null ? String(body.state).trim() : '';
  let districtId = body.district != null && body.district !== '' ? String(body.district).trim() : null;

  if (districtId) {
    const districtDoc = await assertDistrictExists(districtId);
    const districtStateId = String(districtDoc.state);
    if (stateId && stateId !== districtStateId) {
      throw new ApiError(400, 'district does not belong to the selected state');
    }
    stateId = districtStateId;
  }

  if (!stateId) {
    throw new ApiError(400, 'state is required');
  }
  await assertStateExists(stateId);

  if (!districtId) {
    const activeDistrictsInState = await PartyDistrict.countDocuments({
      state: stateId,
      is_active: { $ne: false },
      deletedAt: null,
    });
    if (activeDistrictsInState > 0) {
      throw new ApiError(400, 'District is required for cities/towns in this state');
    }
  }

  const dupFilter = districtId
    ? { name: new RegExp(`^${escapeRegex(name)}$`, 'i'), district: districtId, deletedAt: null }
    : { name: new RegExp(`^${escapeRegex(name)}$`, 'i'), state: stateId, district: null, deletedAt: null };
  const dup = await PartyCity.findOne(dupFilter).lean();
  if (dup) {
    throw new ApiError(
      409,
      districtId
        ? `City / Town named "${name}" already exists in this district`
        : `City / Town named "${name}" already exists in this state`
    );
  }

  const doc = new PartyCity({
    name,
    state: stateId,
    district: districtId || null,
    locality_type: body.locality_type && ['city', 'town', 'other'].includes(body.locality_type) ? body.locality_type : 'city',
    description: body.description,
    is_active: body.is_active !== false,
    created_by: user?._id,
  });

  await doc.save();
  const populated = await PartyCity.findById(doc._id).populate(CITY_POPULATE).lean();

  await activityService.create({
    actor: user?._id,
    entity_type: 'party',
    entity_id: doc._id,
    action: 'created',
    message: `Created party city/town: ${name}`,
  });

  return toPlain(populated);
}

async function update(id, body, user) {
  const { PartyCity } = getModels();
  const record = await PartyCity.findOne({ _id: id, deletedAt: null });
  if (!record) throw new ApiError(404, 'City / Town not found');

  let stateId = String(record.state);
  let districtId = record.district ? String(record.district) : null;

  if (body.state !== undefined) {
    stateId = String(body.state || '').trim();
    if (!stateId) throw new ApiError(400, 'state is required');
    await assertStateExists(stateId);
    if (String(record.state) !== stateId && body.district === undefined) {
      districtId = null;
    }
    record.state = stateId;
  }

  if (body.district !== undefined) {
    const rawDistrict = body.district != null && body.district !== '' ? String(body.district).trim() : null;
    if (rawDistrict) {
      const districtDoc = await assertDistrictExists(rawDistrict);
      const districtStateId = String(districtDoc.state);
      if (body.state !== undefined && stateId !== districtStateId) {
        throw new ApiError(400, 'district does not belong to the selected state');
      }
      stateId = districtStateId;
      record.state = stateId;
      districtId = rawDistrict;
    } else {
      districtId = null;
    }
    record.district = districtId;
  } else if (districtId) {
    const existingDistrict = await assertDistrictExists(districtId);
    if (String(existingDistrict.state) !== stateId) {
      throw new ApiError(400, 'district does not belong to the selected state');
    }
  }

  const nextName = body.name !== undefined ? String(body.name || '').trim() : record.name;
  if (!nextName) throw new ApiError(400, 'name is required');

  const dupFilter = districtId
    ? {
        name: new RegExp(`^${escapeRegex(nextName)}$`, 'i'),
        district: districtId,
        _id: { $ne: id },
        deletedAt: null,
      }
    : {
        name: new RegExp(`^${escapeRegex(nextName)}$`, 'i'),
        state: stateId,
        district: null,
        _id: { $ne: id },
        deletedAt: null,
      };
  const dup = await PartyCity.findOne(dupFilter).lean();
  if (dup) {
    throw new ApiError(
      409,
      districtId
        ? `City / Town named "${nextName}" already exists in this district`
        : `City / Town named "${nextName}" already exists in this state`
    );
  }
  record.name = nextName;

  if (body.locality_type !== undefined && ['city', 'town', 'other'].includes(String(body.locality_type))) {
    record.locality_type = String(body.locality_type);
  }
  if (body.description !== undefined) record.description = body.description;
  if (body.is_active !== undefined) {
    record.is_active = body.is_active === true || body.is_active === 'true';
  }

  record.updated_by = user?._id;
  await record.save();

  const populated = await PartyCity.findById(record._id).populate(CITY_POPULATE).lean();

  await activityService.create({
    actor: user?._id,
    entity_type: 'party',
    entity_id: id,
    action: 'updated',
    message: `Updated party city/town: ${record.name}`,
  });

  return toPlain(populated);
}

async function softDelete(id, user) {
  const { PartyCity, Party } = getModels();
  const record = await PartyCity.findOne({ _id: id, deletedAt: null });
  if (!record) throw new ApiError(404, 'City / Town not found');

  const partyRefs = await Party.countDocuments({ city_id: id, deletedAt: null });
  if (partyRefs > 0) {
    throw new ApiError(409, 'Cannot delete city/town while parties reference it');
  }

  record.deletedAt = new Date();
  record.updated_by = user?._id;
  await record.save();

  await activityService.create({
    actor: user?._id,
    entity_type: 'party',
    entity_id: id,
    action: 'deleted',
    message: `Deleted party city/town: ${record.name}`,
  });

  return { success: true };
}

async function bulkCreate(body, user) {
  const items = extractBulkItems(body, { entityLabel: 'cities/towns' });
  const { PartyCountry, PartyState, PartyDistrict, PartyCity } = getModels();

  const [countries, states, districts, existingCities] = await Promise.all([
    PartyCountry.find({ deletedAt: null }).select('_id name iso_code').lean(),
    PartyState.find({ deletedAt: null }).select('_id name country').lean(),
    PartyDistrict.find({ deletedAt: null }).select('_id name state is_active').lean(),
    PartyCity.find({ deletedAt: null }).select('name state district').lean(),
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

  const districtById = new Map();
  const districtsByNorm = new Map();
  const districtByStateAndNorm = new Map();
  const statesWithActiveDistricts = new Set();
  for (const d of districts) {
    const did = String(d._id);
    const sid = String(d.state);
    const dNorm = normalizeGeoName(d.name);
    districtById.set(did, d);
    if (!districtsByNorm.has(dNorm)) districtsByNorm.set(dNorm, []);
    districtsByNorm.get(dNorm).push(d);
    districtByStateAndNorm.set(`${sid}::${dNorm}`, d);
    if (d.is_active !== false) {
      statesWithActiveDistricts.add(sid);
    }
  }

  const existingKeys = new Set();
  for (const c of existingCities) {
    const cNorm = normalizeGeoName(c.name);
    if (c.district) {
      existingKeys.add(`d::${String(c.district)}::${cNorm}`);
    } else {
      existingKeys.add(`s::${String(c.state)}::${cNorm}`);
    }
  }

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

    const localityRaw =
      item.locality_type != null && String(item.locality_type).trim() !== ''
        ? String(item.locality_type).trim().toLowerCase()
        : 'city';
    if (!VALID_LOCALITY_TYPES.has(localityRaw)) {
      failed.push({
        index,
        name,
        reason: `Invalid locality_type "${localityRaw}" (expected city, town, or other)`,
      });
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

    const districtRaw =
      item.district != null && String(item.district).trim() !== ''
        ? String(item.district).trim()
        : item.district_id != null && String(item.district_id).trim() !== ''
          ? String(item.district_id).trim()
          : item.district_name != null && String(item.district_name).trim() !== ''
            ? String(item.district_name).trim()
            : '';

    if (!stateRaw && !districtRaw) {
      failed.push({ index, name, reason: 'state or district is required' });
      continue;
    }

    // 1. Resolve state if supplied
    let stateDoc = null;
    if (stateRaw) {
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
    }

    // 2. Resolve district if supplied
    let districtDoc = null;
    if (districtRaw) {
      if (isObjectIdString(districtRaw)) {
        districtDoc = districtById.get(districtRaw) || null;
        if (!districtDoc) {
          failed.push({ index, name, reason: `District "${districtRaw}" not found` });
          continue;
        }
        if (stateDoc && String(districtDoc.state) !== String(stateDoc._id)) {
          failed.push({
            index,
            name,
            reason: `District "${districtDoc.name}" does not belong to state "${stateDoc.name}"`,
          });
          continue;
        }
        if (!stateDoc) {
          stateDoc = stateById.get(String(districtDoc.state)) || null;
        }
      } else {
        const canonicalDistrict = resolveDistrictAlias(districtRaw, indiaGeoAliases.districts);
        const dNorm = normalizeGeoName(canonicalDistrict);
        const rawNorm = normalizeGeoName(districtRaw);
        if (stateDoc) {
          const sid = String(stateDoc._id);
          districtDoc =
            districtByStateAndNorm.get(`${sid}::${dNorm}`) ||
            districtByStateAndNorm.get(`${sid}::${rawNorm}`) ||
            null;
          if (!districtDoc) {
            failed.push({
              index,
              name,
              reason: `District "${districtRaw}" not found in ${stateDoc.name}`,
            });
            continue;
          }
        } else {
          const matches = districtsByNorm.get(dNorm) || districtsByNorm.get(rawNorm) || [];
          if (matches.length === 0) {
            failed.push({ index, name, reason: `District "${districtRaw}" not found` });
            continue;
          }
          if (matches.length > 1) {
            failed.push({
              index,
              name,
              reason: `District "${districtRaw}" matches multiple states; please specify state`,
            });
            continue;
          }
          districtDoc = matches[0];
          stateDoc = stateById.get(String(districtDoc.state)) || null;
        }
      }
    }

    if (!stateDoc) {
      failed.push({ index, name, reason: 'Valid state is required' });
      continue;
    }

    const stateIdStr = String(stateDoc._id);
    if (!districtDoc && statesWithActiveDistricts.has(stateIdStr)) {
      failed.push({
        index,
        name,
        reason: `District is required for cities/towns in ${stateDoc.name}`,
      });
      continue;
    }

    const nameNorm = normalizeGeoName(name);
    const key = districtDoc
      ? `d::${String(districtDoc._id)}::${nameNorm}`
      : `s::${stateIdStr}::${nameNorm}`;
    const scopeLabel = districtDoc ? districtDoc.name : stateDoc.name;

    if (existingKeys.has(key)) {
      skipped.push({
        index,
        name,
        reason: `City / Town "${name}" already exists in ${scopeLabel}`,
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
      state: stateDoc._id,
      district: districtDoc ? districtDoc._id : null,
      locality_type: localityRaw,
      description: descRaw || undefined,
      is_active: parseActiveFlag(item.is_active, true),
      created_by: user?._id,
    });
    rowMeta.push({ index, name, scopeLabel });
  }

  let created = [];
  if (toInsert.length > 0) {
    let insertedIds = [];
    try {
      const inserted = await PartyCity.insertMany(toInsert, { ordered: false });
      insertedIds = inserted.map((doc) => doc._id);
    } catch (err) {
      if (err && (err.code === 11000 || Array.isArray(err.writeErrors))) {
        const insertedDocs = Array.isArray(err.insertedDocs) ? err.insertedDocs : [];
        insertedIds = insertedDocs.map((doc) => doc._id);
        for (const we of err.writeErrors || []) {
          const meta = rowMeta[we.index] || { index: we.index, name: '', scopeLabel: '' };
          if (we.code === 11000) {
            skipped.push({
              index: meta.index,
              name: meta.name,
              reason: `City / Town "${meta.name}" already exists in ${meta.scopeLabel || 'this location'}`,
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
      const populated = await PartyCity.find({ _id: { $in: insertedIds } })
        .populate(CITY_POPULATE)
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
      message: `Bulk uploaded ${created.length} party ${created.length === 1 ? 'city/town' : 'cities/towns'}`,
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

  const { PartyCity, Party } = getModels();
  const docs = await PartyCity.find({ _id: { $in: validObjectIds }, deletedAt: null })
    .select('_id name')
    .lean();

  const foundMap = new Map(docs.map((d) => [String(d._id), d]));
  const notFoundIds = [
    ...invalidIds,
    ...validIdStrings.filter((id) => !foundMap.has(id)),
  ];

  const foundObjectIds = docs.map((d) => d._id);
  const partyCounts = await aggregateActiveRefCounts(Party, 'city_id', foundObjectIds);

  const deletableObjectIds = [];
  const deletedIds = [];
  const deletedNames = [];
  const blocked = [];

  for (const doc of docs) {
    const idStr = String(doc._id);
    const pCount = partyCounts.get(idStr) || 0;

    if (pCount > 0) {
      blocked.push({
        id: idStr,
        name: doc.name,
        reason: formatBlockerReason([pluralize(pCount, 'party', 'parties')], 'city/town'),
      });
    } else {
      deletableObjectIds.push(doc._id);
      deletedIds.push(idStr);
      deletedNames.push(doc.name);
    }
  }

  if (deletableObjectIds.length > 0) {
    await PartyCity.updateMany(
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
        message: `Bulk deleted ${deletedIds.length} party ${deletedIds.length === 1 ? 'city/town' : 'cities/towns'}: ${preview}`,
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
