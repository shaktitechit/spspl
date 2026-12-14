const chatClient = require('../services/chatClient');
const presenceService = require('../services/presenceService');
const { registerMessageHandlers } = require('./messageHandler');
const { registerPresenceHandlers } = require('./presenceHandler');
const { registerCallHandlers } = require('./callHandler');
const { logger } = require('../config/logger');

async function handleConnection(io, socket) {
  const userId = socket.user._id;

  try {
    await socket.join(`user:${userId}`);

    const { becameOnline, lastSeenAt } = await presenceService.markSocketConnected(userId, socket.id);
    if (becameOnline) {
      io.emit('presence:update', { userId, status: 'online', lastSeenAt });
    }

    const conversationIds = await chatClient.getUserConversations(userId).catch((err) => {
      logger.warn(`Could not fetch conversations for user ${userId}:`, err.message);
      return [];
    });

    for (const convId of conversationIds) {
      await socket.join(`conv:${convId}`);
    }

    // Mark any pending undelivered messages for this user as delivered
    chatClient
      .markUserDelivered(userId)
      .then(({ conversationIds: deliveredConvs, deliveredAt }) => {
        if (Array.isArray(deliveredConvs) && deliveredConvs.length > 0 && deliveredAt) {
          for (const convId of deliveredConvs) {
            io.to(`conv:${convId}`).emit('message:delivered', {
              conversationId: convId,
              recipientId: userId,
              deliveredAt,
            });
          }
        }
      })
      .catch(() => {});

    registerMessageHandlers(io, socket);
    registerPresenceHandlers(socket);
    registerCallHandlers(io, socket);

    socket.on('disconnect', async () => {
      try {
        if (socket.data?.typingConvs instanceof Set && socket.data.typingConvs.size > 0) {
          for (const convId of socket.data.typingConvs) {
            socket.to(`conv:${convId}`).emit('typing:update', {
              conversationId: convId,
              userId,
              isTyping: false,
            });
          }
          socket.data.typingConvs.clear();
        }

        const { becameOffline, lastSeenAt } = await presenceService.markSocketDisconnected(
          userId,
          socket.id
        );
        if (becameOffline) {
          io.emit('presence:update', {
            userId,
            status: 'offline',
            lastSeenAt,
          });
        }
      } catch (err) {
        logger.error(`Disconnect cleanup error for user ${userId}:`, err.message);
      }
    });
  } catch (err) {
    logger.error(`Connection setup failed for user ${userId}:`, err.message);
    socket.disconnect(true);
  }
}

module.exports = { handleConnection };
