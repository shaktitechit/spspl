const mongoose = require('mongoose');
const Conversation = require('../models/Conversation');
const Participant = require('../models/Participant');
const {
  publishConversationCreated,
  publishParticipantsUpdated,
} = require('./eventPublisher');
const { ApiError } = require('../utils/ApiError');

function buildDirectKey(userA, userB) {
  const [a, b] = [String(userA), String(userB)].sort();
  return `${a}:${b}`;
}

async function assertParticipant(conversationId, userId) {
  if (!mongoose.Types.ObjectId.isValid(conversationId)) {
    throw new ApiError(400, 'Invalid conversationId');
  }
  const participant = await Participant.findOne({
    conversationId,
    userId: String(userId),
  });
  if (!participant) {
    throw new ApiError(403, 'Not a participant of this conversation');
  }
  return participant;
}

async function listUserConversations(userId, { type, archived = false, limit = 30, cursor } = {}) {
  const pageSize = Math.min(Math.max(Number(limit) || 30, 1), 100);
  const participantQuery = {
    userId: String(userId),
    archived: Boolean(archived),
  };
  if (cursor && mongoose.Types.ObjectId.isValid(cursor)) {
    participantQuery._id = { $lt: new mongoose.Types.ObjectId(cursor) };
  }

  const memberships = await Participant.find(participantQuery)
    .sort({ updatedAt: -1, _id: -1 })
    .limit(pageSize + 1)
    .populate('conversationId')
    .lean();

  const filtered = memberships.filter((m) => {
    if (!m.conversationId) return false;
    if (type && m.conversationId.type !== type) return false;
    return true;
  });

  const hasMore = filtered.length > pageSize;
  const slice = hasMore ? filtered.slice(0, pageSize) : filtered;
  const nextCursor = hasMore ? String(slice[slice.length - 1]._id) : null;

  const convIds = slice.map((m) => m.conversationId._id);
  const allParticipants = convIds.length
    ? await Participant.find(
        { conversationId: { $in: convIds }, userId: { $ne: String(userId) } },
        { conversationId: 1, userId: 1, lastReadMessageId: 1, lastReadAt: 1 }
      ).lean()
    : [];

  const readByConv = {};
  for (const p of allParticipants) {
    const cid = String(p.conversationId);
    if (!readByConv[cid]) readByConv[cid] = [];
    readByConv[cid].push({
      userId: p.userId,
      lastReadMessageId: p.lastReadMessageId ? String(p.lastReadMessageId) : null,
      lastReadAt: p.lastReadAt || null,
    });
  }

  const items = slice.map((m) => ({
    ...m.conversationId,
    participantsRead: readByConv[String(m.conversationId._id)] || [],
    membership: {
      role: m.role,
      unreadCount: m.unreadCount,
      lastReadMessageId: m.lastReadMessageId,
      lastReadAt: m.lastReadAt,
      mutedUntil: m.mutedUntil,
      archived: m.archived,
    },
  }));

  return { items, nextCursor };
}

async function getUserConversationIds(userId) {
  const rows = await Participant.find(
    { userId: String(userId), archived: false },
    { conversationId: 1 }
  ).lean();
  return rows.map((r) => String(r.conversationId));
}

async function findOrCreateDirect(currentUserId, targetUserId) {
  const u1 = String(currentUserId);
  const u2 = String(targetUserId || '');
  if (!u2) throw new ApiError(400, 'targetUserId is required');
  if (u1 === u2) throw new ApiError(400, 'Cannot create direct chat with yourself');

  const directKey = buildDirectKey(u1, u2);
  let conversation = await Conversation.findOne({ directKey });
  let created = false;

  if (!conversation) {
    try {
      conversation = await Conversation.create({
        type: 'direct',
        directKey,
        createdBy: u1,
      });
      created = true;
    } catch (err) {
      if (err.code === 11000) {
        conversation = await Conversation.findOne({ directKey });
      } else {
        throw err;
      }
    }
  }

  await Participant.bulkWrite(
    [u1, u2].map((uid) => ({
      updateOne: {
        filter: { conversationId: conversation._id, userId: uid },
        update: { $setOnInsert: { conversationId: conversation._id, userId: uid, role: 'member' } },
        upsert: true,
      },
    }))
  );

  if (created) {
    publishConversationCreated(conversation, [u1, u2]).catch(() => {});
  }

  return { conversation, created };
}

