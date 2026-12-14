const mongoose = require('mongoose');

const { Schema } = mongoose;

const AttachmentSchema = new Schema(
  {
    fileId: { type: String, required: true },
    name: { type: String, required: true },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true },
  },
  { _id: false }
);

const ReactionSchema = new Schema(
  {
    emoji: { type: String, required: true },
    userIds: { type: [String], default: [] },
  },
  { _id: false }
);

const MessageSchema = new Schema(
  {
    conversationId: {
      type: Schema.Types.ObjectId,
      ref: 'Conversation',
      required: true,
    },
    senderId: {
      type: String,
      required: true,
    },
    clientMessageId: {
      type: String,
      required: true,
    },
    type: {
      type: String,
      enum: ['text', 'image', 'video', 'audio', 'file', 'system'],
      default: 'text',
    },
    body: {
      type: String,
      maxlength: 10000,
      default: '',
    },
    attachments: {
      type: [AttachmentSchema],
      default: [],
    },
    mentions: {
      type: [String],
      default: [],
    },
    replyToMessageId: {
      type: Schema.Types.ObjectId,
      ref: 'Message',
      default: null,
    },
    reactions: {
      type: [ReactionSchema],
      default: [],
    },
    deliveredAt: {
      type: Date,
      default: null,
    },
    editedAt: {
      type: Date,
      default: null,
    },
    deletedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

MessageSchema.index({ conversationId: 1, _id: -1 });
MessageSchema.index({ senderId: 1, clientMessageId: 1 }, { unique: true });

module.exports = mongoose.model('Message', MessageSchema);
