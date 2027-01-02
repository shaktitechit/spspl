/**
 * @fileoverview Service layer for Mobile App Releases module.
 * @module modules/appReleases/appRelease.service
 */

const mongoose = require('mongoose');
const MobileAppRelease = require('../../models/MobileAppRelease');
const { isWpAdmin } = require('../workPlanner/workPlanner.constants');
const { uploadMulterFile, resolveFileId } = require('../../services/fileManagement');
const { ApiError } = require('../../utils/ApiError');

/**
 * Compare two semver-like strings (e.g. "3.0.1" vs "3.0.0").
 * Returns >0 if a > b, <0 if a < b, 0 if equal.
 */
function compareVersions(a = '0.0.0', b = '0.0.0') {
  const pa = String(a).replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b).replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const na = pa[i] || 0;
    const nb = pb[i] || 0;
    if (na !== nb) return na - nb;
  }
  return 0;
}

function parseBool(val, fallback = false) {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'string') {
    const lower = val.trim().toLowerCase();
    if (lower === 'true' || lower === '1' || lower === 'yes') return true;
    if (lower === 'false' || lower === '0' || lower === 'no') return false;
  }
  return fallback;
}

function slugify(input) {
  return String(input || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

async function generateUniqueSlug(baseInput, excludeId = null) {
  const base = slugify(baseInput) || `release-${Date.now()}`;
  let candidate = base;
  let counter = 1;
  while (true) {
    const query = { slug: candidate };
    if (excludeId && mongoose.Types.ObjectId.isValid(excludeId)) {
      query._id = { $ne: excludeId };
    }
    const existing = await MobileAppRelease.findOne(query).select('_id').lean();
    if (!existing) return candidate;
    counter += 1;
    candidate = `${base}-${counter}`;
  }
}

function buildAttachmentPayload(attachmentDoc) {
  if (!attachmentDoc) return null;
  const obj = attachmentDoc.toObject ? attachmentDoc.toObject() : attachmentDoc;
  return {
    attachment_id: obj._id || obj.attachment_id || null,
    filename: obj.filename || '',
    original_name: obj.original_name || '',
    mime_type: obj.mime_type || '',
    size: obj.size || 0,
    storage_path: obj.storage_path || '',
    url: obj.url || '',
  };
}

async function listReleases(user, query = {}) {
  const admin = isWpAdmin(user);
  const {
    platform,
    channel,
    package_name,
    search,
    is_active,
    page = 1,
    limit = 20,
  } = query;

  const filter = {};
  if (platform && ['android', 'ios'].includes(String(platform).toLowerCase())) {
    filter.platform = String(platform).toLowerCase();
  }
  if (channel && ['production', 'beta', 'internal'].includes(String(channel).toLowerCase())) {
    filter.channel = String(channel).toLowerCase();
  }
  if (package_name && String(package_name).trim()) {
    filter.package_name = String(package_name).trim();
  }

  if (!admin) {
    filter.is_active = true;
  } else if (is_active !== undefined && is_active !== '' && is_active !== 'all') {
    filter.is_active = parseBool(is_active, true);
  }

  if (search && String(search).trim()) {
    const rx = new RegExp(String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [
      { title: rx },
      { app_name: rx },
      { version_name: rx },
      { release_notes: rx },
      { package_name: rx },
    ];
  }

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
  const skip = (pageNum - 1) * limitNum;

  const [items, total] = await Promise.all([
    MobileAppRelease.find(filter)
      .sort({ published_at: -1, build_number: -1, createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean(),
    MobileAppRelease.countDocuments(filter),
  ]);

  return {
    data: items,
    total,
    page: pageNum,
    limit: limitNum,
    pages: Math.ceil(total / limitNum) || 1,
  };
}

async function getLatestRelease(query = {}) {
  const platform = String(query.platform || 'android').toLowerCase();
  const channel = String(query.channel || 'production').toLowerCase();

  if (!['android', 'ios'].includes(platform)) {
    throw new ApiError(400, 'Invalid platform. Must be android or ios.');
  }
  if (!['production', 'beta', 'internal'].includes(channel)) {
    throw new ApiError(400, 'Invalid channel. Must be production, beta, or internal.');
  }

  const latestFilter = {
    platform,
    channel,
    is_active: true,
  };
  if (query.package_name && String(query.package_name).trim()) {
    latestFilter.package_name = String(query.package_name).trim();
  }

  const latest = await MobileAppRelease.findOne(latestFilter)
    .sort({ published_at: -1, build_number: -1, createdAt: -1 })
    .lean();

  if (!latest) {
    return {
      release: null,
      update_available: false,
      force_update: false,
    };
  }

  const currentVersion = query.current_version ? String(query.current_version).trim() : null;
  const currentBuild = query.current_build ? parseInt(query.current_build, 10) : null;

  let updateAvailable = false;
  if (currentVersion) {
    const cmp = compareVersions(latest.version_name, currentVersion);
    if (cmp > 0) {
      updateAvailable = true;
    } else if (cmp === 0 && currentBuild && latest.build_number > currentBuild) {
      updateAvailable = true;
    }
  } else if (currentBuild && latest.build_number > currentBuild) {
    updateAvailable = true;
  }

  let forceUpdate = false;
  if (updateAvailable && latest.is_mandatory) {
    forceUpdate = true;
  }
  if (currentVersion && latest.min_supported_version) {
    if (compareVersions(currentVersion, latest.min_supported_version) < 0) {
      forceUpdate = true;
      updateAvailable = true;
    }
  }

  return {
    release: latest,
    update_available: updateAvailable,
    force_update: forceUpdate,
  };
}

async function getReleaseById(user, id) {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, 'Invalid release ID');
  }
  const release = await MobileAppRelease.findById(id).lean();
  if (!release) {
    throw new ApiError(404, 'Mobile app release not found');
  }
  if (!isWpAdmin(user) && !release.is_active) {
    throw new ApiError(403, 'This release is not currently active');
  }
  return release;
}

async function createRelease(user, body, file) {
  const title = String(body.title || '').trim();
  const platform = String(body.platform || '').trim().toLowerCase();
  const version_name = String(body.version_name || '').trim();
  const build_number = Number(body.build_number);

  if (!title) throw new ApiError(400, 'Release title is required');
  if (!['android', 'ios'].includes(platform)) {
    throw new ApiError(400, 'Platform must be android or ios');
  }
  if (!version_name) throw new ApiError(400, 'Version name is required (e.g. 3.0.1)');
  if (!Number.isFinite(build_number) || build_number < 1) {
    throw new ApiError(400, 'Build number must be a positive integer');
  }

  const channel = ['production', 'beta', 'internal'].includes(String(body.channel || '').toLowerCase())
    ? String(body.channel).toLowerCase()
    : 'production';

  let release_type = ['file', 'store_url', 'direct_url'].includes(body.release_type)
    ? body.release_type
    : file
    ? 'file'
    : 'direct_url';

  let file_attachment = null;
  if (file) {
    const uploaded = await uploadMulterFile(file, 'mobile_app_release', null);
    file_attachment = buildAttachmentPayload(uploaded);
    release_type = 'file';
  }

  const download_url = String(body.download_url || '').trim();
  if (release_type !== 'file' && !download_url) {
    throw new ApiError(400, 'Download URL is required when not uploading a build file');
  }
  if (release_type === 'file' && !file_attachment && !download_url) {
    throw new ApiError(400, 'Please upload a build file (APK/IPA) or provide a download URL');
  }

  const app_name = String(body.app_name || 'Medica Employees').trim();
  const package_name = String(body.package_name || 'in.medicaent.workplannerapp').trim();
  const rawSlug = body.slug
    ? String(body.slug).trim()
    : `${app_name}-${platform}-v${version_name}-b${Math.floor(build_number)}`;
  const slug = await generateUniqueSlug(rawSlug);

  const doc = await MobileAppRelease.create({
    app_name,
    package_name,
    slug,
    platform,
    channel,
    version_name,
    build_number: Math.floor(build_number),
    min_supported_version: String(body.min_supported_version || '').trim(),
    is_mandatory: parseBool(body.is_mandatory, false),
    release_type,
    download_url,
    file_attachment,
    title,
    release_notes: String(body.release_notes || ''),
    is_active: parseBool(body.is_active, true),
    published_at: body.published_at ? new Date(body.published_at) : new Date(),
    company_id: user?.company_id || null,
    created_by: user._id,
    creator_snapshot: {
      name: user.name || '',
      email: user.email || '',
    },
  });

  return doc.toObject();
}

async function updateRelease(user, id, body, file) {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, 'Invalid release ID');
  }
  const release = await MobileAppRelease.findById(id);
  if (!release) {
    throw new ApiError(404, 'Mobile app release not found');
  }

  if (body.app_name !== undefined) release.app_name = String(body.app_name).trim() || release.app_name;
  if (body.package_name !== undefined) release.package_name = String(body.package_name).trim();
  if (body.platform !== undefined) {
    const p = String(body.platform).trim().toLowerCase();
    if (!['android', 'ios'].includes(p)) throw new ApiError(400, 'Platform must be android or ios');
    release.platform = p;
  }
  if (body.channel !== undefined) {
    const c = String(body.channel).trim().toLowerCase();
    if (!['production', 'beta', 'internal'].includes(c)) {
      throw new ApiError(400, 'Channel must be production, beta, or internal');
    }
    release.channel = c;
  }
  if (body.version_name !== undefined) {
    const v = String(body.version_name).trim();
    if (!v) throw new ApiError(400, 'Version name cannot be empty');
    release.version_name = v;
  }
  if (body.build_number !== undefined) {
    const bn = Number(body.build_number);
    if (!Number.isFinite(bn) || bn < 1) throw new ApiError(400, 'Build number must be a positive integer');
    release.build_number = Math.floor(bn);
  }
  if (body.min_supported_version !== undefined) {
    release.min_supported_version = String(body.min_supported_version).trim();
  }
  if (body.is_mandatory !== undefined) {
    release.is_mandatory = parseBool(body.is_mandatory, release.is_mandatory);
  }
  if (body.title !== undefined) {
    const t = String(body.title).trim();
    if (!t) throw new ApiError(400, 'Release title cannot be empty');
    release.title = t;
  }
  if (body.release_notes !== undefined) {
    release.release_notes = String(body.release_notes);
  }
  if (body.is_active !== undefined) {
    release.is_active = parseBool(body.is_active, release.is_active);
  }
  if (body.published_at !== undefined && body.published_at) {
    release.published_at = new Date(body.published_at);
  }
  if (body.download_url !== undefined) {
    release.download_url = String(body.download_url).trim();
  }
  if (body.release_type !== undefined && ['file', 'store_url', 'direct_url'].includes(body.release_type)) {
    release.release_type = body.release_type;
  }
  if (body.slug !== undefined && String(body.slug).trim()) {
    release.slug = await generateUniqueSlug(String(body.slug).trim(), release._id);
  } else if (!release.slug) {
    release.slug = await generateUniqueSlug(
      `${release.app_name}-${release.platform}-v${release.version_name}-b${release.build_number}`,
      release._id
    );
  }

  if (file) {
    const uploaded = await uploadMulterFile(file, 'mobile_app_release', release._id.toString());
    release.file_attachment = buildAttachmentPayload(uploaded);
    release.release_type = 'file';
  }

  release.updated_by = user._id;
  release.updater_snapshot = {
    name: user.name || '',
    email: user.email || '',
  };

  await release.save();
  return release.toObject();
}

async function deleteRelease(user, id) {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, 'Invalid release ID');
  }
  const release = await MobileAppRelease.findById(id);
  if (!release) {
    throw new ApiError(404, 'Mobile app release not found');
  }
  await release.softDelete(user._id);
  return { _id: id, deleted: true };
}

