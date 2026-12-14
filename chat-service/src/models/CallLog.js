const mongoose = require('mongoose');

const { Schema } = mongoose;

const CallParticipantSchema = new Schema(
  {
    userId: { type: String, required: true },
    joinedAt: { type: Date, default: Date.now },
    leftAt: { type: Date, default: null },
  },
  { _id: false }
);

const CallLogSchema = new Schema(
  {
    callId: { type: String, required: true, unique: true },
    conversationId: {
      type: Schema.Types.ObjectId,
      ref: 'Conversation',
      required: true,
    },
    mediaType: {
      type: String,
      enum: ['audio', 'video'],
      required: true,
    },
    mode: {
      type: String,
      enum: ['direct', 'group'],
      required: true,
    },
    initiatorId: { type: String, required: true },
    participants: { type: [CallParticipantSchema], default: [] },
    status: {
      type: String,
      enum: ['ringing', 'active', 'completed', 'missed', 'rejected'],
      default: 'ringing',
    },
    startedAt: { type: Date, default: Date.now },
    endedAt: { type: Date, default: null },
    durationSeconds: { type: Number, default: 0 },
  },
  { timestamps: true }
);

CallLogSchema.index({ conversationId: 1, createdAt: -1 });

module.exports = mongoose.model('CallLog', CallLogSchema);
