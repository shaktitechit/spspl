const express = require('express');
const multer = require('multer');
const { requireAuth } = require('../middleware/auth');
const { assertParticipant } = require('../services/conversationService');
const { uploadBuffer, streamFile } = require('../services/fileManagement');
const { ApiError } = require('../utils/ApiError');

const router = express.Router();

const MAX_UPLOAD_BYTES = 100 * 1024 * 1024; // 100 MB

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES },
});

function resolveMessageType(mimeType = '') {
  const m = String(mimeType).toLowerCase();
  if (m.startsWith('image/')) return 'image';
  if (m.startsWith('video/')) return 'video';
  if (m.startsWith('audio/')) return 'audio';
  return 'file';
}

router.use(requireAuth);

router.post('/upload', upload.single('file'), async (req, res, next) => {
  try {
    const { conversationId } = req.body;
    if (!conversationId) {
      throw new ApiError(400, 'conversationId is required');
    }
    if (!req.file) {
      throw new ApiError(400, 'No file uploaded');
    }

    await assertParticipant(conversationId, req.user._id);
    const attachment = await uploadBuffer(req.file, conversationId);
    const messageType = resolveMessageType(attachment.mimeType);

    res.status(201).json({ attachment, messageType });
  } catch (err) {
    next(err);
  }
});

router.get('/:fileId/view', async (req, res, next) => {
  try {
    await streamFile(req.params.fileId, req, res, { download: false });
  } catch (err) {
    next(err);
  }
});

router.get('/:fileId/download', async (req, res, next) => {
  try {
    await streamFile(req.params.fileId, req, res, { download: true });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
