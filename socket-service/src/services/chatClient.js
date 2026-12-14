const axios = require('axios');
const { CHAT_SERVICE_URL, INTERNAL_API_KEY } = require('../config/env');

const client = axios.create({
  baseURL: CHAT_SERVICE_URL,
  timeout: 5000,
  headers: {
    'Content-Type': 'application/json',
  },
});

client.interceptors.request.use((config) => {
  if (INTERNAL_API_KEY) {
    config.headers['X-Internal-Key'] = INTERNAL_API_KEY;
  }
  return config;
});

async function getUserConversations(userId) {
  const { data } = await client.get(`/internal/chat/users/${encodeURIComponent(userId)}/conversations`);
  return data.conversationIds || [];
}

async function assertMembership(conversationId, userId) {
  const { data } = await client.post(
    `/internal/chat/conversations/${encodeURIComponent(conversationId)}/assert-member`,
    { userId }
  );
  return data;
}

async function persistMessage(payload) {
  const { data } = await client.post('/internal/chat/messages', payload);
  return data;
}

async function updateMessage(messageId, payload) {
  const { data } = await client.patch(
    `/internal/chat/messages/${encodeURIComponent(messageId)}`,
    payload
  );
  return data;
}

async function markRead(conversationId, userId, lastReadMessageId) {
  const { data } = await client.post(
    `/internal/chat/conversations/${encodeURIComponent(conversationId)}/read`,
    { userId, lastReadMessageId }
  );
  return data;
}

async function markUserDelivered(userId) {
  const { data } = await client.post(
    `/internal/chat/users/${encodeURIComponent(userId)}/delivered`
  );
  return data;
}

async function reactMessage(messageId, payload) {
  const { data } = await client.post(
    `/internal/chat/messages/${encodeURIComponent(messageId)}/react`,
    payload
  );
  return data;
}

async function logCall(payload) {
  const { data } = await client.post('/internal/chat/calls/log', payload);
  return data;
}

module.exports = {
  getUserConversations,
  assertMembership,
  persistMessage,
  updateMessage,
  markRead,
  markUserDelivered,
  reactMessage,
  logCall,
};