async function createGroup(currentUserId, { name, participantIds = [] }) {
  const creatorId = String(currentUserId);
  if (!name || !String(name).trim()) {
    throw new ApiError(400, 'Group name is required');
  }

  const uniqueMembers = Array.from(
    new Set([creatorId, ...participantIds.map((id) => String(id)).filter(Boolean)])
  );
  if (uniqueMembers.length < 2) {
    throw new ApiError(400, 'Group requires at least 2 participants');
  }

  const conversation = await Conversation.create({
    type: 'group',
    name: String(name).trim(),
    createdBy: creatorId,
  });

  await Participant.insertMany(
    uniqueMembers.map((uid) => ({
      conversationId: conversation._id,
      userId: uid,
      role: uid === creatorId ? 'admin' : 'member',
    }))
  );

  publishConversationCreated(conversation, uniqueMembers).catch(() => {});

  return { conversation };
}

async function findOrCreateContext(
  currentUserId,
  { service, entityType, entityId, title, participantIds = [] }
) {
  const actorId = String(currentUserId);
  if (!service || !entityType || !entityId) {
    throw new ApiError(400, 'service, entityType, and entityId are required');
  }

  let conversation = await Conversation.findOne({
    'contextRef.entityType': String(entityType),
    'contextRef.entityId': String(entityId),
  });
  let created = false;

  if (!conversation) {
    try {
      conversation = await Conversation.create({
        type: 'context',
        name: title ? String(title).trim() : `${entityType} #${entityId}`,
        contextRef: {
          service: String(service),
          entityType: String(entityType),
          entityId: String(entityId),
        },
        createdBy: actorId,
      });
      created = true;
    } catch (err) {
      if (err.code === 11000) {
        conversation = await Conversation.findOne({
          'contextRef.entityType': String(entityType),
          'contextRef.entityId': String(entityId),
        });
      } else {
        throw err;
      }
    }
  }

  const membersToEnsure = Array.from(
    new Set([actorId, ...participantIds.map((id) => String(id)).filter(Boolean)])
  );

  await Participant.bulkWrite(
    membersToEnsure.map((uid) => ({
      updateOne: {
        filter: { conversationId: conversation._id, userId: uid },
        update: { $setOnInsert: { conversationId: conversation._id, userId: uid, role: 'member' } },
        upsert: true,
      },
    }))
  );

  if (created) {
    publishConversationCreated(conversation, membersToEnsure).catch(() => {});
  }

  return { conversation, created };
}

async function getParticipants(conversationId, actorUserId) {
  await assertParticipant(conversationId, actorUserId);
  const conversation = await Conversation.findById(conversationId, { createdBy: 1 }).lean();
  if (!conversation) throw new ApiError(404, 'Conversation not found');

  const participants = await Participant.find({ conversationId: conversation._id })
    .sort({ role: 1, createdAt: 1 })
    .lean();

  return {
    createdBy: String(conversation.createdBy),
    participants,
  };
}

async function updateGroupParticipants(conversationId, actorUserId, { add = [], remove = [] }) {
  const actor = await assertParticipant(conversationId, actorUserId);
  const conversation = await Conversation.findById(conversationId);
  if (!conversation) throw new ApiError(404, 'Conversation not found');
  if (conversation.type !== 'group') {
    throw new ApiError(400, 'Participant management is only supported for group conversations');
  }
  const isOwner = String(conversation.createdBy) === String(actorUserId);
  if (actor.role !== 'admin' && !isOwner) {
    throw new ApiError(403, 'Only group owner or admins can manage participants');
  }

  if (add.length > 0) {
    await Participant.bulkWrite(
      add.map((uid) => ({
        updateOne: {
          filter: { conversationId: conversation._id, userId: String(uid) },
          update: {
            $setOnInsert: {
              conversationId: conversation._id,
              userId: String(uid),
              role: 'member',
            },
          },
          upsert: true,
        },
      }))
    );
  }

  let removedIds = [];
  if (remove.length > 0) {
    const toRemove = remove
      .map((uid) => String(uid))
      .filter((uid) => uid !== String(actorUserId) && uid !== String(conversation.createdBy));
    if (toRemove.length > 0) {
      removedIds = toRemove;
      await Participant.deleteMany({
        conversationId: conversation._id,
        userId: { $in: toRemove },
      });
    }
  }

  publishParticipantsUpdated(
    conversation._id,
    add.map(String),
    removedIds
  ).catch(() => {});

  const participants = await Participant.find({ conversationId: conversation._id }).lean();
  return { createdBy: String(conversation.createdBy), participants };
}

module.exports = {
  assertParticipant,
  listUserConversations,
  getUserConversationIds,
  findOrCreateDirect,
  createGroup,
  findOrCreateContext,
  getParticipants,
  updateGroupParticipants,
};
