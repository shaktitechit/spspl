const CallLog = require('../models/CallLog');
const Conversation = require('../models/Conversation');
const messageService = require('./messageService');

function formatDuration(seconds) {
  const s = Math.max(0, Math.round(Number(seconds) || 0));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return mins > 0 ? `${mins}m ${rem}s` : `${rem}s`;
}

async function logCallEvent({
  callId,
  conversationId,
  mediaType,
  initiatorId,
  status,
  durationSeconds = 0,
  participants = [],
}) {
  const conversation = await Conversation.findById(conversationId).lean();
  if (!conversation) return { callLog: null, systemMessage: null };

  const mode = conversation.type === 'direct' ? 'direct' : 'group';
  const endedAt = ['completed', 'missed', 'rejected'].includes(status) ? new Date() : null;

  const callLog = await CallLog.findOneAndUpdate(
    { callId },
    {
      $set: {
        conversationId,
        mediaType,
        mode,
        initiatorId: String(initiatorId),
        status,
        durationSeconds,
        endedAt,
        ...(participants.length > 0 ? { participants } : {}),
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  ).lean();

  let systemMessage = null;
  if (['completed', 'missed', 'rejected'].includes(status)) {
    const label = mediaType === 'video' ? 'Video call' : 'Audio call';
    const body =
      status === 'completed'
        ? `${label} • ${formatDuration(durationSeconds)}`
        : status === 'missed'
          ? `Missed ${label.toLowerCase()}`
          : `${label} declined`;

    const res = await messageService.sendMessage({
      conversationId,
      senderId: String(initiatorId),
      clientMessageId: `call-${callId}-${status}`,
      type: 'system',
      body,
    });
    systemMessage = res.message;
  }

  return { callLog, systemMessage };
}

module.exports = { logCallEvent };
