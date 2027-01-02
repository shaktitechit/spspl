/**
 * @fileoverview Products: business rules and mongoose persistence helpers.
 * @module modules/products/product.service
 */
const mongoose = require('mongoose');
const { getModels } = require('../../data/mongoRegistry');
const { toPlain } = require('../../utils/mongoJson');
const { ApiError } = require('../../utils/ApiError');
const { sanitizeRichHtml } = require('../../utils/sanitizeRichHtml');
const { softDeleteActiveById, restoreSoftDeletedById, listDeletedLean } = require('../../utils/mongoSoftDelete');
const activityService = require('../activity/activity.service');
const { isObjectId, findProductsLean } = require('./productRefs');

const nf = 'Product not found';
const { PRODUCT_TYPES } = require('./product.validation');
const { legacySlugToUnitName } = require('../productUnits/productUnit.constants');
const { getDefaultProductUnit } = require('../productUnits/productUnit.service');
const PATCHABLE_KEYS = Object.freeze([
  'product_name',
  'product_type',
  'generic_name',
  'aliases',
  'sku',
  'hsn_code',
  'product_group',
  'product_categories',
  'brand',
  'manufacturer',
  'unit',
  'base_price',
  'minimum_sale_rate',
  'mrp',
  'gst_percent',
  'warranty_months',
  'description',
  'tags',
  'is_active',
  'is_featured',
  'show_in_unbilled_order_list',
  'unit_weight_kg',
  'units_per_box',
]);

function coerceNonNegNumber(raw, label) {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) throw new ApiError(400, `${label} must be a non-negative number`);
  return n;
}

function coerceNonNegInt(raw, label) {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0 || Math.floor(n) !== n) {
    throw new ApiError(400, `${label} must be a non-negative integer`);
  }
  return n;
}

function coerceUnitsPerBox(raw) {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 1 || Math.floor(n) !== n) {
    throw new ApiError(400, 'units_per_box must be an integer of at least 1');
  }
  return n;
}

