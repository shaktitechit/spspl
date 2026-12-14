const { getRedisClient, getOfflineNotificationQueue } = require('../config/redis');
const { logger } = require('../config/logger');

/**
 * Checks Redis presence sets for each recipient and enqueues a BullMQ job
 * for users with zero active WebSocket connections.
 */
async function enqueueOfflineNotifications({
  conversation,
  message,
  senderId,
  recipients,
}) {
  if (!recipients || recipients.length === 0) return;

  const redis = getRedisClient();
  const queue = getOfflineNotificationQueue();
  const now = new Date();

  const jobs = [];
  for (const participant of recipients) {
    const recipientId = String(participant.userId);
    if (recipientId === String(senderId)) continue;
    if (participant.mutedUntil && participant.mutedUntil > now) continue;

    const activeSockets = await redis.scard(`presence:sockets:${recipientId}`);
    if (activeSockets > 0) continue;

    jobs.push({
      name: 'offline-chat-message',
      data: {
        recipientId,
        conversationId: String(conversation._id),
        conversationType: conversation.type,
        conversationName: conversation.name || null,
        contextRef: conversation.contextRef || null,
        messageId: String(message._id),
        senderId: String(senderId),
        preview: conversation.lastMessage?.preview || '',
        sentAt: message.createdAt,
      },
    });
  }

  if (jobs.length > 0) {
    await queue.addBulk(jobs).catch((err) => {
      logger.warn('Failed to enqueue offline chat notifications:', err.message);
    });
  }
}

module.exports = { enqueueOfflineNotifications };
