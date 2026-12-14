const mongoose = require('mongoose');
const Conversation = require('../models/Conversation');
const Participant = require('../models/Participant');
const Message = require('../models/Message');
const { assertParticipant } = require('./conversationService');
const { enqueueOfflineNotifications } = require('./notificationQueue');
const { getRedisClient } = require('../config/redis');
const { ApiError } = require('../utils/ApiError');

const DELETE_WINDOW_MS = 60 * 60 * 1000;

function buildPreview(type, body, attachments = []) {
  if (type === 'text') return String(body || '').slice(0, 200);
  if (type === 'image') return 'Sent an image';
  if (type === 'video') return 'Sent a video';
  if (type === 'audio') return 'Sent an audio message';
  if (type === 'file') return attachments[0]?.name ? `File: ${attachments[0].name}` : 'Sent a file';
  return String(body || '').slice(0, 200);
}

async function listMessages(conversationId, userId, { before, after, limit = 50 } = {}) {
  await assertParticipant(conversationId, userId);

  const pageSize = Math.min(Math.max(Number(limit) || 50, 1), 100);
  const query = { conversationId: new mongoose.Types.ObjectId(conversationId) };

  if (before && mongoose.Types.ObjectId.isValid(before)) {
    query._id = { ...(query._id || {}), $lt: new mongoose.Types.ObjectId(before) };
  }
  if (after && mongoose.Types.ObjectId.isValid(after)) {
    query._id = { ...(query._id || {}), $gt: new mongoose.Types.ObjectId(after) };
  }

  const sortOrder = after && !before ? 1 : -1;
  const rows = await Message.find(query)
    .sort({ _id: sortOrder })
    .limit(pageSize + 1)
    .lean();

  const hasMore = rows.length > pageSize;
  const items = hasMore ? rows.slice(0, pageSize) : rows;
  if (sortOrder === -1) {
    items.reverse();
  }

  return { items, hasMore };
}

async function sendMessage({
  conversationId,
  senderId,
  clientMessageId,
  type = 'text',
  body = '',
  attachments = [],
  mentions = [],
  replyToMessageId = null,
}) {
  if (!clientMessageId || typeof clientMessageId !== 'string') {
    throw new ApiError(400, 'clientMessageId is required');
  }
  if (type === 'text' && !String(body || '').trim() && attachments.length === 0) {
    throw new ApiError(400, 'Message body or attachments required');
  }

  await assertParticipant(conversationId, senderId);
  const conversation = await Conversation.findById(conversationId);
  if (!conversation) throw new ApiError(404, 'Conversation not found');

  let message = await Message.findOne({
    senderId: String(senderId),
    clientMessageId,
  });
  let deduplicated = false;

  if (message) {
    deduplicated = true;
  } else {
    try {
      message = await Message.create({
        conversationId: conversation._id,
        senderId: String(senderId),
        clientMessageId,
        type,
        body: String(body || ''),
        attachments,
        mentions: Array.isArray(mentions) ? mentions.map(String) : [],
        replyToMessageId:
          replyToMessageId && mongoose.Types.ObjectId.isValid(replyToMessageId)
            ? replyToMessageId
            : null,
      });
    } catch (err) {
      if (err.code === 11000) {
        message = await Message.findOne({ senderId: String(senderId), clientMessageId });
        deduplicated = true;
      } else {
        throw err;
      }
    }
  }

  if (!deduplicated) {
    const preview = buildPreview(type, body, attachments);
    conversation.lastMessage = {
      messageId: message._id,
      senderId: String(senderId),
      preview,
      type,
      sentAt: message.createdAt,
    };
    await conversation.save();

    await Participant.updateMany(
      { conversationId: conversation._id, userId: { $ne: String(senderId) } },
      { $inc: { unreadCount: 1 } }
    );
    await Participant.updateOne(
      { conversationId: conversation._id, userId: String(senderId) },
      { $set: { lastReadMessageId: message._id, lastReadAt: message.createdAt, unreadCount: 0 } }
    );

    const recipients = await Participant.find({
      conversationId: conversation._id,
      userId: { $ne: String(senderId) },
    }).lean();

    // Mark deliveredAt immediately if any recipient has an active socket
    const redis = getRedisClient();
    let anyOnline = false;
    for (const r of recipients) {
      const count = await redis.scard(`presence:sockets:${String(r.userId)}`);
      if (count > 0) {
        anyOnline = true;
        break;
      }
    }
    if (anyOnline) {
      message.deliveredAt = new Date();
      await message.save();
    }

    enqueueOfflineNotifications({
      conversation,
      message,
      senderId,
      recipients,
    }).catch(() => {});
  }

  return { message: message.toObject(), deduplicated };
}

