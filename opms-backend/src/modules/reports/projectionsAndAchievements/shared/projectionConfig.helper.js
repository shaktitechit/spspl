/**
 * @fileoverview Shared helper for reading/updating persisted projection config:
 *   - projection_mode ('value' | 'quantity')
 *   - data_type ('approved' | 'billed')
 *   - gst_mode ('with_gst' | 'without_gst')
 *   - product_group_ids (explicitly tracked horizontal Product Group columns)
 * per (Financial Year × Scope: 'party' | 'rep').
 * @module modules/reports/projectionsAndAchievements/shared/projectionConfig.helper
 */
const { getModels } = require('../../../../data/mongoRegistry');
const { ApiError } = require('../../../../utils/ApiError');
const { parseFinancialYear } = require('./financialYear.util');

const VALID_SCOPES = ['party', 'rep'];
const VALID_MODES = ['value', 'quantity'];
const DEFAULT_PROJECTION_MODE = 'value';

const VALID_DATA_TYPES = ['approved', 'billed'];
const DEFAULT_DATA_TYPE = 'approved';

const VALID_GST_MODES = ['with_gst', 'without_gst'];
const DEFAULT_GST_MODE = 'with_gst';

function assertScope(scope) {
  if (!VALID_SCOPES.includes(scope)) {
    throw new ApiError(400, `Invalid projection scope: ${scope}`);
  }
}

/**
 * Returns persisted projection config ({ projectionMode, dataType, gstMode })
 * for given financial year & scope. Falls back to defaults if no config exists yet.
 */
async function getProjectionConfig(financialYearInput, scope) {
  assertScope(scope);
  const { financialYear } = parseFinancialYear(financialYearInput);
  const { ProjectionConfig } = getModels();
  if (!ProjectionConfig) {
    return {
      projectionMode: DEFAULT_PROJECTION_MODE,
      dataType: DEFAULT_DATA_TYPE,
      gstMode: DEFAULT_GST_MODE,
    };
  }

  const doc = await ProjectionConfig.findOne({
    financial_year: financialYear,
    scope,
  })
    .select('projection_mode data_type gst_mode')
    .lean();

  return {
    projectionMode:
      doc && VALID_MODES.includes(doc.projection_mode)
        ? doc.projection_mode
        : DEFAULT_PROJECTION_MODE,
    dataType:
      doc && VALID_DATA_TYPES.includes(doc.data_type)
        ? doc.data_type
        : DEFAULT_DATA_TYPE,
    gstMode:
      doc && VALID_GST_MODES.includes(doc.gst_mode)
        ? doc.gst_mode
        : DEFAULT_GST_MODE,
  };
}

/**
 * Returns persisted projection mode ('value' | 'quantity') for given financial year & scope.
 * Defaults to 'value' if no config exists yet.
 */
async function getProjectionMode(financialYearInput, scope) {
  const cfg = await getProjectionConfig(financialYearInput, scope);
  return cfg.projectionMode;
}

/**
 * Upserts any subset of persisted projection config fields (projectionMode, dataType, gstMode)
 * for given financial year & scope, preserving untouched fields.
 */