function escapeRegex(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeRefInput(val) {
  if (val == null || val === '') return null;
  if (typeof val === 'object') {
    if (val._id != null) return String(val._id);
    if (val.name != null && String(val.name).trim()) return String(val.name).trim();
    return null;
  }
  const s = String(val).trim();
  return s || null;
}

function isDuplicateKeyError(err) {
  return Boolean(err && (err.code === 11000 || err.code === '11000'));
}

/**
 * Find an active named catalog entity (case-insensitive), or create it.
 * Handles concurrent unique-index races by re-reading after duplicate-key errors.
 */
async function findOrCreateNamedRef(Model, name, { extraFilter = {}, createFields = {}, user } = {}) {
  const nameFilter = {
    name: { $regex: new RegExp(`^${escapeRegex(name)}$`, 'i') },
    deletedAt: null,
    ...extraFilter,
  };

  let doc = await Model.findOne(nameFilter);
  if (doc) return doc;

  try {
    doc = await Model.create({
      name,
      ...createFields,
      created_by: user?._id,
    });
    return doc;
  } catch (err) {
    if (!isDuplicateKeyError(err)) throw err;
    doc = await Model.findOne(nameFilter);
    if (doc) return doc;
    throw err;
  }
}

/**
 * Resolve name/ObjectId inputs to Product* ObjectIds.
 * Unknown names for group / brand / manufacturer are created and linked.
 * @param {object} payload
 * @param {object|null} user
 * @param {object|null} [existing] current product doc
 */
async function resolveProductRefs(payload, user, existing = null) {
  console.log('[DEBUG] resolveProductRefs payload before:', JSON.stringify(payload));
  try {
    await _resolveProductRefs(payload, user, existing);
  } catch (err) {
    console.error('[DEBUG] resolveProductRefs threw error:', err);
    throw err;
  } finally {
    console.log('[DEBUG] resolveProductRefs payload after:', JSON.stringify(payload));
  }
}

async function resolveUnitInPayload(payload, user, existing = null) {
  const { ProductUnit } = getModels();
  const hasUnitKey = Object.prototype.hasOwnProperty.call(payload, 'unit');

  if (!hasUnitKey && !existing) {
    const def = await getDefaultProductUnit();
    if (def) payload.unit = def._id;
    return;
  }
  if (!hasUnitKey) return;

  if (payload.unit === null || payload.unit === '') {
    payload.unit = null;
    return;
  }

  const normalized = normalizeRefInput(payload.unit);
  if (normalized == null) {
    payload.unit = null;
    return;
  }

  if (isObjectId(normalized)) {
    const doc = await ProductUnit.findOne({ _id: normalized, deletedAt: null });
    if (!doc) throw new ApiError(400, 'Unknown unit');
    payload.unit = doc._id;
    return;
  }

  const unitName = legacySlugToUnitName(normalized) || normalized;
  const doc = await findOrCreateNamedRef(ProductUnit, unitName, { user });
  payload.unit = doc._id;
}

async function _resolveProductRefs(payload, user, existing = null) {
  await resolveUnitInPayload(payload, user, existing);

  const { ProductGroup, ProductBrand, ProductManufacturer } = getModels();

  const fields = [
    { key: 'product_group', model: ProductGroup },
    { key: 'brand', model: ProductBrand },
    { key: 'manufacturer', model: ProductManufacturer },
  ];

  for (const field of fields) {
    if (!Object.prototype.hasOwnProperty.call(payload, field.key) && existing) {
      const existingVal = existing._doc ? existing._doc[field.key] : (existing.get ? existing.get(field.key) : existing[field.key]);
      if (existingVal !== undefined && existingVal !== null && typeof existingVal === 'string' && !isObjectId(existingVal)) {
        payload[field.key] = existingVal;
      }
    }

    if (!Object.prototype.hasOwnProperty.call(payload, field.key)) continue;
    const normalized = normalizeRefInput(payload[field.key]);
    if (normalized == null) {
      payload[field.key] = null;
      continue;
    }
    if (isObjectId(normalized)) {
      const existingDoc = await field.model.findOne({ _id: normalized, deletedAt: null });
      if (!existingDoc) {
        throw new ApiError(400, `Unknown ${field.key.replace(/_/g, ' ')}`);
      }
      payload[field.key] = existingDoc._id;
      continue;
    }
    const doc = await findOrCreateNamedRef(field.model, normalized, { user });
    payload[field.key] = doc._id;
  }

  if (Object.prototype.hasOwnProperty.call(payload, 'product_categories')) {
    const rawCats = payload.product_categories;
    if (!Array.isArray(rawCats) || rawCats.length === 0) {
      payload.product_categories = [];
    } else {
      const { ProductCategory } = getModels();
      const resolvedIds = [];
      const seen = new Set();
      for (const item of rawCats) {
        const normalized = normalizeRefInput(item);
        if (normalized == null) continue;
        let docId;
        if (isObjectId(normalized)) {
          const existingDoc = await ProductCategory.findOne({ _id: normalized, deletedAt: null });
          if (!existingDoc) {
            throw new ApiError(400, 'Unknown product category');
          }
          docId = existingDoc._id;
        } else {
          const doc = await findOrCreateNamedRef(ProductCategory, normalized, { user });
          docId = doc._id;
        }
        const idStr = String(docId);
        if (!seen.has(idStr)) {
          seen.add(idStr);
          resolvedIds.push(docId);
        }
      }
      payload.product_categories = resolvedIds;
    }
  }
}

/** Allowlisted PATCH aligned with mongoRegistry Product schema. */
function sanitizePatch(patch) {
  if (!patch || typeof patch !== 'object') return {};
  const out = {};

  for (const k of PATCHABLE_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(patch, k)) continue;
    const v = patch[k];

    if (k === 'product_name') {
      const s = typeof v === 'string' ? v.trim() : String(v ?? '').trim();
      if (!s) throw new ApiError(400, 'product_name cannot be empty');
      out[k] = s;
      continue;
    }

    if (
      k === 'generic_name' ||
      k === 'product_group' ||
      k === 'brand' ||
      k === 'manufacturer' ||
      k === 'unit'
    ) {
      if (v === null || v === '') {
        out[k] = null;
        continue;
      }
      // Keep string names/ids, or {_id}/{name} objects for resolveProductRefs.
      if (typeof v === 'object') {
        out[k] = v;
        continue;
      }
      out[k] = typeof v === 'string' ? v.trim() : String(v).trim();
      continue;
    }

    if (k === 'product_categories') {
      if (v === null || v === '') {
        out[k] = [];
        continue;
      }
      if (Array.isArray(v)) {
        out[k] = v;
        continue;
      }
      if (typeof v === 'string') {
        out[k] = v.split(',').map((s) => s.trim()).filter(Boolean);
        continue;
      }
      throw new ApiError(400, 'product_categories must be an array');
    }

    if (k === 'sku' || k === 'hsn_code') {
      if (v === null) {
        out[k] = null;
        continue;
      }
      const s = typeof v === 'string' ? v.trim().toUpperCase() : String(v ?? '').trim().toUpperCase();
      out[k] = s || null;
      continue;
    }

    if (k === 'description') {
      if (v === null || v === '') {
        out[k] = '';
        continue;
      }
      out[k] = sanitizeRichHtml(v);
      continue;
    }

    if (k === 'product_type') {
      const t = typeof v === 'string' ? v.trim() : String(v ?? '').trim();
      if (!PRODUCT_TYPES.has(t)) throw new ApiError(400, 'Invalid product_type');
      out[k] = t;
      continue;
    }

    if (k === 'base_price' || k === 'minimum_sale_rate' || k === 'mrp') {
      if (v === null || v === '') continue;
      out[k] = coerceNonNegNumber(v, k);
      continue;
    }

    if (k === 'gst_percent') {
      const g = coerceNonNegNumber(v, 'gst_percent');
      if (g > 100) throw new ApiError(400, 'gst_percent cannot exceed 100');
      out[k] = g;
      continue;
    }

    if (k === 'warranty_months') {
      if (v === null || v === '') continue;
      out[k] = coerceNonNegInt(v, 'warranty_months');
      continue;
    }

    if (k === 'aliases' || k === 'tags') {
      if (!Array.isArray(v)) {
        throw new ApiError(400, `${k} must be an array`);
      }
      out[k] = v.map(item => String(item ?? '').trim().toLowerCase()).filter(Boolean);
      continue;
    }

    if (k === 'is_active' || k === 'is_featured') {
      out[k] = Boolean(v);
      continue;
    }

    if (k === 'show_in_unbilled_order_list') {
      if (v === null || v === 'null' || v === '') {
        out[k] = null;
      } else {
        out[k] = Boolean(v);
      }
      continue;
    }

    if (k === 'unit_weight_kg') {
      if (v === null || v === '') {
        out[k] = null;
        continue;
      }
      out[k] = coerceNonNegNumber(v, 'unit_weight_kg');
      continue;
    }

    if (k === 'units_per_box') {
      if (v === null || v === '') {
        out[k] = null;
        continue;
      }
      out[k] = coerceUnitsPerBox(v);
    }
  }

  return out;
}

