const axios = require('axios');
const mongoose = require('mongoose');
const { FILE_MANAGEMENT_API_URL, FILE_MANAGEMENT_API_KEY } = require('../config/env');
const { compressMediaBuffer } = require('./compressor');
const { ApiError } = require('../utils/ApiError');

function fmHeaders(extra = {}) {
  return {
    'X-Api-Key': FILE_MANAGEMENT_API_KEY,
    ...extra,
  };
}

function assertFileServiceConfigured() {
  if (!FILE_MANAGEMENT_API_URL || !FILE_MANAGEMENT_API_KEY) {
    throw new ApiError(500, 'FILE_MANAGEMENT_API_URL or FILE_MANAGEMENT_API_KEY is not configured');
  }
}

function rewriteInternalHost(url) {
  if (!url) return url;
  if (url.includes('localhost') || url.includes('127.0.0.1')) {
    return url.replace(/localhost|127\.0\.0\.1/, 'host.docker.internal');
  }
  return url;
}

async function uploadBuffer(file, conversationId) {
  assertFileServiceConfigured();
  if (!file || !file.buffer || file.buffer.length === 0) {
    throw new ApiError(400, 'Empty or invalid file');
  }

  const rawName = file.originalname ? file.originalname.trim() : 'attachment';
  const rawMime = file.mimetype || 'application/octet-stream';

  const {
    buffer: finalBuffer,
    mimeType: finalMime,
    originalName: finalName,
  } = await compressMediaBuffer(file.buffer, rawMime, rawName);

  const resourceId = mongoose.Types.ObjectId.isValid(conversationId)
    ? String(conversationId)
    : new mongoose.Types.ObjectId().toHexString();

  const { data: initiate } = await axios.post(
    `${FILE_MANAGEMENT_API_URL}/files/upload/initiate`,
    {
      originalName: finalName,
      sizeBytes: finalBuffer.length,
      mimeType: finalMime,
      resourceType: 'chat_attachment',
      resourceId,
    },
    { headers: fmHeaders({ 'Content-Type': 'application/json' }), timeout: 15000 }
  );

  const { fileId, presignedUrl, headers = {} } = initiate;
  if (!fileId || !presignedUrl) {
    throw new ApiError(502, 'File management service did not return upload URL');
  }

  const putHeaders = { ...headers };
  if (!putHeaders['Content-Type'] && !putHeaders['content-type']) {
    putHeaders['Content-Type'] = finalMime;
  }

  await axios.put(presignedUrl, finalBuffer, {
    headers: putHeaders,
    maxBodyLength: Infinity,
    maxContentLength: Infinity,
    timeout: 120000,
  });

  await axios.post(
    `${FILE_MANAGEMENT_API_URL}/files/upload/complete`,
    { fileId },
    { headers: fmHeaders({ 'Content-Type': 'application/json' }), timeout: 15000 }
  );

  return {
    fileId: String(fileId),
    name: finalName,
    mimeType: finalMime,
    size: finalBuffer.length,
  };
}

async function getPresignedUrl(fileId, download = false) {
  assertFileServiceConfigured();
  const endpoint = download ? 'download-url' : 'view-url';
  try {
    const { data } = await axios.get(`${FILE_MANAGEMENT_API_URL}/files/${fileId}/${endpoint}`, {
      headers: fmHeaders(),
      timeout: 8000,
    });
    return data?.url || data?.viewUrl || data?.downloadUrl || null;
  } catch (err) {
    if (download) {
      const { data } = await axios.get(`${FILE_MANAGEMENT_API_URL}/files/${fileId}/view-url`, {
        headers: fmHeaders(),
        timeout: 8000,
      });
      return data?.url || data?.viewUrl || null;
    }
    throw err;
  }
}

async function streamFile(fileId, req, res, { download = false } = {}) {
  const presignedUrl = await getPresignedUrl(fileId, download);
  if (!presignedUrl) {
    throw new ApiError(404, 'File not found');
  }

  const forwardHeaders = {};
  if (req.headers.range) {
    forwardHeaders.Range = req.headers.range;
  }

  let upstream;
  try {
    upstream = await axios.get(presignedUrl, {
      headers: forwardHeaders,
      responseType: 'stream',
      validateStatus: (s) => s >= 200 && s < 400,
      timeout: 30000,
    });
  } catch (err) {
    const altUrl = rewriteInternalHost(presignedUrl);
    if (altUrl !== presignedUrl) {
      upstream = await axios.get(altUrl, {
        headers: forwardHeaders,
        responseType: 'stream',
        validateStatus: (s) => s >= 200 && s < 400,
        timeout: 30000,
      });
    } else {
      throw err;
    }
  }

  res.status(upstream.status);
  const copyHeaders = [
    'content-type',
    'content-length',
    'content-range',
    'accept-ranges',
    'etag',
    'cache-control',
  ];
  for (const h of copyHeaders) {
    if (upstream.headers[h]) {
      res.setHeader(h, upstream.headers[h]);
    }
  }
  if (!upstream.headers['accept-ranges']) {
    res.setHeader('Accept-Ranges', 'bytes');
  }
  if (download) {
    const disp = upstream.headers['content-disposition'];
    res.setHeader(
      'Content-Disposition',
      disp && disp.includes('attachment') ? disp : `attachment; filename="${fileId}"`
    );
  } else {
    res.setHeader('Content-Disposition', 'inline');
  }

  upstream.data.pipe(res);
}

module.exports = {
  uploadBuffer,
  streamFile,
};
