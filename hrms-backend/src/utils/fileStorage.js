const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || path.join(process.cwd(), 'uploads'));

function sanitizeSegment(seg, fallback = 'item') {
  const cleaned = String(seg || '')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/\.{2,}/g, '.');
  return cleaned || fallback;
}

function sanitizeFileName(name) {
  const base = path.basename(String(name || 'file'));
  return base.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120) || 'file';
}

async function saveBufferToDisk({
  workspaceId,
  employeeId,
  folder = 'documents',
  originalName = 'file',
  buffer,
  mimeType = 'application/octet-stream',
}) {
  if (!buffer || !Buffer.isBuffer(buffer)) {
    throw new Error('File buffer is required');
  }

  const safeWs = sanitizeSegment(workspaceId, 'workspace');
  const safeEmp = sanitizeSegment(employeeId, 'employee');
  const safeFolder = folder === 'assets' ? 'assets' : 'documents';
  const safeName = sanitizeFileName(originalName);
  const uniqueName = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}-${safeName}`;

  const relParts = ['hrms', 'workspaces', safeWs, 'employees', safeEmp, safeFolder];
  const targetDir = path.join(UPLOAD_DIR, ...relParts);
  await fs.promises.mkdir(targetDir, { recursive: true });

  const absPath = path.join(targetDir, uniqueName);
  await fs.promises.writeFile(absPath, buffer);

  const relPath = [...relParts, uniqueName].join('/');
  return {
    filePath: relPath,
    fileUrl: `/uploads/${relPath}`,
    fileName: originalName || safeName,
    fileSize: buffer.length,
    mimeType,
  };
}

async function deleteFileFromDisk(filePathOrUrl) {
  if (!filePathOrUrl) return;
  try {
    let rel = String(filePathOrUrl).trim();
    if (rel.startsWith('/api/hrms/uploads/')) {
      rel = rel.slice('/api/hrms/uploads/'.length);
    } else if (rel.startsWith('/uploads/')) {
      rel = rel.slice('/uploads/'.length);
    } else if (rel.startsWith('http://') || rel.startsWith('https://')) {
      return; // External URL, not local filesystem
    }
    const resolved = path.resolve(UPLOAD_DIR, rel);
    if (!resolved.startsWith(UPLOAD_DIR + path.sep)) {
      return; // Prevent path traversal
    }
    await fs.promises.unlink(resolved).catch((err) => {
      if (err.code !== 'ENOENT') throw err;
    });
  } catch {
    // Non-fatal cleanup
  }
}

module.exports = {
  UPLOAD_DIR,
  saveBufferToDisk,
  deleteFileFromDisk,
};