async function list(query = {}) {
  const { Product, ProductGroup, ProductCategory, ProductBrand, ProductManufacturer } = getModels();

  const paginate = query.paginate === 'true';
  const page = Math.max(Number(query.page) || 1, 1);
  const limit = Math.max(Number(query.limit) || 10, 1);
  const skip = (page - 1) * limit;

  const includeDeletedForLookup =
    query.include_deleted === 'true' &&
    Boolean((query.ids && String(query.ids).trim()) || (query.skus && String(query.skus).trim()));

  const mongoFilter = includeDeletedForLookup ? {} : { deletedAt: null };

  if (query.ids && String(query.ids).trim()) {
    const idList = String(query.ids)
      .split(',')
      .map((s) => s.trim())
      .filter((id) => mongoose.Types.ObjectId.isValid(id));
    if (!idList.length) {
      return paginate
        ? { total: 0, page, limit, pages: 0, groups: [], data: [] }
        : [];
    }
    mongoFilter._id = { $in: idList };
  }

  if (query.skus && String(query.skus).trim()) {
    const skuList = String(query.skus)
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
    if (skuList.length) {
      mongoFilter.sku = { $in: skuList };
    }
  }

  if (query.hsn_codes && String(query.hsn_codes).trim()) {
    const hsnList = String(query.hsn_codes)
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
    if (hsnList.length) {
      mongoFilter.hsn_code = { $in: hsnList };
    }
  }

  if (query.search && String(query.search).trim()) {
    const s = String(query.search).trim();
    const [matchingGroups, matchingCategories, matchingBrands, matchingMfrs] = await Promise.all([
      ProductGroup.find({ name: { $regex: s, $options: 'i' } }, '_id'),
      ProductCategory.find({ name: { $regex: s, $options: 'i' } }, '_id'),
      ProductBrand.find({ name: { $regex: s, $options: 'i' } }, '_id'),
      ProductManufacturer.find({ name: { $regex: s, $options: 'i' } }, '_id'),
    ]);

    mongoFilter.$or = [
      { product_name: { $regex: s, $options: 'i' } },
      { generic_name: { $regex: s, $options: 'i' } },
      { sku: { $regex: s, $options: 'i' } },
      { hsn_code: { $regex: s, $options: 'i' } },
      { product_group: { $in: matchingGroups.map(g => g._id) } },
      { product_categories: { $in: matchingCategories.map(c => c._id) } },
      { brand: { $in: matchingBrands.map(b => b._id) } },
      { manufacturer: { $in: matchingMfrs.map(m => m._id) } }
    ];
  }

  if (query.category && query.category !== 'all') {
    const rawCats = String(query.category)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const catIds = [];
    for (const c of rawCats) {
      if (isObjectId(c)) {
        catIds.push(new mongoose.Types.ObjectId(c));
      } else {
        const catDoc = await ProductCategory.findOne({
          name: { $regex: new RegExp(`^${escapeRegex(c)}$`, 'i') },
          deletedAt: null,
        });
        if (catDoc) catIds.push(catDoc._id);
      }
    }
    if (catIds.length > 0) {
      mongoFilter.product_categories = { $in: catIds };
    } else {
      mongoFilter.product_categories = new mongoose.Types.ObjectId();
    }
  }

  if (query.sales_only === 'true' || query.sales_only === true) {
    const excludedCats = await ProductCategory.find(
      { deletedAt: null, is_included_in_sales_list: 'no' },
      '_id',
    ).lean();
    if (excludedCats.length > 0) {
      const excludedIds = excludedCats.map((c) => c._id);
      if (
        mongoFilter.product_categories &&
        typeof mongoFilter.product_categories === 'object' &&
        !(mongoFilter.product_categories instanceof mongoose.Types.ObjectId)
      ) {
        mongoFilter.product_categories = {
          ...mongoFilter.product_categories,
          $nin: excludedIds,
        };
      } else if (!mongoFilter.product_categories) {
        mongoFilter.product_categories = { $nin: excludedIds };
      }
    }
  }

  if (query.group && query.group !== 'all') {
    const groupDoc = await ProductGroup.findOne({ name: { $regex: new RegExp(`^${query.group.trim()}$`, 'i') } });
    if (groupDoc) {
      mongoFilter.product_group = groupDoc._id;
    } else {
      mongoFilter.product_group = new mongoose.Types.ObjectId();
    }
  }

  if (query.status && query.status !== 'all') {
    if (query.status === 'active') {
      mongoFilter.is_active = { $ne: false };
    } else if (query.status === 'inactive') {
      mongoFilter.is_active = false;
    }
  }

  if (query.is_featured != null && query.is_featured !== '' && query.is_featured !== 'all') {
    const featuredRaw = String(query.is_featured).toLowerCase();
    if (featuredRaw === 'true' || featuredRaw === '1') {
      mongoFilter.is_featured = true;
    } else if (featuredRaw === 'false' || featuredRaw === '0') {
      mongoFilter.is_featured = { $ne: true };
    }
  }

  if (query.product_type != null && query.product_type !== '' && query.product_type !== 'all') {
    const typeRaw = String(query.product_type).trim().toLowerCase();
    if (PRODUCT_TYPES.has(typeRaw)) {
      // Legacy rows may omit product_type; treat missing/null as "individual".
      if (typeRaw === 'individual') {
        mongoFilter.product_type = { $in: ['individual', null] };
      } else {
        mongoFilter.product_type = typeRaw;
      }
    }
  }

  if (paginate) {
    const [total, rows, distinctGroupIds] = await Promise.all([
      Product.countDocuments(mongoFilter),
      findProductsLean(mongoFilter, {
        sort: { createdAt: -1 },
        skip,
        limit,
      }),
      Product.distinct('product_group', { deletedAt: null }),
    ]);

    const validGroupIds = [];
    const legacyGroupNames = [];
    for (const id of distinctGroupIds) {
      if (id == null || id === '') continue;
      if (isObjectId(id)) validGroupIds.push(id);
      else legacyGroupNames.push(String(id));
    }

    let groupsList = [];
    if (validGroupIds.length) {
      try {
        groupsList = await ProductGroup.find(
          { _id: { $in: validGroupIds }, deletedAt: null },
          'name',
        ).lean();
      } catch {
        groupsList = [];
      }
    }
    const groups = [
      ...new Set(
        [...groupsList.map((g) => g.name), ...legacyGroupNames]
          .map((n) => String(n || '').trim())
          .filter(Boolean),
      ),
    ].sort((a, b) => a.localeCompare(b));

    return {
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
      groups,
      data: rows.map(toPlain),
    };
  }

  const rows = await findProductsLean(mongoFilter, {
    sort: { createdAt: -1 },
    withDeleted: includeDeletedForLookup,
  });
  return rows.map(toPlain);
}

