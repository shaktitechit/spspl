const presenceService = require('../services/presenceService');

function registerPresenceHandlers(socket) {
  const userId = socket.user._id;

  socket.on('typing:start', ({ conversationId } = {}) => {
    if (!conversationId) return;
    socket.to(`conv:${conversationId}`).emit('typing:update', {
      conversationId,
      userId,
      isTyping: true,
    });
  });

  socket.on('typing:stop', ({ conversationId } = {}) => {
    if (!conversationId) return;
    socket.to(`conv:${conversationId}`).emit('typing:update', {
      conversationId,
      userId,
      isTyping: false,
    });
  });

  socket.on('presence:heartbeat', async () => {
    await presenceService.refreshHeartbeat(userId).catch(() => {});
  });

  socket.on('presence:query', async ({ userIds = [] } = {}, ack) => {
    try {
      const statuses = await presenceService.queryStatuses(userIds);
      if (typeof ack === 'function') ack({ ok: true, statuses });
    } catch (err) {
      if (typeof ack === 'function') ack({ ok: false, error: err.message });
    }
  });
}

module.exports = { registerPresenceHandlers };
