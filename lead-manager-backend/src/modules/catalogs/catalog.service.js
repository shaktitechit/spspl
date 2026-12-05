/**
 * @fileoverview Service for managing Catalog Documents (PDFs, Images, Brochures, Datasheets).
 * @module modules/catalogs/catalog.service
 */
const crypto = require('crypto');
const mongoose = require('mongoose');
const { getModels } = require('../../data/mongoRegistry');
const { ApiError } = require('../../utils/ApiError');
const fileManagement = require('../../services/fileManagement');
const cacheService = require('../../services/cache.service');
const compressionService = require('../../services/compression.service');

function parseArrayField(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value.filter(Boolean);
  if (typeof value === 'string') {
    return value
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

function parseProductIds(value) {
  const arr = parseArrayField(value);
  return arr
    .filter((id) => mongoose.Types.ObjectId.isValid(id))
    .map((id) => new mongoose.Types.ObjectId(id));
}

/**
 * Uploads a file via fileManagement if available, with graceful fallback.
 */
async function uploadCatalogFile(file, user) {
  if (!file || !file.buffer) {
    throw new ApiError(400, 'A document file (PDF or image) is required');
  }

  const originalName = file.originalname ? file.originalname.trim() : 'catalog_document';
  const mimeType = file.mimetype || 'application/octet-stream';

  // Automatically compress image or PDF before uploading to storage
  const compResult = await compressionService.compressDocument(file);
  const fileToUpload = {
    ...file,
    buffer: compResult.buffer,
    size: compResult.size,
  };

  try {
    const attachmentRecord = await fileManagement.uploadMulterFile(
      fileToUpload,
      'catalog_document',
      new mongoose.Types.ObjectId()
    );

    return {
      file_id: String(attachmentRecord.filename || attachmentRecord.file_name || attachmentRecord._id),
      filename: String(attachmentRecord.filename || attachmentRecord.file_name || originalName),
      original_name: attachmentRecord.original_name || originalName,
      mime_type: attachmentRecord.mime_type || mimeType,
      size: compResult.size,
      original_size: compResult.original_size,
      compression_ratio: compResult.compression_ratio,
      url: attachmentRecord.url || '',
    };
  } catch (err) {
    console.error('[CatalogService] uploadCatalogFile failed:', err.message, err.stack);
    throw new ApiError(500, `Failed to upload document file: ${err.message}`);
  }
}

/**
 * Create a new Catalog Document.
 */
async function create(body = {}, file = null, user = {}) {
  const { CatalogDocument } = getModels();

  if (!body.title || !String(body.title).trim()) {
    throw new ApiError(400, 'Title is required for Catalog Document');
  }

  let fileInfo;
  if (file && file.buffer) {
    fileInfo = await uploadCatalogFile(file, user);
  } else if (body.file_id || body.filename || body.url) {
    fileInfo = {
      file_id: body.file_id || body.filename || `cat_${crypto.randomBytes(8).toString('hex')}`,
      filename: body.filename || body.original_name || 'document',
      original_name: body.original_name || body.filename || 'document',
      mime_type: body.mime_type || 'application/pdf',
      size: Number(body.size) || 0,
      url: body.url || '',
    };
  } else {
    throw new ApiError(400, 'Document file (PDF or Image) is required');
  }

  const tags = parseArrayField(body.tags);
  const applicable_products = parseProductIds(body.applicable_products);

  const docData = {
    title: String(body.title).trim(),
    code: body.code ? String(body.code).trim().toUpperCase() : undefined,
    category: body.category || 'brochure',
    description: body.description ? String(body.description).trim() : undefined,
    tags,

    file_id: fileInfo.file_id,
    filename: fileInfo.filename,
    original_name: fileInfo.original_name,
    mime_type: fileInfo.mime_type,
    size: fileInfo.size,
    original_size: fileInfo.original_size || fileInfo.size,
    compression_ratio: fileInfo.compression_ratio || 0,
    url: fileInfo.url,
    thumbnail_url: body.thumbnail_url || undefined,

    applicable_products,
    department:
      body.department && mongoose.Types.ObjectId.isValid(body.department)
        ? new mongoose.Types.ObjectId(body.department)
        : undefined,

    is_active: body.is_active !== undefined ? Boolean(body.is_active && body.is_active !== 'false') : true,
    is_featured: Boolean(body.is_featured && body.is_featured !== 'false'),
    sort_order: Number(body.sort_order) || 0,
    download_count: 0,

    created_by: user?._id || user?.id,
    updated_by: user?._id || user?.id,
  };

  const doc = await CatalogDocument.create(docData);
  await cacheService.invalidateCatalogs();

  return await CatalogDocument.findById(doc._id)
    .populate('created_by', 'name email')
    .populate('applicable_products', 'product_name sku mrp unit');
}

/**
 * List catalog documents with filtering, search, and pagination.
 */
async function list(query = {}) {
  const hash = crypto.createHash('md5').update(JSON.stringify(query)).digest('hex');
  const cacheKey = `${cacheService.PREFIX}:catalog:list:${hash}`;

  return await cacheService.getOrSet(cacheKey, async () => {
    const { CatalogDocument } = getModels();
    const filter = { deletedAt: null };

    if (query.category && query.category !== 'all') {
      filter.category = query.category;
    }

    if (query.is_active !== undefined) {
      filter.is_active = String(query.is_active) === 'true';
    }

    if (query.is_featured !== undefined) {
      filter.is_featured = String(query.is_featured) === 'true';
    }

    if (query.product_id && mongoose.Types.ObjectId.isValid(query.product_id)) {
      filter.applicable_products = new mongoose.Types.ObjectId(query.product_id);
    }

    if (query.search && String(query.search).trim()) {
      const regex = new RegExp(String(query.search).trim(), 'i');
      filter.$or = [
        { title: regex },
        { code: regex },
        { description: regex },
        { tags: regex },
        { original_name: regex },
      ];
    }

    const page = Math.max(1, parseInt(query.page, 10) || 1);
    const limit = Math.min(200, Math.max(1, parseInt(query.limit, 10) || 50));
    const skip = (page - 1) * limit;

    const [total, items] = await Promise.all([
      CatalogDocument.countDocuments(filter),
      CatalogDocument.find(filter)
        .populate('created_by', 'name email')
        .populate('applicable_products', 'product_name sku mrp unit')
        .sort({ is_featured: -1, sort_order: 1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
    ]);

    return {
      catalogs: items,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  });
}

/**
 * Get single catalog document by ID.
 */
async function getById(id) {
  const { CatalogDocument } = getModels();
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, 'Invalid Catalog Document ID');
  }

  const doc = await CatalogDocument.findOne({ _id: id, deletedAt: null })
    .populate('created_by', 'name email')
    .populate('applicable_products', 'product_name sku mrp unit');

  if (!doc) {
    throw new ApiError(404, 'Catalog Document not found');
  }

  return doc;
}

/**
 * Update an existing catalog document.
 */
async function update(id, body = {}, file = null, user = {}) {
  const { CatalogDocument } = getModels();
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, 'Invalid Catalog Document ID');
  }

  const doc = await CatalogDocument.findOne({ _id: id, deletedAt: null });
  if (!doc) {
    throw new ApiError(404, 'Catalog Document not found');
  }

  if (file && file.buffer) {
    const fileInfo = await uploadCatalogFile(file, user);
    doc.file_id = fileInfo.file_id;
    doc.filename = fileInfo.filename;
    doc.original_name = fileInfo.original_name;
    doc.mime_type = fileInfo.mime_type;
    doc.size = fileInfo.size;
    doc.original_size = fileInfo.original_size || fileInfo.size;
    doc.compression_ratio = fileInfo.compression_ratio || 0;
    doc.url = fileInfo.url;
  }

  if (body.title !== undefined) doc.title = String(body.title).trim();
  if (body.code !== undefined) doc.code = body.code ? String(body.code).trim().toUpperCase() : undefined;
  if (body.category !== undefined) doc.category = body.category;
  if (body.description !== undefined) doc.description = String(body.description).trim();
  if (body.thumbnail_url !== undefined) doc.thumbnail_url = body.thumbnail_url;

  if (body.tags !== undefined) {
    doc.tags = parseArrayField(body.tags);
  }

  if (body.applicable_products !== undefined) {
    doc.applicable_products = parseProductIds(body.applicable_products);
  }

  if (body.department !== undefined) {
    doc.department =
      body.department && mongoose.Types.ObjectId.isValid(body.department)
        ? new mongoose.Types.ObjectId(body.department)
        : undefined;
  }

  if (body.is_active !== undefined) {
    doc.is_active = Boolean(body.is_active && body.is_active !== 'false');
  }
  if (body.is_featured !== undefined) {
    doc.is_featured = Boolean(body.is_featured && body.is_featured !== 'false');
  }
  if (body.sort_order !== undefined) {
    doc.sort_order = Number(body.sort_order) || 0;
  }

  doc.updated_by = user?._id || user?.id;
  await doc.save();

  await cacheService.invalidateCatalogs(id);

  return await CatalogDocument.findById(doc._id)
    .populate('created_by', 'name email')
    .populate('applicable_products', 'product_name sku mrp unit');
}

/**
 * Soft delete a catalog document.
 */
async function remove(id, user = {}) {
  const { CatalogDocument } = getModels();
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, 'Invalid Catalog Document ID');
  }

  const doc = await CatalogDocument.findOneAndUpdate(
    { _id: id, deletedAt: null },
    { $set: { deletedAt: new Date(), updated_by: user?._id || user?.id } },
    { new: true }
  );

  if (!doc) {
    throw new ApiError(404, 'Catalog Document not found');
  }

  await cacheService.invalidateCatalogs(id);
  return { message: 'Catalog Document deleted successfully' };
}

/**
 * Restore a soft-deleted catalog document.
 */
async function restore(id, user = {}) {
  const { CatalogDocument } = getModels();
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, 'Invalid Catalog Document ID');
  }

  const doc = await CatalogDocument.findOneAndUpdate(
    { _id: id, deletedAt: { $ne: null } },
    { $set: { deletedAt: null, updated_by: user?._id || user?.id } },
    { new: true }
  );

  if (!doc) {
    throw new ApiError(404, 'Deleted Catalog Document not found');
  }

  await cacheService.invalidateCatalogs(id);
  return { message: 'Catalog Document restored successfully', data: doc };
}

/**
 * Increment download/view counter.
 */
async function trackDownload(id) {
  const { CatalogDocument } = getModels();
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, 'Invalid Catalog Document ID');
  }

  const doc = await CatalogDocument.findOneAndUpdate(
    { _id: id, deletedAt: null },
    { $inc: { download_count: 1 } },
    { new: true }
  );

  if (!doc) {
    throw new ApiError(404, 'Catalog Document not found');
  }

  return { download_count: doc.download_count };
}

module.exports = {
  create,
  list,
  getById,
  update,
  remove,
  restore,
  trackDownload,
};
