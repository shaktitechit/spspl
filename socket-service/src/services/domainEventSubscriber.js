const Redis = require('ioredis');
const { REDIS_URL } = require('../config/env');
const { logger } = require('../config/logger');

const DOMAIN_EVENTS_CHANNEL = 'chat:domain-events';

let subscriberClient = null;

function startDomainEventSubscriber(io) {
  if (subscriberClient) return subscriberClient;

  subscriberClient = new Redis(REDIS_URL, {
    maxRetriesPerRequest: null,
    enableReadyCheck: true,
  });

  subscriberClient.on('error', (err) => {
    logger.error('Domain event subscriber Redis error:', err.message);
  });

  subscriberClient.subscribe(DOMAIN_EVENTS_CHANNEL, (err) => {
    if (err) {
      logger.error('Failed to subscribe to domain events:', err.message);
    } else {
      logger.info(`Subscribed to ${DOMAIN_EVENTS_CHANNEL}`);
    }
  });

  subscriberClient.on('message', async (_channel, rawMessage) => {
    try {
      const payload = JSON.parse(rawMessage);
      if (!payload || !payload.event) return;

      if (payload.event === 'conversation:created') {
        const { conversation, participantIds = [] } = payload;
        if (!conversation?._id) return;
        const convRoom = `conv:${conversation._id}`;

        for (const uid of participantIds) {
          const userRoom = `user:${uid}`;
          // Use io.local so each socket-service replica handles its own connected sockets without duplicate adapter broadcasts
          io.local.in(userRoom).socketsJoin(convRoom);
          io.local.to(userRoom).emit('conversation:created', { conversation });
        }
      } else if (payload.event === 'participants:updated') {
        const { conversationId, addedIds = [], removedIds = [] } = payload;
        if (!conversationId) return;
        const convRoom = `conv:${conversationId}`;

        for (const uid of addedIds) {
          const userRoom = `user:${uid}`;
          io.local.in(userRoom).socketsJoin(convRoom);
          io.local.to(userRoom).emit('conversation:created', {
            conversation: { _id: conversationId },
          });
        }

        for (const uid of removedIds) {
          const userRoom = `user:${uid}`;
          io.local.in(userRoom).socketsLeave(convRoom);
          io.local.to(userRoom).emit('conversation:removed', { conversationId });
        }
      }
    } catch (err) {
      logger.warn('Failed to handle domain event:', err.message);
    }
  });

  return subscriberClient;
}

async function stopDomainEventSubscriber() {
  if (subscriberClient) {
    await subscriberClient.quit().catch(() => {});
    subscriberClient = null;
  }
}

module.exports = {
  startDomainEventSubscriber,
  stopDomainEventSubscriber,
};
