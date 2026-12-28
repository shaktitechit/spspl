const multer = require('multer');
const { ApiError } = require('../utils/ApiError');

const ALLOWED_MIMES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'text/plain',
  'text/csv',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 15 * 1024 * 1024, // 15 MB
  },
  fileFilter: (_req, file, cb) => {
    if (!file?.mimetype || ALLOWED_MIMES.has(file.mimetype)) {
      return cb(null, true);
    }
    return cb(new ApiError(400, `Unsupported file type: ${file.mimetype}`));
  },
});

module.exports = { upload };
