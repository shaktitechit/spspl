const mongoose = require('mongoose');

const { Schema } = mongoose;

const ConversationSchema = new Schema(
  {
    type: {
      type: String,
      enum: ['direct', 'group', 'context'],
      required: true,
    },
    directKey: {
      type: String,
      default: undefined,
    },
    name: {
      type: String,
      trim: true,
      maxlength: 120,
      default: null,
    },
    avatarUrl: {
      type: String,
      default: null,
    },
    contextRef: {
      service: { type: String, trim: true },
      entityType: { type: String, trim: true },
      entityId: { type: String, trim: true },
    },
    lastMessage: {
      messageId: { type: Schema.Types.ObjectId, ref: 'Message' },
      senderId: { type: String },
      preview: { type: String, maxlength: 200 },
      type: { type: String },
      sentAt: { type: Date },
    },
    createdBy: {
      type: String,
      required: true,
    },
  },
  { timestamps: true }
);

ConversationSchema.index({ directKey: 1 }, { unique: true, sparse: true });
ConversationSchema.index(
  { 'contextRef.entityType': 1, 'contextRef.entityId': 1 },
  { unique: true, sparse: true }
);
ConversationSchema.index({ updatedAt: -1 });

module.exports = mongoose.model('Conversation', ConversationSchema);