async function editMessage(messageId, userId, body) {
  if (!mongoose.Types.ObjectId.isValid(messageId)) {
    throw new ApiError(400, 'Invalid messageId');
  }
  if (!body || !String(body).trim()) {
    throw new ApiError(400, 'Message body cannot be empty');
  }

  const message = await Message.findById(messageId);
  if (!message) throw new ApiError(404, 'Message not found');
  if (String(message.senderId) !== String(userId)) {
    throw new ApiError(403, 'Only the sender can edit this message');
  }
  if (message.deletedAt) {
    throw new ApiError(400, 'Cannot edit a deleted message');
  }

  message.body = String(body);
  message.editedAt = new Date();
  await message.save();

  return { message: message.toObject() };
}

async function deleteMessage(messageId, userId) {
  if (!mongoose.Types.ObjectId.isValid(messageId)) {
    throw new ApiError(400, 'Invalid messageId');
  }

  const message = await Message.findById(messageId);
  if (!message) throw new ApiError(404, 'Message not found');
  if (String(message.senderId) !== String(userId)) {
    throw new ApiError(403, 'Only the sender can delete this message');
  }

  if (!message.deletedAt) {
    const ageMs = Date.now() - new Date(message.createdAt).getTime();
    if (ageMs > DELETE_WINDOW_MS) {
      throw new ApiError(403, 'Messages can only be deleted within 60 minutes of sending');
    }
    message.body = '';
    message.attachments = [];
    message.deletedAt = new Date();
    await message.save();
  }

  return { message: message.toObject() };
}

async function markUserMessagesDelivered(userId) {
  const memberships = await Participant.find(
    { userId: String(userId) },
    { conversationId: 1 }
  ).lean();
  const convIds = memberships.map((m) => m.conversationId);
  if (convIds.length === 0) return { conversationIds: [], deliveredAt: null };

  const filter = {
    conversationId: { $in: convIds },
    senderId: { $ne: String(userId) },
    deliveredAt: null,
    deletedAt: null,
  };

  const affected = await Message.distinct('conversationId', filter);
  if (affected.length === 0) return { conversationIds: [], deliveredAt: null };

  const deliveredAt = new Date();
  await Message.updateMany(filter, { $set: { deliveredAt } });

  return {
    conversationIds: affected.map((id) => String(id)),
    deliveredAt,
  };
}

async function toggleReaction(messageId, userId, emoji) {
  if (!mongoose.Types.ObjectId.isValid(messageId)) {
    throw new ApiError(400, 'Invalid messageId');
  }
  const cleanEmoji = String(emoji || '').trim();
  if (!cleanEmoji || cleanEmoji.length > 16) {
    throw new ApiError(400, 'Valid emoji is required');
  }

  const message = await Message.findById(messageId);
  if (!message) throw new ApiError(404, 'Message not found');
  if (message.deletedAt) throw new ApiError(400, 'Cannot react to a deleted message');

  await assertParticipant(message.conversationId, userId);

  const uid = String(userId);
  const reactions = Array.isArray(message.reactions) ? [...message.reactions] : [];
  const idx = reactions.findIndex((r) => r.emoji === cleanEmoji);
  let added = true;

  if (idx === -1) {
    reactions.push({ emoji: cleanEmoji, userIds: [uid] });
  } else {
    const existing = new Set(reactions[idx].userIds || []);
    if (existing.has(uid)) {
      existing.delete(uid);
      added = false;
    } else {
      existing.add(uid);
      added = true;
    }
    if (existing.size === 0) {
      reactions.splice(idx, 1);
    } else {
      reactions[idx] = { emoji: cleanEmoji, userIds: Array.from(existing) };
    }
  }

  message.reactions = reactions;
  await message.save();

  return { message: message.toObject(), added };
}

async function markConversationRead(conversationId, userId, lastReadMessageId) {
  const participant = await assertParticipant(conversationId, userId);

  const now = new Date();
  if (lastReadMessageId && mongoose.Types.ObjectId.isValid(lastReadMessageId)) {
    participant.lastReadMessageId = lastReadMessageId;
  }
  participant.lastReadAt = now;
  participant.unreadCount = 0;
  await participant.save();

  return {
    conversationId: String(conversationId),
    userId: String(userId),
    lastReadMessageId: participant.lastReadMessageId ? String(participant.lastReadMessageId) : null,
    lastReadAt: now,
    unreadCount: 0,
  };
}

module.exports = {
  listMessages,
  sendMessage,
  editMessage,
  deleteMessage,
  markConversationRead,
  markUserMessagesDelivered,
  toggleReaction,
};