async function assertUniqueScopedSku(sku, companyId = null, excludeId = null) {
  const normalized = sku != null ? String(sku).trim().toUpperCase() : '';
  if (!normalized) return;

  const filter = {
    sku: normalized,
    deletedAt: null,
  };
  if (companyId) {
    filter.company_id = companyId;
  } else {
    filter.$or = [{ company_id: null }, { company_id: { $exists: false } }];
  }
  if (excludeId) {
    filter._id = { $ne: excludeId };
  }

  const existing = await getModels().Product.findOne(filter)
    .select('_id product_name sku')
    .lean();
  if (existing) {
    throw new ApiError(
      409,
      `Product code (SKU) "${normalized}" already exists in this scope (${existing.product_name}).`,
      { code: 'DUPLICATE_PRODUCT_CODE', existingId: String(existing._id) }
    );
  }
}

async function get(id) {
  const rows = await findProductsLean({ _id: id, deletedAt: null });
  const row = rows[0];
  if (!row) throw new ApiError(404, nf);
  return toPlain(row);
}

async function create(body, user) {
  const skuTrim = body.sku != null ? String(body.sku).trim().toUpperCase() : '';
  const hsnTrim = body.hsn_code != null ? String(body.hsn_code).trim().toUpperCase() : '';
  const gstPercent = Number(body.gst_percent ?? 18);
  if (!Number.isFinite(gstPercent) || gstPercent < 0 || gstPercent > 100) {
    throw new ApiError(400, 'Invalid GST percent');
  }

  const basePrice = Number(body.base_price);
  if (!Number.isFinite(basePrice) || basePrice < 0) {
    throw new ApiError(400, 'Invalid base_price');
  }

  const minSaleRate = Number(body.minimum_sale_rate);
  if (!Number.isFinite(minSaleRate) || minSaleRate < 0) {
    throw new ApiError(400, 'Invalid minimum_sale_rate');
  }

  const typeRaw =
    body.product_type != null && String(body.product_type).trim()
      ? String(body.product_type).trim()
      : 'individual';
  if (!PRODUCT_TYPES.has(typeRaw)) throw new ApiError(400, 'Invalid product_type');

  const payload = {
    ...(body.company_id ? { company_id: body.company_id } : {}),
    product_name: String(body.product_name).trim(),
    product_type: typeRaw,
    generic_name: body.generic_name != null ? String(body.generic_name).trim() : '',
    aliases: Array.isArray(body.aliases) ? body.aliases.map(x => String(x ?? '').trim().toLowerCase()).filter(Boolean) : [],
    sku: skuTrim || undefined,
    hsn_code: hsnTrim || undefined,
    product_group: body.product_group,
    product_categories: Array.isArray(body.product_categories)
      ? body.product_categories
      : typeof body.product_categories === 'string'
        ? body.product_categories.split(',').map((s) => s.trim()).filter(Boolean)
        : [],
    brand: body.brand,
    manufacturer: body.manufacturer,
    unit: body.unit,
    base_price: basePrice,
    minimum_sale_rate: minSaleRate,
    gst_percent: gstPercent,
    is_active: body.is_active !== false,
    is_featured: body.is_featured === true,
  };

  const desc = body.description != null ? sanitizeRichHtml(body.description) : '';
  if (desc) payload.description = desc;

  const mrp = body.mrp;
  if (mrp !== undefined && mrp !== null && mrp !== '') payload.mrp = coerceNonNegNumber(mrp, 'mrp');

  const wm = body.warranty_months;
  if (wm !== undefined && wm !== null && wm !== '') {
    payload.warranty_months = coerceNonNegInt(wm, 'warranty_months');
  }

  if (body.unit_weight_kg !== undefined && body.unit_weight_kg !== null && body.unit_weight_kg !== '') {
    payload.unit_weight_kg = coerceNonNegNumber(body.unit_weight_kg, 'unit_weight_kg');
  }
  if (body.units_per_box !== undefined && body.units_per_box !== null && body.units_per_box !== '') {
    payload.units_per_box = coerceUnitsPerBox(body.units_per_box);
  }

  if (Array.isArray(body.tags)) {
    payload.tags = body.tags.map(x => String(x ?? '').trim().toLowerCase()).filter(Boolean);
  }

  if (user) {
    payload.created_by = user._id;
  }

  await resolveProductRefs(payload, user);
  await assertUniqueScopedSku(payload.sku, payload.company_id || null);

  const doc = await getModels().Product.create(payload);
  const [populatedDoc] = await findProductsLean({ _id: doc._id });
  const plain = toPlain(populatedDoc);

  if (user) {
    await activityService.create({
      actor: user._id,
      entity_type: 'product',
      entity_id: plain._id,
      action: 'created',
      message: `Product ${plain.product_name}`,
    });
  }
  return plain;
}

