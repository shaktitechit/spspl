/**
 * @fileoverview Shared validation, normalization, and batch-reference-check helpers
 * for Party Geo (Country / State / District / City) bulk upload & bulk delete.
 */
const mongoose = require('mongoose');
const { ApiError } = require('../../utils/ApiError');
const { normalizeGeoName } = require('./partyGeo.resolve');

const DEFAULT_MAX_BULK_ITEMS = 500;

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function extractBulkItems(body, { maxItems = DEFAULT_MAX_BULK_ITEMS, entityLabel = 'items' } = {}) {
  const items = Array.isArray(body) ? body : body && Array.isArray(body.items) ? body.items : null;
  if (!items) {
    throw new ApiError(400, `Payload must be an array of ${entityLabel} (or { items: [...] })`);
  }
  if (items.length === 0) {
    throw new ApiError(400, `At least one ${entityLabel} entry is required`);
  }
  if (items.length > maxItems) {
    throw new ApiError(400, `Bulk upload supports at most ${maxItems} rows per request`);
  }
  return items;
}

function extractBulkDeleteIds(body, { maxItems = DEFAULT_MAX_BULK_ITEMS } = {}) {
  const ids = body && Array.isArray(body.ids) ? body.ids : null;
  if (!ids) {
    throw new ApiError(400, 'ids must be an array of strings');
  }
  if (ids.length > maxItems) {
    throw new ApiError(400, `Bulk delete supports at most ${maxItems} IDs per request`);
  }

  const seen = new Set();
  const validObjectIds = [];
  const validIdStrings = [];
  const invalidIds = [];

  for (const raw of ids) {
    const str = raw != null ? String(raw).trim() : '';
    if (!str || seen.has(str)) continue;
    seen.add(str);
    if (mongoose.Types.ObjectId.isValid(str)) {
      validIdStrings.push(str);
      validObjectIds.push(new mongoose.Types.ObjectId(str));
    } else {
      invalidIds.push(str);
    }
  }

  return { validObjectIds, validIdStrings, invalidIds };
}

function parseActiveFlag(value, defaultValue = true) {
  if (value === undefined || value === null || value === '') return defaultValue;
  if (typeof value === 'boolean') return value;
  const s = String(value).trim().toLowerCase();
  if (['false', '0', 'no', 'n', 'inactive', 'disabled'].includes(s)) return false;
  if (['true', '1', 'yes', 'y', 'active', 'enabled'].includes(s)) return true;
  return defaultValue;
}

function isObjectIdString(value) {
  if (!value) return false;
  const str = String(value).trim();
  return /^[a-fA-F0-9]{24}$/.test(str) && mongoose.Types.ObjectId.isValid(str);
}

/**
 * Batch-count active references pointing to a set of ObjectIds using a single aggregation.
 * Returns Map<stringId, number>.
 */
async function aggregateActiveRefCounts(Model, fieldName, objectIds) {
  const counts = new Map();
  if (!objectIds || objectIds.length === 0) return counts;

  const rows = await Model.aggregate([
    {
      $match: {
        [fieldName]: { $in: objectIds },
        deletedAt: null,
      },
    },
    {
      $group: {
        _id: `$${fieldName}`,
        count: { $sum: 1 },
      },
    },
  ]);

  for (const row of rows) {
    if (row._id) {
      counts.set(String(row._id), row.count);
    }
  }
  return counts;
}

function formatBlockerReason(parts, entityNoun) {
  if (parts.length === 0) return `Referenced by other records`;
  if (parts.length === 1) return `${parts[0]} reference this ${entityNoun}`;
  if (parts.length === 2) return `${parts[0]} and ${parts[1]} reference this ${entityNoun}`;
  return `${parts.slice(0, -1).join(', ')}, and ${parts[parts.length - 1]} reference this ${entityNoun}`;
}

function pluralize(count, singular, plural) {
  return `${count} ${count === 1 ? singular : plural}`;
}

async function cascadeSoftDeleteCities(models, cityObjectIds, user, now = new Date()) {
  if (!cityObjectIds || cityObjectIds.length === 0) return { cities: 0 };
  const { PartyCity, Party } = models;
  await Promise.all([
    PartyCity.updateMany(
      { _id: { $in: cityObjectIds }, deletedAt: null },
      { $set: { deletedAt: now, updated_by: user?._id } }
    ),
    Party.updateMany({ city_id: { $in: cityObjectIds } }, { $set: { city_id: null } }),
  ]);
  return { cities: cityObjectIds.length };
}

