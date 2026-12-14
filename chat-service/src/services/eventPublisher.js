const { getRedisClient } = require('../config/redis');
const { logger } = require('../config/logger');

const DOMAIN_EVENTS_CHANNEL = 'chat:domain-events';

async function publishDomainEvent(payload) {
  try {
    const redis = getRedisClient();
    await redis.publish(DOMAIN_EVENTS_CHANNEL, JSON.stringify(payload));
  } catch (err) {
    logger.warn('Failed to publish domain event:', err.message);
  }
}

async function publishConversationCreated(conversation, participantIds = []) {
  if (!conversation?._id || !participantIds.length) return;
  const plain =
    typeof conversation.toObject === 'function' ? conversation.toObject() : conversation;

  await publishDomainEvent({
    event: 'conversation:created',
    conversation: plain,
    participantIds: Array.from(new Set(participantIds.map(String))),
  });
}

async function publishParticipantsUpdated(conversationId, addedIds = [], removedIds = []) {
  if (!conversationId) return;
  if (addedIds.length === 0 && removedIds.length === 0) return;

  await publishDomainEvent({
    event: 'participants:updated',
    conversationId: String(conversationId),
    addedIds: Array.from(new Set(addedIds.map(String))),
    removedIds: Array.from(new Set(removedIds.map(String))),
  });
}

module.exports = {
  DOMAIN_EVENTS_CHANNEL,
  publishConversationCreated,
  publishParticipantsUpdated,
};