async function update(id, patch, user) {
  const doc = await getModels().Product.findOne({ _id: id, deletedAt: null }).lean();
  if (!doc) throw new ApiError(404, nf);

  const sanitized = sanitizePatch(patch);
  if (Object.keys(sanitized).length === 0) {
    throw new ApiError(400, 'No valid fields to patch');
  }

  await resolveProductRefs(sanitized, user, doc);
  if (sanitized.sku !== undefined && sanitized.sku) {
    const targetCompanyId =
      sanitized.company_id !== undefined ? sanitized.company_id : doc.company_id;
    await assertUniqueScopedSku(sanitized.sku, targetCompanyId || null, id);
  }

  if (user) {
    sanitized.updated_by = user._id;
  }

  await getModels().Product.updateOne({ _id: id }, { $set: sanitized });

  if (user) {
    await activityService.create({
      actor: user._id,
      entity_type: 'product',
      entity_id: id,
      action: 'updated',
      message: 'Product updated',
    });
  }

  const [populatedDoc] = await findProductsLean({ _id: id, deletedAt: null });
  return toPlain(populatedDoc);
}

async function listDeleted() {
  const rows = await listDeletedLean(getModels().Product, {});
  return rows.map(toPlain);
}

async function softDelete(id, user) {
  const doc = await softDeleteActiveById(getModels().Product, id, { notFoundMessage: nf });
  const plain = toPlain(doc.toObject());
  await activityService.create({
    actor: user._id,
    entity_type: 'product',
    entity_id: plain._id,
    action: 'deleted',
    message: `Product ${plain.product_name} soft-deleted`,
  });
  return plain;
}

async function restore(id, user) {
  const existingDeleted = await getModels()
    .Product.findOne({ _id: id, deletedAt: { $ne: null } })
    .setOptions({ includeDeleted: true })
    .select('_id sku company_id')
    .lean();
  if (!existingDeleted) throw new ApiError(404, nf);
  if (existingDeleted.sku) {
    await assertUniqueScopedSku(existingDeleted.sku, existingDeleted.company_id || null, id);
  }
  const doc = await restoreSoftDeletedById(getModels().Product, id, { notFoundMessage: nf });
  const plain = toPlain(doc.toObject());
  await activityService.create({
    actor: user._id,
    entity_type: 'product',
    entity_id: plain._id,
    action: 'restored',
    message: `Product ${plain.product_name} restored`,
  });
  return plain;
}

