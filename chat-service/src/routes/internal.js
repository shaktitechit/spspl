const express = require('express');
const { requireInternalAuth } = require('../middleware/internalAuth');
const conversationService = require('../services/conversationService');
const messageService = require('../services/messageService');
const callService = require('../services/callService');

const router = express.Router();

router.use(requireInternalAuth);

router.get('/users/:userId/conversations', async (req, res, next) => {
  try {
    const conversationIds = await conversationService.getUserConversationIds(req.params.userId);
    res.json({ conversationIds });
  } catch (err) {
    next(err);
  }
});

router.post('/users/:userId/delivered', async (req, res, next) => {
  try {
    const result = await messageService.markUserMessagesDelivered(req.params.userId);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/conversations/:id/assert-member', async (req, res, next) => {
  try {
    const participant = await conversationService.assertParticipant(req.params.id, req.body.userId);
    res.json({ ok: true, role: participant.role });
  } catch (err) {
    next(err);
  }
});

router.post('/messages', async (req, res, next) => {
  try {
    const result = await messageService.sendMessage(req.body);
    res.status(result.deduplicated ? 200 : 201).json(result);
  } catch (err) {
    next(err);
  }
});

router.patch('/messages/:id', async (req, res, next) => {
  try {
    const { userId, body, deleted } = req.body;
    const result = deleted
      ? await messageService.deleteMessage(req.params.id, userId)
      : await messageService.editMessage(req.params.id, userId, body);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/messages/:id/react', async (req, res, next) => {
  try {
    const { userId, emoji } = req.body;
    const result = await messageService.toggleReaction(req.params.id, userId, emoji);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/calls/log', async (req, res, next) => {
  try {
    const result = await callService.logCallEvent(req.body);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.post('/conversations/:id/read', async (req, res, next) => {
  try {
    const { userId, lastReadMessageId } = req.body;
    const result = await messageService.markConversationRead(
      req.params.id,
      userId,
      lastReadMessageId
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
