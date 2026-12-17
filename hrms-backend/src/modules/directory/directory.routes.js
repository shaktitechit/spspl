const express = require('express');
const controller = require('./directory.controller');

const router = express.Router();

router.get('/users', controller.listAuthUsers);
router.get('/departments', controller.listAuthDepartments);

module.exports = router;