async function bulkCreate(items, user) {
  if (!Array.isArray(items)) {
    throw new ApiError(400, 'Payload must be an array of products');
  }

  const { Product } = getModels();
  const createdProducts = [];

  for (const item of items) {
    const name = item.product_name != null ? String(item.product_name).trim() : '';
    if (!name) continue;

    const priceRaw = item.base_price ?? item.default_price;
    const basePrice = Number(priceRaw);
    if (!Number.isFinite(basePrice) || basePrice < 0) continue;

    const minSaleRateRaw = item.minimum_sale_rate ?? basePrice;
    const minSaleRate = Number(minSaleRateRaw);
    if (!Number.isFinite(minSaleRate) || minSaleRate < 0) continue;

    const skuTrim = item.sku != null ? String(item.sku).trim().toUpperCase() : '';
    const hsnRaw = item.hsn_code ?? item.hsn;
    const hsnTrim = hsnRaw != null ? String(hsnRaw).trim().toUpperCase() : '';
    const gstPercent = Number(item.gst_percent ?? item.default_gst_rate ?? item.gst_rate ?? 18);
    const unitVal = item.unit != null && String(item.unit).trim() ? String(item.unit).trim() : undefined;
    const typeRaw =
      item.product_type != null && String(item.product_type).trim()
        ? String(item.product_type).trim().toLowerCase()
        : 'individual';

    const brandName = item.brand != null ? String(item.brand).trim() : '';
    const mfrName = item.manufacturer != null ? String(item.manufacturer).trim() : '';

    const payload = {
      ...(item.company_id ? { company_id: item.company_id } : {}),
      product_name: name,
      product_type: PRODUCT_TYPES.has(typeRaw) ? typeRaw : 'individual',
      generic_name: item.generic_name != null ? String(item.generic_name).trim() : '',
      aliases: Array.isArray(item.aliases) ? item.aliases.map(x => String(x ?? '').trim().toLowerCase()).filter(Boolean) : [],
      sku: skuTrim || undefined,
      hsn_code: hsnTrim || undefined,
      product_group: item.product_group,
      brand: brandName || undefined,
      manufacturer: mfrName || undefined,
      unit: unitVal,
      base_price: basePrice,
      minimum_sale_rate: minSaleRate,
      gst_percent: gstPercent,
      is_active: item.is_active !== false,
      is_featured: item.is_featured === true,
    };

    if (item.description != null) {
      const cleanDesc = sanitizeRichHtml(item.description);
      if (cleanDesc) payload.description = cleanDesc;
    }
    if (item.mrp != null && item.mrp !== '') payload.mrp = Number(item.mrp);
    if (item.warranty_months != null && item.warranty_months !== '') payload.warranty_months = Math.floor(Number(item.warranty_months));
    if (item.unit_weight_kg != null && item.unit_weight_kg !== '') {
      payload.unit_weight_kg = coerceNonNegNumber(item.unit_weight_kg, 'unit_weight_kg');
    }
    if (item.units_per_box != null && item.units_per_box !== '') {
      payload.units_per_box = coerceUnitsPerBox(item.units_per_box);
    }
    if (Array.isArray(item.tags)) {
      payload.tags = item.tags.map(x => String(x ?? '').trim().toLowerCase()).filter(Boolean);
    }
    if (user) {
      payload.created_by = user._id;
    }

    await resolveProductRefs(payload, user);
    await assertUniqueScopedSku(payload.sku, payload.company_id || null);

    const doc = await Product.create(payload);
    const [populatedDoc] = await findProductsLean({ _id: doc._id });
    createdProducts.push(toPlain(populatedDoc));
  }

  if (createdProducts.length > 0 && user) {
    await activityService.create({
      actor: user._id,
      entity_type: 'product',
      entity_id: createdProducts[0]._id,
      action: 'created',
      message: `Bulk uploaded ${createdProducts.length} products`,
    });
  }

  return createdProducts;
}

async function bulkDelete(ids, user) {
  if (!Array.isArray(ids) || ids.length === 0) {
    return { count: 0, deletedIds: [] };
  }

  const { Product } = getModels();

  const docs = await Product.find({
    _id: { $in: ids },
    deletedAt: null,
  });

  const deletedIds = [];
  const deletedNames = [];

  for (const doc of docs) {
    await doc.softDelete();
    deletedIds.push(doc._id.toString());
    deletedNames.push(doc.product_name);
  }

  if (deletedIds.length > 0 && user) {
    await activityService.create({
      actor: user._id,
      entity_type: "product",
      entity_id: deletedIds[0],
      action: "deleted",
      message: `Bulk soft-deleted ${deletedIds.length} products: ${deletedNames.join(", ")}`,
    });
  }

  return {
    count: deletedIds.length,
    deletedIds,
  };
}

