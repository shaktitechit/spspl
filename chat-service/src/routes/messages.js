const express = require('express');
const { requireAuth } = require('../middleware/auth');
const messageController = require('../controllers/messageController');

const router = express.Router();

router.use(requireAuth);

router.post('/', messageController.sendMessage);
router.patch('/:id', messageController.editMessage);
router.delete('/:id', messageController.deleteMessage);

module.exports = router;
