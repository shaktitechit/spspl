/**
 * @fileoverview PartyCategories: business rules and persistence.
 */
const mongoose = require('mongoose');
const { getModels } = require('../../data/mongoRegistry');
const { toPlain } = require('../../utils/mongoJson');
const { ApiError } = require('../../utils/ApiError');
const activityService = require('../activity/activity.service');
const { escapeRegex } = require('../parties/partyGeoBulk.util');

function buildListFilter(query = {}) {
  const filter = { deletedAt: null };

  if (query.search) {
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
  const { PartyCategory, Party } = getModels();
  const filter = buildListFilter(query);

  const limit = parseInt(query.limit, 10) || 100;
  const page = parseInt(query.page, 10) || 1;
  const skip = (page - 1) * limit;

  const [total, rows] = await Promise.all([
    PartyCategory.countDocuments(filter),
    PartyCategory.find(filter).sort({ name: 1 }).skip(skip).limit(limit).lean(),
  ]);

  const categoryIds = rows.map((r) => r._id).filter(Boolean);
  const countMap = new Map();
  if (categoryIds.length > 0) {
    const counts = await Party.aggregate([
      { $match: { category_id: { $in: categoryIds }, deletedAt: null } },
      { $group: { _id: '$category_id', count: { $sum: 1 } } },
    ]);
    for (const c of counts) {
      countMap.set(String(c._id), c.count);
    }
  }

  return {
    total,
    page,
    limit,
    pages: Math.ceil(total / limit),
    data: rows.map((r) => ({
      ...toPlain(r),
      parties_count: countMap.get(String(r._id)) ?? 0,
    })),
  };
}

async function get(id) {
  const { PartyCategory } = getModels();
  const record = await PartyCategory.findOne({ _id: id, deletedAt: null }).lean();
  if (!record) throw new ApiError(404, 'Party category not found');
  return toPlain(record);
}

async function create(body, user) {
  const { PartyCategory } = getModels();
  const name = String(body.name || '').trim();

  const dup = await PartyCategory.findOne({
    name: new RegExp(`^${escapeRegex(name)}$`, 'i'),
    deletedAt: null,
  }).lean();
  if (dup) throw new ApiError(409, `Party category named "${name}" already exists`);

  const doc = new PartyCategory({
    name,
    description: body.description != null ? String(body.description).trim() : '',
    is_active: body.is_active !== false,
    created_by: user?._id,
  });

  await doc.save();

  await activityService.create({
    actor: user?._id,
    entity_type: 'party',
    entity_id: doc._id,
    action: 'created',
    message: `Created party category: ${name}`,
  });

  return toPlain(doc.toObject());
}

async function update(id, body, user) {
  const { PartyCategory } = getModels();
  const record = await PartyCategory.findOne({ _id: id, deletedAt: null });
  if (!record) throw new ApiError(404, 'Party category not found');

  if (body.name !== undefined) {
    const name = String(body.name || '').trim();
    if (!name) throw new ApiError(400, 'name is required');
    const dup = await PartyCategory.findOne({
      name: new RegExp(`^${escapeRegex(name)}$`, 'i'),
      _id: { $ne: id },
      deletedAt: null,
    }).lean();
    if (dup) throw new ApiError(409, `Party category named "${name}" already exists`);
    record.name = name;
  }

  if (body.description !== undefined) {
    record.description = body.description != null ? String(body.description).trim() : '';
  }
  if (body.is_active !== undefined) {
    record.is_active = body.is_active === true || body.is_active === 'true';
  }

  record.updated_by = user?._id;
  await record.save();

  await activityService.create({
    actor: user?._id,
    entity_type: 'party',
    entity_id: record._id,
    action: 'updated',
    message: `Updated party category: ${record.name}`,
  });

  return toPlain(record.toObject());
}

async function softDelete(id, user) {
  const { PartyCategory, Party } = getModels();
  const record = await PartyCategory.findOne({ _id: id, deletedAt: null });
  if (!record) throw new ApiError(404, 'Party category not found');

  record.deletedAt = new Date();
  record.updated_by = user?._id;
  await record.save();

  await Party.updateMany(
    { category_id: record._id, deletedAt: null },
    { $set: { category_id: null } }
  );

  await activityService.create({
    actor: user?._id,
    entity_type: 'party',
    entity_id: record._id,
    action: 'deleted',
    message: `Deleted party category: ${record.name}`,
  });

  return { success: true };
}

async function getParties(id) {
  const { PartyCategory, Party } = getModels();
  const record = await PartyCategory.findOne({ _id: id, deletedAt: null }).lean();
  if (!record) throw new ApiError(404, 'Party category not found');

  const parties = await Party.find({ category_id: id, deletedAt: null })
    .sort({ party_name: 1 })
    .lean();
  return parties.map(toPlain);
}

async function associateParties(id, partyIds = [], user) {
  const { PartyCategory, Party } = getModels();
  const record = await PartyCategory.findOne({ _id: id, deletedAt: null }).lean();
  if (!record) throw new ApiError(404, 'Party category not found');

  const validIds = Array.from(
    new Set(
      (Array.isArray(partyIds) ? partyIds : [])
        .map((pid) => String(pid || '').trim())
        .filter((pid) => mongoose.Types.ObjectId.isValid(pid))
    )
  ).map((pid) => new mongoose.Types.ObjectId(pid));

  await Party.updateMany(
    { category_id: id, _id: { $nin: validIds }, deletedAt: null },
    { $set: { category_id: null } }
  );

  if (validIds.length > 0) {
    await Party.updateMany(
      { _id: { $in: validIds }, deletedAt: null },
      { $set: { category_id: id } }
    );
  }

  await activityService.create({
    actor: user?._id,
    entity_type: 'party',
    entity_id: record._id,
    action: 'updated',
    message: `Associated ${validIds.length} parties with category: ${record.name}`,
  });

  return { success: true, count: validIds.length };
}

module.exports = {
  list,
  get,
  create,
  update,
  softDelete,
  getParties,
  associateParties,
};
