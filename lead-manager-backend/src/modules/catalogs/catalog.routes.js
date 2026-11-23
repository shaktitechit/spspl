/**
 * @fileoverview Express routes for Catalog Documents (PDFs, Images, Brochures).
 * @module modules/catalogs/catalog.routes
 */
const express = require('express');
const multer = require('multer');
const { requireAuth } = require('../../middlewares/auth.middleware');
const {
  requireLeadManagerAccess,
  requireLeadManagerElevatedRole,
} = require('../../middlewares/leadManagerAuth.middleware');
const controller = require('./catalog.controller');

const allowedMimes = new Set([
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/svg+xml',
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB
  fileFilter: (req, file, cb) => {
    if (allowedMimes.has(file.mimetype.toLowerCase())) {
      cb(null, true);
    } else {
      cb(new Error('Only PDF documents and image files (JPG, PNG, WebP) are allowed in the catalog.'));
    }
  },
});

const router = express.Router();

// Allow streaming of catalog files (brochures, datasheets, PDFs) for iframes, PDF merging, and downloads
router.get('/:id/file', controller.getFile);

router.use(requireAuth);
router.use(requireLeadManagerAccess);

router.get('/', controller.list);
router.get('/:id', controller.getById);
router.post('/:id/track-download', controller.trackDownload);

router.post('/', requireLeadManagerElevatedRole, upload.single('file'), controller.create);
router.put('/:id', requireLeadManagerElevatedRole, upload.single('file'), controller.update);
router.delete('/:id', requireLeadManagerElevatedRole, controller.remove);
router.post('/:id/restore', requireLeadManagerElevatedRole, controller.restore);

module.exports = router;
