const express = require('express');
const { requireAuth } = require('../../middlewares/auth.middleware');
const {
  requireLeadManagerAccess,
  requireLeadManagerRole,
} = require('../../middlewares/leadManagerAuth.middleware');
const controller = require('./leadMaster.controller');

const router = express.Router();

router.use(requireAuth);
router.use(requireLeadManagerAccess);

/* --- Lead Sources --- */
router.get('/sources', controller.listSources);
router.post('/sources', requireLeadManagerRole('admin'), controller.createSource);
router.put('/sources/:id', requireLeadManagerRole('admin'), controller.updateSource);
router.delete('/sources/:id', requireLeadManagerRole('admin'), controller.deleteSource);

/* --- Lead Lost Reasons --- */
router.get('/lost-reasons', controller.listLostReasons);
router.post('/lost-reasons', requireLeadManagerRole('admin'), controller.createLostReason);
router.put('/lost-reasons/:id', requireLeadManagerRole('admin'), controller.updateLostReason);
router.delete('/lost-reasons/:id', requireLeadManagerRole('admin'), controller.deleteLostReason);

/* --- Lead Departments --- */
router.get('/departments', controller.listDepartments);
router.post('/departments', controller.createDepartment);
router.put('/departments/:id', requireLeadManagerRole('admin'), controller.updateDepartment);
router.delete('/departments/:id', requireLeadManagerRole('admin'), controller.deleteDepartment);

/* --- GST Rates --- */
router.get('/gst-rates', controller.listGstRates);
router.post('/gst-rates', controller.createGstRate);
router.put('/gst-rates/:id', requireLeadManagerRole('admin'), controller.updateGstRate);
router.delete('/gst-rates/:id', requireLeadManagerRole('admin'), controller.deleteGstRate);

module.exports = router;
