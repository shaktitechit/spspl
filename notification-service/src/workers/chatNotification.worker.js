/**
 * @fileoverview BullMQ worker for offline chat message notifications.
 * @module workers/chatNotification.worker
 */
const { Worker } = require('bullmq');
const connection = require('../config/redis');
const { logger } = require('../config/logger');

function buildTitleAndLink({
  conversationId,
  conversationType,
  conversationName,
  contextRef,
}) {
  const link = `/dashboard/chat?conv=${encodeURIComponent(conversationId)}`;

  if (conversationType === 'group') {
    return {
      title: conversationName ? `New message in ${conversationName}` : 'New group message',
      link,
    };
  }
  if (conversationType === 'context') {
    const label = contextRef?.entityType
      ? `${contextRef.entityType} #${contextRef.entityId}`
      : conversationName || 'Work Item';
    return {
      title: `New comment on ${label}`,
      link,
    };
  }
  return {
    title: 'New direct message',
    link,
  };
}

function start() {
  const worker = new Worker(
    'chat-offline-notifications',
    async (job) => {
      const {
        recipientId,
        conversationId,
        conversationType,
        conversationName,
        contextRef,
        messageId,
        senderId,
        preview,
      } = job.data || {};

      if (!recipientId || !conversationId) return;

      const notificationService = require('../modules/notifications/notification.service');
      const { title, link } = buildTitleAndLink({
        conversationId,
        conversationType,
        conversationName,
        contextRef,
      });

      await notificationService.createForUser(recipientId, {
        title,
        message: preview || 'Sent an attachment',
        type: 'info',
        module: 'chat',
        entity_type: conversationType || 'chat',
        entity_id: conversationId,
        link,
        metadata: {
          conversationId,
          messageId,
          senderId,
          contextRef: contextRef || null,
        },
      });
    },
    {
      connection,
      prefix: connection.bullPrefix,
      concurrency: 5,
    }
  );

  worker.on('failed', (job, err) => {
    logger.error(
      `[Chat Notification Worker] Job ${job ? job.id : 'unknown'} failed: ${err.message}`
    );
  });

  return worker;
}

module.exports = { start };
