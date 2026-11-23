/**
 * @fileoverview Document Compression Service for Images & PDFs prior to object storage upload.
 * @module services/compression.service
 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { execFile } = require('child_process');
const util = require('util');
const sharp = require('sharp');
const { PDFDocument } = require('pdf-lib');

const execFileAsync = util.promisify(execFile);

// Check if ghostscript is installed
let _hasGhostscript = null;
async function checkGhostscript() {
  if (_hasGhostscript !== null) return _hasGhostscript;
  try {
    await execFileAsync('gs', ['--version']);
    _hasGhostscript = true;
  } catch {
    _hasGhostscript = false;
  }
  return _hasGhostscript;
}

/**
 * Compresses an image (JPEG, PNG, WebP) using Sharp.
 * Resizes images exceeding 2560px and compresses quality to 80%.
 */
async function compressImage(buffer, mimeType) {
  try {
    let pipeline = sharp(buffer, { failOnError: false }).rotate(); // auto-orient via EXIF

    const metadata = await pipeline.metadata();
    const maxWidth = 2560;
    const maxHeight = 2560;

    if ((metadata.width && metadata.width > maxWidth) || (metadata.height && metadata.height > maxHeight)) {
      pipeline = pipeline.resize({
        width: maxWidth,
        height: maxHeight,
        fit: 'inside',
        withoutEnlargement: true,
      });
    }

    const mime = (mimeType || '').toLowerCase();

    if (mime.includes('jpeg') || mime.includes('jpg')) {
      pipeline = pipeline.jpeg({
        quality: 80,
        mozjpeg: true,
        progressive: true,
      });
    } else if (mime.includes('png')) {
      pipeline = pipeline.png({
        quality: 80,
        compressionLevel: 9,
        palette: true,
      });
    } else if (mime.includes('webp')) {
      pipeline = pipeline.webp({
        quality: 80,
        effort: 4,
      });
    }

    const compressed = await pipeline.toBuffer();
    return compressed;
  } catch (err) {
    console.warn('[CompressionService] Image compression failed, keeping original:', err.message);
    return buffer;
  }
}

/**
 * Compresses a PDF using Ghostscript (150 DPI ebook preset, downsampling raster photos).
 */
async function compressPdfGhostscript(buffer) {
  const tmpId = crypto.randomBytes(8).toString('hex');
  const inputPath = path.join(os.tmpdir(), `in_${tmpId}.pdf`);
  const outputPath = path.join(os.tmpdir(), `out_${tmpId}.pdf`);

  try {
    await fs.promises.writeFile(inputPath, buffer);

    const args = [
      '-sDEVICE=pdfwrite',
      '-dCompatibilityLevel=1.4',
      '-dPDFSETTINGS=/ebook', // 150 dpi: optimal for retina screens & viewing
      '-dNOPAUSE',
      '-dQUIET',
      '-dBATCH',
      '-dColorImageResolution=150',
      '-dGrayImageResolution=150',
      '-dMonoImageResolution=300',
      `-sOutputFile=${outputPath}`,
      inputPath,
    ];

    await execFileAsync('gs', args, { timeout: 45000 });

    if (fs.existsSync(outputPath)) {
      const outBuffer = await fs.promises.readFile(outputPath);
      return outBuffer;
    }
    return buffer;
  } catch (err) {
    console.warn('[CompressionService] Ghostscript PDF compression failed:', err.message);
    return buffer;
  } finally {
    try {
      if (fs.existsSync(inputPath)) await fs.promises.unlink(inputPath);
      if (fs.existsSync(outputPath)) await fs.promises.unlink(outputPath);
    } catch {}
  }
}

/**
 * Compresses a PDF using pdf-lib (object streams optimization & stripping unused refs).
 */
async function compressPdfLib(buffer) {
  try {
    const pdfDoc = await PDFDocument.load(buffer, { ignoreEncryption: true });
    const compressedBytes = await pdfDoc.save({ useObjectStreams: true });
    return Buffer.from(compressedBytes);
  } catch (err) {
    console.warn('[CompressionService] pdf-lib compression failed:', err.message);
    return buffer;
  }
}

/**
 * Master PDF compression pipeline: tries Ghostscript first (higher ratio), falls back to pdf-lib.
 */
async function compressPdf(buffer) {
  const hasGs = await checkGhostscript();
  if (hasGs) {
    const gsBuffer = await compressPdfGhostscript(buffer);
    if (gsBuffer && gsBuffer.length < buffer.length) {
      return gsBuffer;
    }
  }

  // Fallback to pdf-lib
  const pdfLibBuffer = await compressPdfLib(buffer);
  if (pdfLibBuffer && pdfLibBuffer.length < buffer.length) {
    return pdfLibBuffer;
  }

  return buffer;
}

/**
 * Compresses an incoming document file before uploading to object storage.
 * @param {object} file - Multer file object with buffer, mimetype, originalname
 * @returns {Promise<{ buffer: Buffer, size: number, original_size: number, compression_ratio: number, compressed: boolean }>}
 */
async function compressDocument(file) {
  if (!file || !file.buffer || file.buffer.length < 1) {
    return {
      buffer: file?.buffer || Buffer.alloc(0),
      size: 0,
      original_size: 0,
      compression_ratio: 0,
      compressed: false,
    };
  }

  const originalSize = file.buffer.length;
  const mimeType = (file.mimetype || '').toLowerCase();
  let compressedBuffer = file.buffer;

  try {
    if (mimeType.startsWith('image/')) {
      compressedBuffer = await compressImage(file.buffer, mimeType);
    } else if (mimeType === 'application/pdf' || file.originalname?.toLowerCase().endsWith('.pdf')) {
      compressedBuffer = await compressPdf(file.buffer);
    }
  } catch (err) {
    console.warn('[CompressionService] Compression error, using original:', err.message);
    compressedBuffer = file.buffer;
  }

  // Safety check: Only keep compressed buffer if it is strictly smaller than original
  if (compressedBuffer && compressedBuffer.length < originalSize) {
    const savedBytes = originalSize - compressedBuffer.length;
    const compressionRatio = Math.round((savedBytes / originalSize) * 100);
    return {
      buffer: compressedBuffer,
      size: compressedBuffer.length,
      original_size: originalSize,
      compression_ratio: compressionRatio,
      ratio: compressionRatio,
      compressed: true,
    };
  }

  return {
    buffer: file.buffer,
    size: originalSize,
    original_size: originalSize,
    compression_ratio: 0,
    ratio: 0,
    compressed: false,
  };
}

module.exports = {
  compressDocument,
  compressImage,
  compressPdf,
};
