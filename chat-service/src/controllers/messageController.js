const messageService = require('../services/messageService');

async function listMessages(req, res, next) {
  try {
    const { before, after, limit } = req.query;
    const result = await messageService.listMessages(req.params.id, req.user._id, {
      before,
      after,
      limit,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
}

async function sendMessage(req, res, next) {
  try {
    const { conversationId, clientMessageId, type, body, attachments, mentions, replyToMessageId } =
      req.body;
    const result = await messageService.sendMessage({
      conversationId,
      senderId: req.user._id,
      clientMessageId,
      type,
      body,
      attachments,
      mentions,
      replyToMessageId,
    });
    res.status(result.deduplicated ? 200 : 201).json(result);
  } catch (err) {
    next(err);
  }
}

async function editMessage(req, res, next) {
  try {
    const result = await messageService.editMessage(req.params.id, req.user._id, req.body.body);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

async function deleteMessage(req, res, next) {
  try {
    const result = await messageService.deleteMessage(req.params.id, req.user._id);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

async function markRead(req, res, next) {
  try {
    const result = await messageService.markConversationRead(
      req.params.id,
      req.user._id,
      req.body.lastReadMessageId
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listMessages,
  sendMessage,
  editMessage,
  deleteMessage,
  markRead,
};
