const sharp = require('sharp');
const { logger } = require('../config/logger');

const COMPRESSIBLE_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

const MAX_DIMENSION = 2048;
const QUALITY = 82;

/**
 * Server-side compressor layer for chat media uploads.
 * Optimizes JPEG/PNG/WebP images via sharp while preserving GIFs, videos, audio, and docs.
 */
async function compressMediaBuffer(buffer, mimeType, originalName) {
  const normalizedMime = String(mimeType || '').toLowerCase();
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    return { buffer, mimeType, originalName, compressed: false };
  }

  if (!COMPRESSIBLE_IMAGE_TYPES.has(normalizedMime)) {
    return { buffer, mimeType, originalName, compressed: false };
  }

  try {
    let pipeline = sharp(buffer, { failOn: 'none' }).rotate().resize({
      width: MAX_DIMENSION,
      height: MAX_DIMENSION,
      fit: 'inside',
      withoutEnlargement: true,
    });

    let outMime = normalizedMime;
    let outName = originalName;

    if (normalizedMime === 'image/png') {
      pipeline = pipeline.png({ compressionLevel: 9, palette: true, quality: QUALITY });
    } else if (normalizedMime === 'image/webp') {
      pipeline = pipeline.webp({ quality: QUALITY });
    } else {
      pipeline = pipeline.jpeg({ quality: QUALITY, mozjpeg: true });
      outMime = 'image/jpeg';
    }

    const compressedBuffer = await pipeline.toBuffer();
    if (compressedBuffer.length < buffer.length) {
      return {
        buffer: compressedBuffer,
        mimeType: outMime,
        originalName: outName,
        compressed: true,
      };
    }
  } catch (err) {
    logger.warn(`Compressor skipped for ${originalName}: ${err.message}`);
  }

  return { buffer, mimeType, originalName, compressed: false };
}

module.exports = { compressMediaBuffer };