async function updateProjectionConfig(financialYearInput, scope, patch = {}, userId) {
  assertScope(scope);

  const rawMode = patch.projectionMode ?? patch.projection_mode;
  const rawDataType = patch.dataType ?? patch.data_type;
  const rawGstMode = patch.gstMode ?? patch.gst_mode;

  const setPatch = {};
  const setOnInsert = {
    financial_year: null, // populated after parseFinancialYear
    scope,
    product_group_ids: [],
  };

  if (rawMode !== undefined) {
    if (!VALID_MODES.includes(rawMode)) {
      throw new ApiError(
        400,
        `Invalid projection mode "${rawMode}". Must be "value" or "quantity".`
      );
    }
    setPatch.projection_mode = rawMode;
  } else {
    setOnInsert.projection_mode = DEFAULT_PROJECTION_MODE;
  }

  if (rawDataType !== undefined) {
    if (!VALID_DATA_TYPES.includes(rawDataType)) {
      throw new ApiError(
        400,
        `Invalid data type "${rawDataType}". Must be "approved" or "billed".`
      );
    }
    setPatch.data_type = rawDataType;
  } else {
    setOnInsert.data_type = DEFAULT_DATA_TYPE;
  }

  if (rawGstMode !== undefined) {
    if (!VALID_GST_MODES.includes(rawGstMode)) {
      throw new ApiError(
        400,
        `Invalid GST mode "${rawGstMode}". Must be "with_gst" or "without_gst".`
      );
    }
    setPatch.gst_mode = rawGstMode;
  } else {
    setOnInsert.gst_mode = DEFAULT_GST_MODE;
  }

  if (Object.keys(setPatch).length === 0) {
    throw new ApiError(
      400,
      'At least one of projectionMode, dataType, or gstMode must be provided.'
    );
  }

  if (userId) {
    setPatch.updated_by = userId;
  }

  const { financialYear } = parseFinancialYear(financialYearInput);
  setOnInsert.financial_year = financialYear;

  const { ProjectionConfig } = getModels();

  const updated = await ProjectionConfig.findOneAndUpdate(
    { financial_year: financialYear, scope },
    {
      $set: setPatch,
      $setOnInsert: setOnInsert,
    },
    { upsert: true, new: true, runValidators: true }
  ).lean();

  return {
    financialYear,
    scope,
    projectionMode:
      updated && VALID_MODES.includes(updated.projection_mode)
        ? updated.projection_mode
        : rawMode || DEFAULT_PROJECTION_MODE,
    dataType:
      updated && VALID_DATA_TYPES.includes(updated.data_type)
        ? updated.data_type
        : rawDataType || DEFAULT_DATA_TYPE,
    gstMode:
      updated && VALID_GST_MODES.includes(updated.gst_mode)
        ? updated.gst_mode
        : rawGstMode || DEFAULT_GST_MODE,
  };
}

/**
 * Upserts persisted projection mode for given financial year & scope.
 */
async function setProjectionMode(financialYearInput, scope, projectionMode, userId) {
  return updateProjectionConfig(financialYearInput, scope, { projectionMode }, userId);
}

/**
 * Returns explicitly tracked Product Group columns (in added order) for a given FY & scope.
 */
async function getTrackedProductGroups(financialYearInput, scope) {
  assertScope(scope);
  const { financialYear } = parseFinancialYear(financialYearInput);
  const { ProjectionConfig, ProductGroup } = getModels();
  if (!ProjectionConfig || !ProductGroup) {
    return [];
  }

  const config = await ProjectionConfig.findOne({
    financial_year: financialYear,
    scope,
  })
    .select('product_group_ids')
    .lean();

  const trackedIds = Array.isArray(config?.product_group_ids)
    ? config.product_group_ids.map((id) => String(id).trim()).filter(Boolean)
    : [];

  if (trackedIds.length === 0) {
    return [];
  }

  const activeGroups = await ProductGroup.find({
    _id: { $in: trackedIds },
    deletedAt: null,
    is_active: true,
  })
    .select('_id name description')
    .lean();

  const byId = new Map(activeGroups.map((g) => [String(g._id), g]));

  return trackedIds
    .map((id) => {
      const g = byId.get(id);
      if (!g) return null;
      return {
        id: String(g._id),
        label: g.name,
        shortLabel: g.name.substring(0, 4).toUpperCase(),
      };
    })
    .filter(Boolean);
}

/**
 * Returns all active Product Groups annotated with whether each is already added for (FY × scope).
 */
async function getEligibleProductGroups(financialYearInput, scope, query = {}) {
  assertScope(scope);
  const { financialYear } = parseFinancialYear(financialYearInput);
  const { ProjectionConfig, ProductGroup } = getModels();

  const pgFilter = { deletedAt: null, is_active: true };
  if (query.search && String(query.search).trim()) {
    const s = String(query.search).trim();
    pgFilter.$or = [
      { name: new RegExp(s, 'i') },
      { description: new RegExp(s, 'i') },
    ];
  }

  const [groups, config] = await Promise.all([
    ProductGroup.find(pgFilter).select('_id name description').sort({ name: 1 }).lean(),
    ProjectionConfig.findOne({ financial_year: financialYear, scope })
      .select('product_group_ids')
      .lean(),
  ]);

  const addedIdSet = new Set(
    Array.isArray(config?.product_group_ids)
      ? config.product_group_ids.map((id) => String(id))
      : []
  );

  return {
    financialYear,
    scope,
    productGroups: groups.map((g) => ({
      id: String(g._id),
      name: g.name,
      description: g.description || '',
      isAdded: addedIdSet.has(String(g._id)),
    })),
  };
}