async function cascadeSoftDeleteDistricts(models, districtObjectIds, user, now = new Date()) {
  if (!districtObjectIds || districtObjectIds.length === 0) return { districts: 0, cities: 0 };
  const { PartyDistrict, PartyCity, Party } = models;

  const childCityIds = await PartyCity.find({
    district: { $in: districtObjectIds },
    deletedAt: null,
  }).distinct('_id');

  const ops = [
    PartyDistrict.updateMany(
      { _id: { $in: districtObjectIds }, deletedAt: null },
      { $set: { deletedAt: now, updated_by: user?._id } }
    ),
    Party.updateMany(
      { district_id: { $in: districtObjectIds } },
      { $set: { district_id: null } }
    ),
  ];

  if (childCityIds.length > 0) {
    ops.push(
      PartyCity.updateMany(
        { _id: { $in: childCityIds }, deletedAt: null },
        { $set: { deletedAt: now, updated_by: user?._id } }
      ),
      Party.updateMany({ city_id: { $in: childCityIds } }, { $set: { city_id: null } })
    );
  }

  await Promise.all(ops);
  return { districts: districtObjectIds.length, cities: childCityIds.length };
}

async function cascadeSoftDeleteStates(models, stateObjectIds, user, now = new Date()) {
  if (!stateObjectIds || stateObjectIds.length === 0) {
    return { states: 0, districts: 0, cities: 0 };
  }
  const { PartyState, PartyDistrict, PartyCity, Party } = models;

  const childDistrictIds = await PartyDistrict.find({
    state: { $in: stateObjectIds },
    deletedAt: null,
  }).distinct('_id');

  const cityFilter = {
    deletedAt: null,
    $or: [
      { state: { $in: stateObjectIds } },
      ...(childDistrictIds.length > 0 ? [{ district: { $in: childDistrictIds } }] : []),
    ],
  };
  const childCityIds = await PartyCity.find(cityFilter).distinct('_id');

  const ops = [
    PartyState.updateMany(
      { _id: { $in: stateObjectIds }, deletedAt: null },
      { $set: { deletedAt: now, updated_by: user?._id } }
    ),
    Party.updateMany({ state_id: { $in: stateObjectIds } }, { $set: { state_id: null } }),
  ];

  if (childDistrictIds.length > 0) {
    ops.push(
      PartyDistrict.updateMany(
        { _id: { $in: childDistrictIds }, deletedAt: null },
        { $set: { deletedAt: now, updated_by: user?._id } }
      ),
      Party.updateMany(
        { district_id: { $in: childDistrictIds } },
        { $set: { district_id: null } }
      )
    );
  }

  if (childCityIds.length > 0) {
    ops.push(
      PartyCity.updateMany(
        { _id: { $in: childCityIds }, deletedAt: null },
        { $set: { deletedAt: now, updated_by: user?._id } }
      ),
      Party.updateMany({ city_id: { $in: childCityIds } }, { $set: { city_id: null } })
    );
  }

  await Promise.all(ops);
  return {
    states: stateObjectIds.length,
    districts: childDistrictIds.length,
    cities: childCityIds.length,
  };
}

async function cascadeSoftDeleteCountries(models, countryObjectIds, user, now = new Date()) {
  if (!countryObjectIds || countryObjectIds.length === 0) {
    return { countries: 0, states: 0, districts: 0, cities: 0 };
  }
  const { PartyCountry, PartyState, PartyDistrict, PartyCity, Party } = models;

  const childStateIds = await PartyState.find({
    country: { $in: countryObjectIds },
    deletedAt: null,
  }).distinct('_id');

  const childDistrictIds =
    childStateIds.length > 0
      ? await PartyDistrict.find({
          state: { $in: childStateIds },
          deletedAt: null,
        }).distinct('_id')
      : [];

  const childCityIds =
    childStateIds.length > 0 || childDistrictIds.length > 0
      ? await PartyCity.find({
          deletedAt: null,
          $or: [
            ...(childStateIds.length > 0 ? [{ state: { $in: childStateIds } }] : []),
            ...(childDistrictIds.length > 0 ? [{ district: { $in: childDistrictIds } }] : []),
          ],
        }).distinct('_id')
      : [];

  const ops = [
    PartyCountry.updateMany(
      { _id: { $in: countryObjectIds }, deletedAt: null },
      { $set: { deletedAt: now, updated_by: user?._id } }
    ),
    Party.updateMany({ country_id: { $in: countryObjectIds } }, { $set: { country_id: null } }),
  ];

  if (childStateIds.length > 0) {
    ops.push(
      PartyState.updateMany(
        { _id: { $in: childStateIds }, deletedAt: null },
        { $set: { deletedAt: now, updated_by: user?._id } }
      ),
      Party.updateMany({ state_id: { $in: childStateIds } }, { $set: { state_id: null } })
    );
  }

  if (childDistrictIds.length > 0) {
    ops.push(
      PartyDistrict.updateMany(
        { _id: { $in: childDistrictIds }, deletedAt: null },
        { $set: { deletedAt: now, updated_by: user?._id } }
      ),
      Party.updateMany(
        { district_id: { $in: childDistrictIds } },
        { $set: { district_id: null } }
      )
    );
  }

  if (childCityIds.length > 0) {
    ops.push(
      PartyCity.updateMany(
        { _id: { $in: childCityIds }, deletedAt: null },
        { $set: { deletedAt: now, updated_by: user?._id } }
      ),
      Party.updateMany({ city_id: { $in: childCityIds } }, { $set: { city_id: null } })
    );
  }

  await Promise.all(ops);
  return {
    countries: countryObjectIds.length,
    states: childStateIds.length,
    districts: childDistrictIds.length,
    cities: childCityIds.length,
  };
}

