/**
 * @fileoverview Controller for Catalog Documents in lead-manager-backend.
 * @module modules/catalogs/catalog.controller
 */
const axios = require('axios');
const asyncHandler = require('../../utils/asyncHandler');
const catalogService = require('./catalog.service');
const { getViewPresignedUrl, getDownloadPresignedUrl } = require('../../services/fileManagement');

function resolveFileId(item) {
  if (!item) return null;
  if (item.file_id && !String(item.file_id).includes('/')) {
    return String(item.file_id);
  }
  if (item.filename && !String(item.filename).includes('/')) {
    return String(item.filename);
  }
  if (item.url) {
    const match = String(item.url).match(/\/(?:api\/)?files\/([^/]+)/);
    if (match?.[1]) return match[1];
  }
  return null;
}

async function withFreshViewUrl(item) {
  if (!item) return item;
  const obj = item.toObject ? item.toObject() : { ...item };
  const fileId = resolveFileId(obj);
  if (!fileId) return obj;

  try {
    const [viewRes, downloadRes] = await Promise.allSettled([
      getViewPresignedUrl(fileId),
      getDownloadPresignedUrl(fileId),
    ]);
    if (viewRes.status === 'fulfilled' && viewRes.value) {
      obj.url = viewRes.value;
    }
    if (downloadRes.status === 'fulfilled' && downloadRes.value) {
      obj.download_url = downloadRes.value;
    }
  } catch {
    // Keep stored url if file-manager lookup fails
  }
  return obj;
}

exports.list = asyncHandler(async (req, res) => {
  const result = await catalogService.list(req.query);
  const populated = await Promise.all((result.catalogs || []).map(withFreshViewUrl));
  res.json({
    success: true,
    data: {
      catalogs: populated,
      pagination: result.pagination,
    },
  });
});

exports.getById = asyncHandler(async (req, res) => {
  const doc = await catalogService.getById(req.params.id);
  res.json({
    success: true,
    data: await withFreshViewUrl(doc),
  });
});

exports.getFile = asyncHandler(async (req, res) => {
  const doc = await catalogService.getById(req.params.id);
  const populated = await withFreshViewUrl(doc);
  const isDownload = req.query.download === '1' || req.query.download === 'true';
  const targetUrl = isDownload
    ? (populated.download_url || populated.url)
    : (populated.url || populated.download_url);
  if (!targetUrl) {
    return res.status(404).json({ success: false, message: 'File URL not available' });
  }

  if (String(req.query.format || '').toLowerCase() === 'json') {
    return res.json({ success: true, url: targetUrl });
  }

  // 302 Redirect directly to the freshly generated signed S3/MinIO URL
  res.redirect(302, targetUrl);
});

exports.create = asyncHandler(async (req, res) => {
  const doc = await catalogService.create(req.body, req.file || null, req.user);
  res.status(201).json({
    success: true,
    message: 'Catalog document uploaded successfully',
    data: await withFreshViewUrl(doc),
  });
});

exports.update = asyncHandler(async (req, res) => {
  const doc = await catalogService.update(req.params.id, req.body, req.file || null, req.user);
  res.json({
    success: true,
    message: 'Catalog document updated successfully',
    data: await withFreshViewUrl(doc),
  });
});

exports.remove = asyncHandler(async (req, res) => {
  const result = await catalogService.remove(req.params.id, req.user);
  res.json({
    success: true,
    ...result,
  });
});

exports.restore = asyncHandler(async (req, res) => {
  const result = await catalogService.restore(req.params.id, req.user);
  res.json({
    success: true,
    ...result,
  });
});

exports.trackDownload = asyncHandler(async (req, res) => {
  const result = await catalogService.trackDownload(req.params.id);
  res.json({
    success: true,
    data: result,
  });
});
