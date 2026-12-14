const crypto = require('crypto');
const { getRedisClients } = require('../config/redis');
const chatClient = require('../services/chatClient');
const { logger } = require('../config/logger');

const RING_TIMEOUT_MS = 45000;
const CALL_TTL_SECONDS = 60 * 60 * 4;

function registerCallHandlers(io, socket) {
  const userId = socket.user._id;
  const userName = socket.user.name || 'Teammate';

  socket.on('call:start', async ({ conversationId, mediaType = 'audio', mode = 'direct', title = '' } = {}, ack) => {
    try {
      if (!conversationId || !['audio', 'video'].includes(mediaType)) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Invalid call parameters' });
        return;
      }

      await chatClient.assertMembership(conversationId, userId);

      const { stateClient } = getRedisClients();
      const callId = crypto.randomUUID();
      const callMode = mode === 'group' ? 'group' : 'direct';
      const callState = {
        callId,
        conversationId,
        mediaType,
        mode: callMode,
        title,
        initiatorId: userId,
        initiatorName: userName,
        status: 'ringing',
        startedAt: new Date().toISOString(),
        activeParticipants: [userId],
      };

      await stateClient.set(
        `call:room:${callId}`,
        JSON.stringify(callState),
        'EX',
        CALL_TTL_SECONDS
      );

      // Ring all other participants in the conversation
      socket.to(`conv:${conversationId}`).emit('call:incoming', {
        callId,
        conversationId,
        mediaType,
        mode: callMode,
        title,
        initiatorId: userId,
        initiatorName: userName,
      });

      // Auto-expire unanswered ring
      setTimeout(async () => {
        try {
          const raw = await stateClient.get(`call:room:${callId}`);
          if (!raw) return;
          const current = JSON.parse(raw);
          if (current.status === 'ringing') {
            await stateClient.del(`call:room:${callId}`);
            io.to(`conv:${conversationId}`).emit('call:ended', {
              callId,
              conversationId,
              reason: 'missed',
            });
            const logged = await chatClient.logCall({
              callId,
              conversationId,
              mediaType,
              initiatorId: userId,
              status: 'missed',
              durationSeconds: 0,
            });
            if (logged?.systemMessage) {
              io.to(`conv:${conversationId}`).emit('message:new', {
                message: logged.systemMessage,
              });
            }
          }
        } catch (_err) {}
      }, RING_TIMEOUT_MS);

      if (typeof ack === 'function') ack({ ok: true, callId, mediaType });
    } catch (err) {
      const msg = err.response?.data?.error || err.message || 'Failed to start call';
      logger.warn(`call:start error for ${userId}:`, msg);
      if (typeof ack === 'function') ack({ ok: false, error: msg });
    }
  });

  socket.on('call:accept', async ({ callId } = {}, ack) => {
    try {
      const { stateClient } = getRedisClients();
      const raw = await stateClient.get(`call:room:${callId}`);
      if (!raw) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Call has ended' });
        return;
      }

      const callState = JSON.parse(raw);
      callState.status = 'active';
      if (!callState.answeredAt) callState.answeredAt = new Date().toISOString();
      if (!callState.activeParticipants.includes(userId)) {
        callState.activeParticipants.push(userId);
      }

      await stateClient.set(
        `call:room:${callId}`,
        JSON.stringify(callState),
        'EX',
        CALL_TTL_SECONDS
      );

      io.to(`conv:${callState.conversationId}`).emit('call:participant_joined', {
        callId,
        conversationId: callState.conversationId,
        userId,
        userName,
      });

      if (typeof ack === 'function') {
        ack({ ok: true, callId, mediaType: callState.mediaType, conversationId: callState.conversationId });
      }
    } catch (err) {
      if (typeof ack === 'function') ack({ ok: false, error: err.message });
    }
  });

  socket.on('call:reject', async ({ callId } = {}) => {
    try {
      const { stateClient } = getRedisClients();
      const raw = await stateClient.get(`call:room:${callId}`);
      if (!raw) return;

      const callState = JSON.parse(raw);
      io.to(`conv:${callState.conversationId}`).emit('call:rejected', {
        callId,
        conversationId: callState.conversationId,
        userId,
      });

      // If still ringing with only initiator, end call as rejected
      if (callState.status === 'ringing') {
        await stateClient.del(`call:room:${callId}`);
        io.to(`conv:${callState.conversationId}`).emit('call:ended', {
          callId,
          conversationId: callState.conversationId,
          reason: 'rejected',
        });
        const logged = await chatClient.logCall({
          callId,
          conversationId: callState.conversationId,
          mediaType: callState.mediaType,
          initiatorId: callState.initiatorId,
          status: 'rejected',
          durationSeconds: 0,
        });
        if (logged?.systemMessage) {
          io.to(`conv:${callState.conversationId}`).emit('message:new', {
            message: logged.systemMessage,
          });
        }
      }
    } catch (_err) {}
  });

  socket.on('call:end', async ({ callId } = {}) => {
    try {
      const { stateClient } = getRedisClients();
      const raw = await stateClient.get(`call:room:${callId}`);
      if (!raw) return;

      const callState = JSON.parse(raw);
      callState.activeParticipants = (callState.activeParticipants || []).filter(
        (id) => id !== userId
      );

      const shouldEndRoom =
        callState.status === 'ringing' || callState.activeParticipants.length <= 1;

      if (!shouldEndRoom) {
        await stateClient.set(
          `call:room:${callId}`,
          JSON.stringify(callState),
          'EX',
          CALL_TTL_SECONDS
        );
        io.to(`conv:${callState.conversationId}`).emit('call:participant_left', {
          callId,
          conversationId: callState.conversationId,
          userId,
        });
        return;
      }

      await stateClient.del(`call:room:${callId}`);
      const status = callState.status === 'active' ? 'completed' : 'missed';
      const durationSeconds =
        callState.answeredAt
          ? Math.max(1, Math.round((Date.now() - new Date(callState.answeredAt).getTime()) / 1000))
          : 0;

      io.to(`conv:${callState.conversationId}`).emit('call:ended', {
        callId,
        conversationId: callState.conversationId,
        reason: status,
        durationSeconds,
      });

      const logged = await chatClient.logCall({
        callId,
        conversationId: callState.conversationId,
        mediaType: callState.mediaType,
        initiatorId: callState.initiatorId,
        status,
        durationSeconds,
      });
      if (logged?.systemMessage) {
        io.to(`conv:${callState.conversationId}`).emit('message:new', {
          message: logged.systemMessage,
        });
      }
    } catch (_err) {}
  });
}

module.exports = { registerCallHandlers };
