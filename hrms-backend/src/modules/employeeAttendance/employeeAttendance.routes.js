const express = require('express');
const { requireAuth } = require('../../middlewares/auth.middleware');
const controller = require('./employeeAttendance.controller');

const router = express.Router();

router.use(requireAuth);

router.get('/eligibility', controller.getEligibility);
router.get('/today', controller.getTodayStatus);
router.get('/roster', controller.getMyRoster);
router.post('/punch-in', controller.punchIn);
router.post('/punch-out', controller.punchOut);
router.post('/break-start', controller.startBreak);
router.post('/break-end', controller.endBreak);
router.post('/live-location', controller.recordLiveLocationPing);
router.get('/history', controller.getHistory);
router.get('/leaves', controller.getLeaves);
router.post('/leaves', controller.applyLeave);
router.post('/leaves/:requestId/cancel', controller.cancelLeave);
router.get('/regularisations', controller.listRegularisations);
router.post('/regularisations', controller.createRegularisation);

module.exports = router;