/**
 * Appends one or more active Product Groups horizontally to (FY × scope).
 */
async function addTrackedProductGroups(financialYearInput, scope, rawIds, userId) {
  assertScope(scope);
  const { financialYear } = parseFinancialYear(financialYearInput);
  const { ProjectionConfig, ProductGroup } = getModels();

  const idList = Array.isArray(rawIds) ? rawIds : rawIds ? [rawIds] : [];
  const uniqueIds = [...new Set(idList.map((id) => String(id).trim()).filter(Boolean))];

  if (uniqueIds.length === 0) {
    throw new ApiError(400, 'At least one productGroupId is required');
  }

  const activeGroups = await ProductGroup.find({
    _id: { $in: uniqueIds },
    deletedAt: null,
    is_active: true,
  })
    .select('_id name')
    .lean();

  if (activeGroups.length === 0) {
    throw new ApiError(404, 'No active product groups found for the provided IDs');
  }

  const validById = new Map(activeGroups.map((g) => [String(g._id), g]));
  const orderedValidIds = uniqueIds.filter((id) => validById.has(id));

  let config = await ProjectionConfig.findOne({ financial_year: financialYear, scope });
  if (!config) {
    config = new ProjectionConfig({
      financial_year: financialYear,
      scope,
      projection_mode: DEFAULT_PROJECTION_MODE,
      product_group_ids: [],
    });
  }

  const existingSet = new Set((config.product_group_ids || []).map((id) => String(id)));
  let addedCount = 0;
  let skippedCount = 0;

  for (const id of orderedValidIds) {
    if (existingSet.has(id)) {
      skippedCount += 1;
    } else {
      config.product_group_ids.push(id);
      existingSet.add(id);
      addedCount += 1;
    }
  }

  if (userId) config.updated_by = userId;
  await config.save();

  return {
    ok: true,
    financialYear,
    scope,
    addedCount,
    skippedCount,
  };
}

/**
 * Removes a Product Group column horizontally from (FY × scope).
 * Non-destructive: preserves any saved target numbers inside PartyProjection / RepProjection docs.
 */
async function removeTrackedProductGroup(financialYearInput, scope, productGroupId, userId) {
  assertScope(scope);
  const { financialYear } = parseFinancialYear(financialYearInput);
  const { ProjectionConfig } = getModels();

  const pgIdStr = String(productGroupId || '').trim();
  if (!pgIdStr) {
    throw new ApiError(400, 'productGroupId is required');
  }

  const config = await ProjectionConfig.findOne({ financial_year: financialYear, scope });
  if (!config || !(config.product_group_ids || []).map(String).includes(pgIdStr)) {
    throw new ApiError(404, 'Product group is not in projections for this Financial Year');
  }

  config.product_group_ids = (config.product_group_ids || []).filter(
    (id) => String(id) !== pgIdStr
  );
  if (userId) config.updated_by = userId;
  await config.save();

  return {
    ok: true,
    financialYear,
    scope,
    productGroupId: pgIdStr,
  };
}

module.exports = {
  VALID_SCOPES,
  VALID_MODES,
  DEFAULT_PROJECTION_MODE,
  VALID_DATA_TYPES,
  DEFAULT_DATA_TYPE,
  VALID_GST_MODES,
  DEFAULT_GST_MODE,
  getProjectionConfig,
  updateProjectionConfig,
  getProjectionMode,
  setProjectionMode,
  getTrackedProductGroups,
  getEligibleProductGroups,
  addTrackedProductGroups,
  removeTrackedProductGroup,
};