function sanitizePublicRelease(doc) {
  if (!doc) return null;
  return {
    _id: doc._id,
    app_name: doc.app_name,
    package_name: doc.package_name,
    platform: doc.platform,
    channel: doc.channel,
    version_name: doc.version_name,
    build_number: doc.build_number,
    min_supported_version: doc.min_supported_version,
    is_mandatory: doc.is_mandatory,
    release_type: doc.release_type,
    download_url: doc.download_url,
    file_attachment: doc.file_attachment
      ? {
          original_name: doc.file_attachment.original_name,
          mime_type: doc.file_attachment.mime_type,
          size: doc.file_attachment.size,
        }
      : null,
    title: doc.title,
    slug: doc.slug || '',
    release_notes: doc.release_notes,
    is_active: doc.is_active,
    published_at: doc.published_at,
    createdAt: doc.createdAt,
  };
}

async function listPublicReleases(query = {}) {
  const { platform, channel, package_name, search, page = 1, limit = 20 } = query;
  const filter = { is_active: true };
  if (platform && ['android', 'ios'].includes(String(platform).toLowerCase())) {
    filter.platform = String(platform).toLowerCase();
  }
  if (channel && ['production', 'beta', 'internal'].includes(String(channel).toLowerCase())) {
    filter.channel = String(channel).toLowerCase();
  }
  if (package_name && String(package_name).trim()) {
    filter.package_name = String(package_name).trim();
  }
  if (search && String(search).trim()) {
    const rx = new RegExp(String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [
      { title: rx },
      { app_name: rx },
      { version_name: rx },
      { release_notes: rx },
    ];
  }

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
  const skip = (pageNum - 1) * limitNum;

  const [items, total] = await Promise.all([
    MobileAppRelease.find(filter)
      .sort({ published_at: -1, build_number: -1, createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean(),
    MobileAppRelease.countDocuments(filter),
  ]);

  return {
    data: items.map(sanitizePublicRelease),
    total,
    page: pageNum,
    limit: limitNum,
    pages: Math.ceil(total / limitNum) || 1,
  };
}

async function getPublicReleaseById(slugOrId) {
  const key = String(slugOrId || '').trim();
  if (!key) {
    throw new ApiError(400, 'Invalid release identifier');
  }

  const orConditions = [{ slug: key.toLowerCase() }];
  if (mongoose.Types.ObjectId.isValid(key)) {
    orConditions.push({ _id: key });
  }

  const release = await MobileAppRelease.findOne({
    is_active: true,
    $or: orConditions,
  }).lean();

  if (!release) {
    throw new ApiError(404, 'Mobile app release not found');
  }
  return release;
}

function getReleaseFileId(release) {
  if (!release?.file_attachment) return null;
  return (
    resolveFileId(release.file_attachment) ||
    (release.file_attachment.attachment_id ? String(release.file_attachment.attachment_id) : null)
  );
}

const { getWpCache, withInvalidation } = require('../../utils/wpCache');

const invRel = (fn) => withInvalidation(fn, { prefixes: ['release:'] });

module.exports = {
  listReleases,
  listPublicReleases: (...args) => {
    const cache = getWpCache();
    return cache.getOrSet(
      `release:public:${cache.hashQuery(args[0])}`,
      () => listPublicReleases(...args),
      300
    );
  },
  getLatestRelease: (...args) => {
    const cache = getWpCache();
    return cache.getOrSet(
      `release:latest:${cache.hashQuery(args[0])}`,
      () => getLatestRelease(...args),
      600
    );
  },
  getReleaseById,
  getPublicReleaseById,
  sanitizePublicRelease,
  createRelease: invRel(createRelease),
  updateRelease: invRel(updateRelease),
  deleteRelease: invRel(deleteRelease),
  getReleaseFileId,
};
