const chatClient = require('../services/chatClient');
const { checkRateLimit } = require('../middleware/rateLimit');
const { logger } = require('../config/logger');

function registerMessageHandlers(io, socket) {
  const userId = socket.user._id;

  socket.on('message:send', async (payload = {}, ack) => {
    try {
      const allowed = await checkRateLimit(userId, 'msg', 20, 10);
      if (!allowed) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Rate limit exceeded' });
        return;
      }

      const { conversationId, clientMessageId, type, body, attachments, mentions, replyToMessageId } =
        payload;

      const result = await chatClient.persistMessage({
        conversationId,
        senderId: userId,
        clientMessageId,
        type,
        body,
        attachments,
        mentions,
        replyToMessageId,
      });

      if (!result.deduplicated) {
        io.to(`conv:${conversationId}`).emit('message:new', { message: result.message });
      }

      if (typeof ack === 'function') {
        ack({ ok: true, message: result.message, deduplicated: result.deduplicated });
      }
    } catch (err) {
      const message = err.response?.data?.error || err.message || 'Failed to send message';
      logger.warn(`message:send error for user ${userId}:`, message);
      if (typeof ack === 'function') ack({ ok: false, error: message });
    }
  });

  socket.on('message:edit', async (payload = {}, ack) => {
    try {
      const { conversationId, messageId, body } = payload;
      const result = await chatClient.updateMessage(messageId, { userId, body });

      io.to(`conv:${conversationId}`).emit('message:updated', {
        messageId,
        conversationId,
        body: result.message.body,
        editedAt: result.message.editedAt,
      });

      if (typeof ack === 'function') ack({ ok: true, message: result.message });
    } catch (err) {
      const message = err.response?.data?.error || err.message || 'Failed to edit message';
      if (typeof ack === 'function') ack({ ok: false, error: message });
    }
  });

  socket.on('message:delete', async (payload = {}, ack) => {
    try {
      const { conversationId, messageId } = payload;
      const result = await chatClient.updateMessage(messageId, { userId, deleted: true });

      io.to(`conv:${conversationId}`).emit('message:deleted', {
        messageId,
        conversationId,
        deletedAt: result.message.deletedAt,
      });

      if (typeof ack === 'function') ack({ ok: true });
    } catch (err) {
      const message = err.response?.data?.error || err.message || 'Failed to delete message';
      if (typeof ack === 'function') ack({ ok: false, error: message });
    }
  });

  socket.on('message:read', async (payload = {}, ack) => {
    try {
      const { conversationId, lastReadMessageId } = payload;
      const result = await chatClient.markRead(conversationId, userId, lastReadMessageId);

      io.to(`conv:${conversationId}`).emit('read:update', {
        conversationId,
        userId,
        lastReadMessageId: result.lastReadMessageId,
        lastReadAt: result.lastReadAt,
      });

      if (typeof ack === 'function') ack({ ok: true });
    } catch (err) {
      const message = err.response?.data?.error || err.message || 'Failed to mark read';
      if (typeof ack === 'function') ack({ ok: false, error: message });
    }
  });

  socket.on('message:react', async (payload = {}, ack) => {
    try {
      const { conversationId, messageId, emoji } = payload;
      const result = await chatClient.reactMessage(messageId, { userId, emoji });

      io.to(`conv:${conversationId}`).emit('message:reacted', {
        conversationId,
        messageId,
        reactions: result.message.reactions || [],
        reactorId: userId,
        emoji,
        added: result.added !== false,
        messageSenderId: result.message.senderId,
      });

      if (typeof ack === 'function') ack({ ok: true, reactions: result.message.reactions || [] });
    } catch (err) {
      const message = err.response?.data?.error || err.message || 'Failed to react';
      if (typeof ack === 'function') ack({ ok: false, error: message });
    }
  });

  socket.on('room:join', async (payload = {}, ack) => {
    try {
      const { conversationId } = payload;
      await chatClient.assertMembership(conversationId, userId);
      await socket.join(`conv:${conversationId}`);
      if (typeof ack === 'function') ack({ ok: true });
    } catch (err) {
      const message = err.response?.data?.error || err.message || 'Cannot join room';
      if (typeof ack === 'function') ack({ ok: false, error: message });
    }
  });
}

module.exports = { registerMessageHandlers };
