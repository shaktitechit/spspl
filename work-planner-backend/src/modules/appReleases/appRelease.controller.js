/**
 * @fileoverview Express controller for Mobile App Releases endpoints.
 * @module modules/appReleases/appRelease.controller
 */

const asyncHandler = require('../../utils/asyncHandler');
const appReleaseService = require('./appRelease.service');
const { streamFileToResponse } = require('../../services/fileManagement');
const { ApiError } = require('../../utils/ApiError');

const listReleases = asyncHandler(async (req, res) => {
  const result = await appReleaseService.listReleases(req.user, req.query);
  res.json({
    success: true,
    ...result,
  });
});

const getLatestRelease = asyncHandler(async (req, res) => {
  const result = await appReleaseService.getLatestRelease(req.query);
  res.json({
    success: true,
    data: result,
  });
});

const getReleaseById = asyncHandler(async (req, res) => {
  const release = await appReleaseService.getReleaseById(req.user, req.params.id);
  res.json({
    success: true,
    data: release,
  });
});

const createRelease = asyncHandler(async (req, res) => {
  const release = await appReleaseService.createRelease(req.user, req.body, req.file);
  res.status(201).json({
    success: true,
    message: 'Mobile app release published successfully',
    data: release,
  });
});

const updateRelease = asyncHandler(async (req, res) => {
  const release = await appReleaseService.updateRelease(req.user, req.params.id, req.body, req.file);
  res.json({
    success: true,
    message: 'Mobile app release updated successfully',
    data: release,
  });
});

const deleteRelease = asyncHandler(async (req, res) => {
  const result = await appReleaseService.deleteRelease(req.user, req.params.id);
  res.json({
    success: true,
    message: 'Mobile app release deleted successfully',
    data: result,
  });
});

const downloadRelease = asyncHandler(async (req, res) => {
  const release = await appReleaseService.getReleaseById(req.user, req.params.id);

  if (release.release_type === 'file' && release.file_attachment) {
    const fileId = appReleaseService.getReleaseFileId(release);
    if (!fileId) {
      throw new ApiError(404, 'Release build file not found');
    }
    return streamFileToResponse(fileId, res, { disposition: 'attachment' });
  }

  if (release.download_url) {
    return res.redirect(release.download_url);
  }

  throw new ApiError(404, 'No download artifact or URL configured for this release');
});

const listPublicReleases = asyncHandler(async (req, res) => {
  const result = await appReleaseService.listPublicReleases(req.query);
  res.json({
    success: true,
    ...result,
  });
});

const getPublicReleaseById = asyncHandler(async (req, res) => {
  const release = await appReleaseService.getPublicReleaseById(req.params.id);
  res.json({
    success: true,
    data: appReleaseService.sanitizePublicRelease(release),
  });
});

const downloadPublicRelease = asyncHandler(async (req, res) => {
  const release = await appReleaseService.getPublicReleaseById(req.params.id);

  if (release.release_type === 'file' && release.file_attachment) {
    const fileId = appReleaseService.getReleaseFileId(release);
    if (!fileId) {
      throw new ApiError(404, 'Release build file not found');
    }
    return streamFileToResponse(fileId, res, { disposition: 'attachment' });
  }

  if (release.download_url) {
    return res.redirect(release.download_url);
  }

  throw new ApiError(404, 'No download artifact or URL configured for this release');
});

module.exports = {
  listReleases,
  listPublicReleases,
  getLatestRelease,
  getReleaseById,
  getPublicReleaseById,
  createRelease,
  updateRelease,
  deleteRelease,
  downloadRelease,
  downloadPublicRelease,
};
