const express = require('express');
const controller = require('./leave.controller');

const router = express.Router({ mergeParams: true });

router.get('/types', controller.listLeaveTypes);
router.post('/types', controller.createLeaveType);
router.patch('/types/:leaveTypeId', controller.updateLeaveType);
router.delete('/types/:leaveTypeId', controller.deleteLeaveType);

router.get('/requests', controller.listLeaveRequests);
router.post('/requests', controller.createLeaveRequest);
router.patch('/requests/:requestId/status', controller.updateLeaveStatus);

module.exports = router;
