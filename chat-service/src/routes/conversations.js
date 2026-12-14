const express = require('express');
const { requireAuth } = require('../middleware/auth');
const conversationController = require('../controllers/conversationController');
const messageController = require('../controllers/messageController');

const router = express.Router();

router.use(requireAuth);

router.get('/', conversationController.listConversations);
router.post('/direct', conversationController.createDirectConversation);
router.post('/group', conversationController.createGroupConversation);
router.post('/context', conversationController.createContextConversation);
router.get('/:id/participants', conversationController.getParticipants);
router.patch('/:id/participants', conversationController.updateParticipants);

router.get('/:id/messages', messageController.listMessages);
router.post('/:id/read', messageController.markRead);

module.exports = router;