async function dropLegacyNonPartialUniqueIndexes(collection, label, matcher, { dryRun = false, log = console.log } = {}) {
  let existing = [];
  try {
    existing = await collection.indexes();
  } catch (err) {
    // Collection may not exist yet on a brand-new database
    if (err && (err.code === 26 || err.codeName === 'NamespaceNotFound')) {
      return [];
    }
    throw err;
  }

  const dropped = [];
  for (const idx of existing) {
    if (idx.unique === true && !idx.partialFilterExpression && matcher(idx.key || {})) {
      log(`[party-geo-indexes] Dropping legacy non-partial unique index on ${label}: ${idx.name}`);
      if (!dryRun) {
        await collection.dropIndex(idx.name);
      }
      dropped.push(idx.name);
    }
  }
  return dropped;
}

/**
 * Ensures PartyCountry, PartyState, PartyDistrict, and PartyCity use soft-delete-aware
 * partial unique indexes (deletedAt: { $type: "null" }) and drops any legacy non-partial
 * unique indexes that would cause E11000 duplicate key errors after soft-deleting and
 * re-creating records (or adding same-named cities across different districts in a state).
 */
async function ensurePartyGeoIndexes(models, { dryRun = false, log = console.log } = {}) {
  const { PartyCountry, PartyState, PartyDistrict, PartyCity } = models;

  const targets = [
    {
      model: PartyCountry,
      label: 'partycountries',
      backfill: [{ filter: { deletedAt: { $exists: false } }, update: { $set: { deletedAt: null } } }],
      matcher: (key) => Object.keys(key).length === 1 && key.name === 1,
    },
    {
      model: PartyState,
      label: 'partystates',
      backfill: [{ filter: { deletedAt: { $exists: false } }, update: { $set: { deletedAt: null } } }],
      matcher: (key) => Object.keys(key).length === 2 && key.name === 1 && key.country === 1,
    },
    {
      model: PartyDistrict,
      label: 'partydistricts',
      backfill: [{ filter: { deletedAt: { $exists: false } }, update: { $set: { deletedAt: null } } }],
      matcher: (key) => Object.keys(key).length === 2 && key.name === 1 && key.state === 1,
    },
    {
      model: PartyCity,
      label: 'partycities',
      backfill: [
        { filter: { deletedAt: { $exists: false } }, update: { $set: { deletedAt: null } } },
        { filter: { district: { $exists: false } }, update: { $set: { district: null } } },
      ],
      matcher: (key) =>
        Object.keys(key).length === 2 &&
        key.name === 1 &&
        (key.state === 1 || key.district === 1),
    },
  ];

  for (const target of targets) {
    try {
      await dropLegacyNonPartialUniqueIndexes(
        target.model.collection,
        target.label,
        target.matcher,
        { dryRun, log }
      );

      if (!dryRun) {
        for (const step of target.backfill) {
          await target.model.collection.updateMany(step.filter, step.update);
        }
        await target.model.syncIndexes();
        log(`[party-geo-indexes] Synced partial unique indexes for ${target.label}`);
      }
    } catch (err) {
      log(`[party-geo-indexes] Warning on ${target.label}: ${err?.message || err}`);
    }
  }
}

module.exports = {
  DEFAULT_MAX_BULK_ITEMS,
  escapeRegex,
  normalizeGeoName,
  extractBulkItems,
  extractBulkDeleteIds,
  parseActiveFlag,
  isObjectIdString,
  aggregateActiveRefCounts,
  formatBlockerReason,
  pluralize,
  cascadeSoftDeleteCities,
  cascadeSoftDeleteDistricts,
  cascadeSoftDeleteStates,
  cascadeSoftDeleteCountries,
  ensurePartyGeoIndexes,
};
