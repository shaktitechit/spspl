/**
 * @fileoverview Parties: request validation.
 * @module modules/parties/party.validation
 */
const mongoose = require('mongoose');
const { ApiError } = require('../../utils/ApiError');

const PARTY_TYPES = new Set(['customer', 'supplier', 'both', 'leads', 'lead', 'quotation', 'quotations', 'visits', 'visit']);
const BULK_ASSIGN_MODES = new Set(['replace', 'add', 'remove']);

function normalizeAssignedUsers(raw) {
  if (raw == null) return [];
  if (!Array.isArray(raw)) {
    throw new ApiError(400, 'assigned_users must be an array of user IDs');
  }
  const seen = new Set();
  const out = [];
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    const id = item && typeof item === 'object' ? (item._id || item.id) : item;
    const str = id != null ? String(id).trim() : '';
    if (!str || !mongoose.Types.ObjectId.isValid(str)) {
      throw new ApiError(400, `Invalid user ID at assigned_users[${i}]`);
    }
    if (!seen.has(str)) {
      seen.add(str);
      out.push(str);
    }
  }
  return out;
}

function assertBulkAssign(body) {
  if (!body || typeof body !== 'object') throw new ApiError(400, 'JSON body required');
  if (!Array.isArray(body.partyIds) || body.partyIds.length === 0) {
    throw new ApiError(400, 'partyIds must be a non-empty array of party IDs');
  }
  for (let i = 0; i < body.partyIds.length; i++) {
    const id = String(body.partyIds[i] || '').trim();
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new ApiError(400, `Invalid party ID at partyIds[${i}]`);
    }
  }
  normalizeAssignedUsers(body.assigned_users ?? []);
  const mode = body.mode || 'replace';
  if (!BULK_ASSIGN_MODES.has(mode)) {
    throw new ApiError(400, 'mode must be one of: replace, add, remove');
  }
}

function hasContactPhone(body) {
  if (body.mobile && typeof body.mobile === 'string' && body.mobile.trim()) return true;
  if (!Array.isArray(body.contacts)) return false;
  return body.contacts.some(
    (c) => c && typeof c === 'object' && typeof c.phone === 'string' && c.phone.trim()
  );
}

function assertCreate(body) {
  if (!body || typeof body !== 'object') throw new ApiError(400, 'JSON body required');
  if (!body.party_name || typeof body.party_name !== 'string' || !body.party_name.trim()) {
    throw new ApiError(400, 'party_name is required');
  }
  if (!hasContactPhone(body)) {
    throw new ApiError(400, 'At least one contact phone number is required');
  }
  if (body.party_type != null && !PARTY_TYPES.has(body.party_type)) {
    throw new ApiError(400, 'Invalid party_type');
  }
  if (body.assigned_users !== undefined) {
    normalizeAssignedUsers(body.assigned_users);
  }
}

module.exports = { assertCreate, normalizeAssignedUsers, assertBulkAssign, PARTY_TYPES };