async function syncFromGoogleSheet(row) {
  console.log('[DEBUG] syncFromGoogleSheet row:', JSON.stringify(row));
  const { Product } = getModels();

  if (!row || typeof row !== 'object') {
    throw new ApiError(400, 'Invalid row payload');
  }

  // Match strictly by ID (HSN codes can be shared across multiple products)
  const rawId = row._id || row.id || row.product_id;
  const isMongoId = rawId && mongoose.Types.ObjectId.isValid(rawId);

  let doc = null;
  if (isMongoId) {
    doc = await Product.findOne({ _id: rawId, deletedAt: null }).lean();
  }

  const skuVal = row.sku != null ? String(row.sku).trim().toUpperCase() : '';
  const hasHsnKey =
    Object.prototype.hasOwnProperty.call(row, 'hsn_code') ||
    Object.prototype.hasOwnProperty.call(row, 'hsn');
  const hsnRaw = row.hsn_code ?? row.hsn;
  const hsnVal = hsnRaw != null ? String(hsnRaw).trim().toUpperCase() : '';

  // Parse attributes
  const priceRaw = row.base_price ?? row.price ?? row.default_price;
  const basePrice = priceRaw !== undefined && priceRaw !== '' ? Number(priceRaw) : undefined;

  const minSaleRaw = row.minimum_sale_rate ?? row.min_sale_rate ?? basePrice;
  const minSaleRate = minSaleRaw !== undefined && minSaleRaw !== '' ? Number(minSaleRaw) : undefined;

  const gstRaw = row.gst_percent ?? row.gst_rate ?? row.gst;
  const gstPercent = gstRaw !== undefined && gstRaw !== '' ? Number(gstRaw) : undefined;

  const mrpRaw = row.mrp;
  const mrp = mrpRaw !== undefined && mrpRaw !== '' ? Number(mrpRaw) : undefined;

  const wmRaw = row.warranty_months ?? row.warranty;
  const warrantyMonths = wmRaw !== undefined && wmRaw !== '' ? Math.floor(Number(wmRaw)) : undefined;

  const unitFromRow =
    row.unit != null && String(row.unit).trim() ? legacySlugToUnitName(row.unit) || String(row.unit).trim() : undefined;
  const typeRaw = row.product_type
    ? String(row.product_type).trim().toLowerCase()
    : undefined;
  const activeRaw = row.is_active ?? row.active;
  const isActive = activeRaw !== undefined ? (String(activeRaw).toLowerCase() === 'true' || activeRaw === true || activeRaw === '1' || activeRaw === 1) : undefined;
  const featuredRaw = row.is_featured ?? row.featured;
  const isFeatured = featuredRaw !== undefined
    ? (String(featuredRaw).toLowerCase() === 'true' || featuredRaw === true || featuredRaw === '1' || featuredRaw === 1)
    : undefined;

  const payload = {};
  if (row.product_name || row.name) payload.product_name = String(row.product_name || row.name).trim();
  if (row.generic_name || row.generic) payload.generic_name = String(row.generic_name || row.generic).trim();

  if (row.aliases) {
    payload.aliases = Array.isArray(row.aliases)
      ? row.aliases.map(x => String(x ?? '').trim().toLowerCase()).filter(Boolean)
      : String(row.aliases).split(',').map(x => x.trim().toLowerCase()).filter(Boolean);
  }

  if (skuVal) payload.sku = skuVal;
  if (hasHsnKey) payload.hsn_code = hsnVal || null;
  if (row.product_group !== undefined || row.group !== undefined) {
    payload.product_group = String(row.product_group ?? row.group ?? '').trim();
  }
  if (row.product_categories !== undefined || row.categories !== undefined) {
    const rawCats = row.product_categories ?? row.categories;
    payload.product_categories = Array.isArray(rawCats)
      ? rawCats
      : String(rawCats ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  }
  if (row.brand !== undefined) payload.brand = String(row.brand ?? '').trim();
  if (row.manufacturer !== undefined) payload.manufacturer = String(row.manufacturer ?? '').trim();

  if (unitFromRow) {
    payload.unit = unitFromRow;
  }

  if (typeRaw && PRODUCT_TYPES.has(typeRaw)) {
    payload.product_type = typeRaw;
  }

  if (basePrice !== undefined && Number.isFinite(basePrice) && basePrice >= 0) payload.base_price = basePrice;
  if (minSaleRate !== undefined && Number.isFinite(minSaleRate) && minSaleRate >= 0) payload.minimum_sale_rate = minSaleRate;
  if (mrp !== undefined && Number.isFinite(mrp) && mrp >= 0) payload.mrp = mrp;
  if (gstPercent !== undefined && Number.isFinite(gstPercent) && gstPercent >= 0 && gstPercent <= 100) payload.gst_percent = gstPercent;
  if (warrantyMonths !== undefined && Number.isFinite(warrantyMonths) && warrantyMonths >= 0) payload.warranty_months = warrantyMonths;

  if (row.description || row.desc) {
    const cleanDesc = sanitizeRichHtml(row.description || row.desc);
    if (cleanDesc) payload.description = cleanDesc;
  }

  if (row.tags) {
    payload.tags = Array.isArray(row.tags)
      ? row.tags.map(x => String(x ?? '').trim().toLowerCase()).filter(Boolean)
      : String(row.tags).split(',').map(x => x.trim().toLowerCase()).filter(Boolean);
  }

  if (isActive !== undefined) payload.is_active = isActive;
  if (isFeatured !== undefined) payload.is_featured = isFeatured;

  // Names → ObjectIds (same as create/update). Without this, ObjectId fields
  // receive raw strings and save/cast fails.
  await resolveProductRefs(payload, null, doc);

  if (doc) {
    await Product.updateOne({ _id: doc._id }, { $set: payload });
    const [populated] = await findProductsLean({ _id: doc._id, deletedAt: null });
    return toPlain(populated);
  }

  // defaults
  if (!payload.product_name) payload.product_name = 'New Sheet Product';
  if (payload.base_price === undefined) payload.base_price = 0;
  if (payload.minimum_sale_rate === undefined) payload.minimum_sale_rate = payload.base_price;
  if (payload.unit === undefined) {
    const def = await getDefaultProductUnit();
    if (def) payload.unit = def._id;
  }
  if (payload.product_type === undefined) payload.product_type = 'individual';
  if (payload.gst_percent === undefined) payload.gst_percent = 18;

  const newDoc = await Product.create(payload);
  const [populated] = await findProductsLean({ _id: newDoc._id, deletedAt: null });
  return toPlain(populated);
}

async function getMetaOptions() {
  const { ProductGroup, ProductCategory, ProductBrand, ProductManufacturer, ProductUnit } = getModels();
  const { ensureProductUnitsSeeded } = require('../productUnits/productUnit.service');
  await ensureProductUnitsSeeded();

  const [groups, categories, brands, manufacturers, units] = await Promise.all([
    ProductGroup.find({ deletedAt: null }).sort({ name: 1 }).lean(),
    ProductCategory.find({ deletedAt: null }).sort({ name: 1 }).lean(),
    ProductBrand.find({ deletedAt: null }).sort({ name: 1 }).lean(),
    ProductManufacturer.find({ deletedAt: null }).sort({ name: 1 }).lean(),
    ProductUnit.find({ deletedAt: null, is_active: { $ne: false } }).sort({ name: 1 }).lean(),
  ]);

  return {
    groups: groups.map(toPlain),
    categories: categories.map(toPlain),
    brands: brands.map(toPlain),
    manufacturers: manufacturers.map(toPlain),
    units: units.map(toPlain),
  };
}

const fs = require('fs');
const path = require('path');

function getProductCache() {
  const dockerPath = '/proto-contracts';
  const contracts = require(
    fs.existsSync(dockerPath) ? dockerPath : path.resolve(__dirname, '../../../../proto-contracts')
  );
  return contracts.createNamespaceCache('product', () => process.env.CACHE_GRPC_ADDR || '');
}

async function invalidateProductCache({ id, ids, includeMeta = true } = {}) {
  const cache = getProductCache();
  const keys = [];
  if (id) keys.push(`item:${id}`);
  if (Array.isArray(ids)) {
    for (const i of ids) if (i) keys.push(`item:${i}`);
  }
  if (includeMeta) keys.push('meta:options');
  await Promise.all([
    keys.length ? cache.delMany(keys) : Promise.resolve(0),
    cache.invalidatePrefix('list:'),
  ]);
}

module.exports = {
  list: async (query = {}) => {
    const cache = getProductCache();
    return cache.getOrSet(`list:${cache.hashQuery(query)}`, () => list(query), 60);
  },
  get: async (id) => {
    const cache = getProductCache();
    return cache.getOrSet(`item:${id}`, () => get(id), 300);
  },
  create: async (body, user) => {
    const res = await create(body, user);
    void invalidateProductCache({ id: res?._id || res?.id, includeMeta: true });
    return res;
  },
  update: async (id, patch, user) => {
    const res = await update(id, patch, user);
    void invalidateProductCache({ id, includeMeta: true });
    return res;
  },
  listDeleted,
  softDelete: async (id, user) => {
    const res = await softDelete(id, user);
    void invalidateProductCache({ id, includeMeta: true });
    return res;
  },
  restore: async (id, user) => {
    const res = await restore(id, user);
    void invalidateProductCache({ id, includeMeta: true });
    return res;
  },
  bulkCreate: async (items, user) => {
    const res = await bulkCreate(items, user);
    const createdIds = Array.isArray(res?.created) ? res.created.map((p) => p?._id || p?.id).filter(Boolean) : [];
    void invalidateProductCache({ ids: createdIds, includeMeta: true });
    return res;
  },
  bulkDelete: async (ids, user) => {
    const res = await bulkDelete(ids, user);
    void invalidateProductCache({ ids: Array.isArray(ids) ? ids : [], includeMeta: true });
    return res;
  },
  syncFromGoogleSheet: async (row) => {
    const res = await syncFromGoogleSheet(row);
    void invalidateProductCache({ id: res?._id || res?.id, includeMeta: true });
    return res;
  },
  getMetaOptions: async () => {
    const cache = getProductCache();
    return cache.getOrSet('meta:options', () => getMetaOptions(), 600);
  },
};

