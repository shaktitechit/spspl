/**
 * @fileoverview ProductCategories: business rules and mongoose persistence helpers.
 * @module modules/productCategories/productCategory.service
 */
const mongoose = require('mongoose');
const { getModels } = require('../../data/mongoRegistry');
const { toPlain } = require('../../utils/mongoJson');
const { ApiError } = require('../../utils/ApiError');
const activityService = require('../activity/activity.service');

function escapeRegex(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function list(query = {}) {
  const { ProductCategory } = getModels();
  const filter = { deletedAt: null };

  if (query.search) {
    filter.name = { $regex: escapeRegex(String(query.search).trim()), $options: 'i' };
  }

  if (query.is_active !== undefined && query.is_active !== '') {
    filter.is_active = query.is_active === 'true' || query.is_active === true;
  } else if (query.status && query.status !== 'all') {
    if (query.status === 'active') {
      filter.is_active = { $ne: false };
    } else if (query.status === 'inactive') {
      filter.is_active = false;
    }
  }

  if (query.is_featured != null && query.is_featured !== '' && query.is_featured !== 'all') {
    const featuredRaw = String(query.is_featured).toLowerCase();
    if (featuredRaw === 'true' || featuredRaw === '1') {
      filter.is_featured = true;
    } else if (featuredRaw === 'false' || featuredRaw === '0') {
      filter.is_featured = { $ne: true };
    }
  }

  if (
    query.is_included_in_sales_list != null &&
    query.is_included_in_sales_list !== '' &&
    query.is_included_in_sales_list !== 'all'
  ) {
    const val = String(query.is_included_in_sales_list).trim().toLowerCase();
    if (val === 'yes') {
      filter.is_included_in_sales_list = { $ne: 'no' };
    } else if (val === 'no') {
      filter.is_included_in_sales_list = 'no';
    }
  }

  const limit = parseInt(query.limit, 10) || 100;
  const page = parseInt(query.page, 10) || 1;
  const skip = (page - 1) * limit;

  const [total, rows] = await Promise.all([
    ProductCategory.countDocuments(filter),
    ProductCategory.find(filter)
      .sort({ name: 1 })
      .skip(skip)
      .limit(limit)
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
  const { ProductCategory } = getModels();
  const row = await ProductCategory.findOne({ _id: id, deletedAt: null }).lean();
  if (!row) throw new ApiError(404, 'Product Category not found');
  return toPlain(row);
}

async function create(body, user) {
  const { ProductCategory } = getModels();
  const name = String(body.name).trim();

  const existing = await ProductCategory.findOne({
    name: { $regex: new RegExp(`^${escapeRegex(name)}$`, 'i') },
    deletedAt: null,
  });
  if (existing) throw new ApiError(400, `Product Category with name "${name}" already exists`);

  const doc = await ProductCategory.create({
    name,
    description: body.description ? String(body.description).trim() : undefined,
    is_active: body.is_active !== false,
    is_featured: !!body.is_featured,
    is_included_in_sales_list:
      String(body.is_included_in_sales_list || 'yes').trim().toLowerCase() === 'no'
        ? 'no'
        : 'yes',
    created_by: user?._id,
  });

  await activityService.create({
    actor: user?._id,
    entity_type: 'product_category',
    entity_id: doc._id,
    action: 'created',
    message: `Product Category "${name}" created.`,
  });

  return toPlain(doc.toObject());
}

async function update(id, body, user) {
  const { ProductCategory } = getModels();
  const doc = await ProductCategory.findOne({ _id: id, deletedAt: null });
  if (!doc) throw new ApiError(404, 'Product Category not found');

  if (body.name !== undefined) {
    const name = String(body.name).trim();
    if (!name) throw new ApiError(400, 'name cannot be empty');

    const existing = await ProductCategory.findOne({
      _id: { $ne: id },
      name: { $regex: new RegExp(`^${escapeRegex(name)}$`, 'i') },
      deletedAt: null,
    });
    if (existing) throw new ApiError(400, `Product Category with name "${name}" already exists`);

    doc.name = name;
  }

  if (body.description !== undefined) {
    doc.description = body.description ? String(body.description).trim() : null;
  }
  if (body.is_active !== undefined) {
    doc.is_active = !!body.is_active;
  }
  if (body.is_featured !== undefined) {
    doc.is_featured = !!body.is_featured;
  }
  if (body.is_included_in_sales_list !== undefined) {
    doc.is_included_in_sales_list =
      String(body.is_included_in_sales_list).trim().toLowerCase() === 'no' ? 'no' : 'yes';
  }
  doc.updated_by = user?._id;

  await doc.save();

  await activityService.create({
    actor: user?._id,
    entity_type: 'product_category',
    entity_id: doc._id,
    action: 'updated',
    message: `Product Category "${doc.name}" updated.`,
  });

  return toPlain(doc.toObject());
}

async function softDelete(id, user) {
  const { ProductCategory } = getModels();
  const doc = await ProductCategory.findOne({ _id: id, deletedAt: null });
  if (!doc) throw new ApiError(404, 'Product Category not found');

  doc.deletedAt = new Date();
  doc.updated_by = user?._id;
  await doc.save();

  await activityService.create({
    actor: user?._id,
    entity_type: 'product_category',
    entity_id: doc._id,
    action: 'deleted',
    message: `Product Category "${doc.name}" soft deleted.`,
  });

  return { success: true };
}

async function bulkCreate(bodies, user) {
  if (!Array.isArray(bodies)) throw new ApiError(400, 'Array of objects required');
  const results = [];
  for (const body of bodies) {
    try {
      const res = await create(body, user);
      results.push({ success: true, data: res });
    } catch (err) {
      results.push({ success: false, error: err.message, input: body });
    }
  }
  return results;
}

async function bulkDelete(ids, user) {
  const listIds = Array.isArray(ids) ? ids : Array.isArray(ids?.ids) ? ids.ids : null;
  if (!listIds) throw new ApiError(400, 'Array of IDs required');
  const results = [];
  for (const id of listIds) {
    try {
      await softDelete(id, user);
      results.push({ success: true, id });
    } catch (err) {
      results.push({ success: false, error: err.message, id });
    }
  }
  return results;
}

async function getProducts(id) {
  const { findProductsLean } = require('../products/productRefs');
  const rows = await findProductsLean({ product_categories: id, deletedAt: null });
  return rows.map(toPlain);
}

/**
 * Many-to-many association: adds this category to selected products ($addToSet)
 * and removes only this category from unselected products ($pull),
 * preserving any other categories those products belong to.
 */
async function associateProducts(id, productIds, user) {
  if (!Array.isArray(productIds)) throw new ApiError(400, 'productIds must be an array of strings');
  if (!mongoose.Types.ObjectId.isValid(id)) throw new ApiError(400, 'Invalid category id');

  const categoryObjectId = new mongoose.Types.ObjectId(id);
  const { Product, ProductCategory } = getModels();
  const category = await ProductCategory.findOne({ _id: categoryObjectId, deletedAt: null }).lean();
  if (!category) throw new ApiError(404, 'Product Category not found');

  const validIds = [...new Set(productIds.map((pid) => String(pid).trim()).filter((pid) => mongoose.Types.ObjectId.isValid(pid)))];

  if (validIds.length > 0) {
    await Product.updateMany(
      { _id: { $in: validIds } },
      {
        $addToSet: { product_categories: categoryObjectId },
        $set: { updated_by: user?._id },
      }
    );
  }

  await Product.updateMany(
    { product_categories: categoryObjectId, _id: { $nin: validIds } },
    {
      $pull: { product_categories: categoryObjectId },
      $set: { updated_by: user?._id },
    }
  );

  return { success: true, count: validIds.length };
}

module.exports = {
  list,
  get,
  create,
  update,
  softDelete,
  bulkCreate,
  bulkDelete,
  getProducts,
  associateProducts,
};
