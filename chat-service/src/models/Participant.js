const mongoose = require('mongoose');

const { Schema } = mongoose;

const ParticipantSchema = new Schema(
  {
    conversationId: {
      type: Schema.Types.ObjectId,
      ref: 'Conversation',
      required: true,
    },
    userId: {
      type: String,
      required: true,
    },
    role: {
      type: String,
      enum: ['member', 'admin'],
      default: 'member',
    },
    lastReadMessageId: {
      type: Schema.Types.ObjectId,
      ref: 'Message',
      default: null,
    },
    lastReadAt: {
      type: Date,
      default: null,
    },
    unreadCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    mutedUntil: {
      type: Date,
      default: null,
    },
    archived: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

ParticipantSchema.index({ conversationId: 1, userId: 1 }, { unique: true });
ParticipantSchema.index({ userId: 1, archived: 1, updatedAt: -1 });

module.exports = mongoose.model('Participant', ParticipantSchema);
