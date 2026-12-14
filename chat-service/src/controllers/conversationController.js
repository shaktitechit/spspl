const conversationService = require('../services/conversationService');

async function listConversations(req, res, next) {
  try {
    const { type, archived, limit, cursor } = req.query;
    const result = await conversationService.listUserConversations(req.user._id, {
      type,
      archived: archived === 'true',
      limit,
      cursor,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
}

async function createDirectConversation(req, res, next) {
  try {
    const { targetUserId } = req.body;
    const result = await conversationService.findOrCreateDirect(req.user._id, targetUserId);
    res.status(result.created ? 201 : 200).json(result);
  } catch (err) {
    next(err);
  }
}

async function createGroupConversation(req, res, next) {
  try {
    const { name, participantIds } = req.body;
    const result = await conversationService.createGroup(req.user._id, {
      name,
      participantIds,
    });
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

async function createContextConversation(req, res, next) {
  try {
    const { service, entityType, entityId, title, participantIds } = req.body;
    const result = await conversationService.findOrCreateContext(req.user._id, {
      service,
      entityType,
      entityId,
      title,
      participantIds,
    });
    res.status(result.created ? 201 : 200).json(result);
  } catch (err) {
    next(err);
  }
}

async function getParticipants(req, res, next) {
  try {
    const result = await conversationService.getParticipants(req.params.id, req.user._id);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

async function updateParticipants(req, res, next) {
  try {
    const { add, remove } = req.body;
    const result = await conversationService.updateGroupParticipants(
      req.params.id,
      req.user._id,
      { add, remove }
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listConversations,
  createDirectConversation,
  createGroupConversation,
  createContextConversation,
  getParticipants,
  updateParticipants,
};
