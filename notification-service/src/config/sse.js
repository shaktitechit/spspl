/**
 * @fileoverview SSE (Server-Sent Events) connection manager for notification-service.
 * Maintains a registry of connected clients per userId.
 * @module config/sse
 */

/** @type {Map<string, Set<import('express').Response>>} userId → set of SSE response objects */
const clients = new Map();

/** @type {Map<string, Set<object>>} userId → set of gRPC ServerWritableStream calls */
const grpcClients = new Map();

/**
 * Register an SSE client for a user.
 * @param {string} userId
 * @param {import('express').Response} res
 */
function addClient(userId, res) {
  const uid = String(userId);
  if (!clients.has(uid)) clients.set(uid, new Set());
  clients.get(uid).add(res);
}

/**
 * Remove an SSE client for a user.
 * @param {string} userId
 * @param {import('express').Response} res
 */
function removeClient(userId, res) {
  const uid = String(userId);
  const set = clients.get(uid);
  if (!set) return;
  set.delete(res);
  if (set.size === 0) clients.delete(uid);
}

/**
 * Register a gRPC server-streaming client for a user.
 * @param {string} userId
 * @param {object} call
 */
function addGrpcClient(userId, call) {
  const uid = String(userId);
  if (!grpcClients.has(uid)) grpcClients.set(uid, new Set());
  grpcClients.get(uid).add(call);
}

/**
 * Remove a gRPC server-streaming client for a user.
 * @param {string} userId
 * @param {object} call
 */
function removeGrpcClient(userId, call) {
  const uid = String(userId);
  const set = grpcClients.get(uid);
  if (!set) return;
  set.delete(call);
  if (set.size === 0) grpcClients.delete(uid);
}

/**
 * Emit a named SSE event with JSON data to all connected HTTP SSE and gRPC stream clients for a user.
 * @param {string} userId
 * @param {string} event - SSE event name
 * @param {object} data
 */
function emitToUser(userId, event, data) {
  const uid = String(userId);
  const dataJson = JSON.stringify(data ?? {});
  const set = clients.get(uid);
  if (set && set.size > 0) {
    const payload = `event: ${event}\ndata: ${dataJson}\n\n`;
    for (const res of set) {
      try {
        res.write(payload);
      } catch (_) {
        // Client disconnected; will be cleaned up via close event
      }
    }
  }

  const gSet = grpcClients.get(uid);
  if (gSet && gSet.size > 0) {
    const msg = { event: String(event), data_json: dataJson };
    for (const call of gSet) {
      try {
        call.write(msg);
      } catch (_) {
        // Stream closed; will be cleaned up via cancelled/close event
      }
    }
  }
}

/**
 * Emit a named SSE event to a list of userIds simultaneously.
 * @param {Iterable<string>} userIds
 * @param {string} event
 * @param {object} data
 */
function emitToUsers(userIds, event, data) {
  for (const uid of userIds) {
    emitToUser(uid, event, data);
  }
}

module.exports = {
  addClient,
  removeClient,
  addGrpcClient,
  removeGrpcClient,
  emitToUser,
  emitToUsers,
};
