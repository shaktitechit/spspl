/**
 * @fileoverview Orders: request body/query validation guards.
 * @module modules/orders/order.validation
 */
const mongoose = require('mongoose');
const { ApiError } = require('../../utils/ApiError');
const { ORDER_STATUS_VALUES } = require('../../constants/orderStatus');

function assertTransition(body) {
  if (!body || typeof body !== 'object') throw new ApiError(400, 'JSON body required');
  if (!body.next_status) throw new ApiError(400, 'next_status is required');
  if (!ORDER_STATUS_VALUES.includes(body.next_status)) {
    throw new ApiError(400, `Invalid next_status`);
  }
}

function assertRollback(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new ApiError(400, 'JSON body required');
  }
  const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
  if (!reason) {
    throw new ApiError(400, 'Rollback reason is required');
  }
  if (reason.length > 500) {
    throw new ApiError(400, 'Rollback reason must be 500 characters or fewer');
  }
  if (body.target_status !== undefined && body.target_status !== null && body.target_status !== '') {
    if (!ORDER_STATUS_VALUES.includes(body.target_status)) {
      throw new ApiError(400, 'Invalid target_status');
    }
  }
}

function assertBulkSalesTransfer(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new ApiError(400, 'JSON body required');
  }

  const fromId = String(body.from_user_id || '').trim();
  const toId = String(body.to_user_id || '').trim();

  if (!fromId || !mongoose.Types.ObjectId.isValid(fromId)) {
    throw new ApiError(400, 'Valid from_user_id is required');
  }
  if (!toId || !mongoose.Types.ObjectId.isValid(toId)) {
    throw new ApiError(400, 'Valid to_user_id is required');
  }
  if (fromId === toId) {
    throw new ApiError(400, 'Source and target sales reps must be different');
  }

  const scope = body.scope === undefined ? 'all' : String(body.scope).trim();
  if (scope !== 'all' && scope !== 'selected') {
    throw new ApiError(400, 'scope must be "all" or "selected"');
  }

  if (scope === 'selected') {
    if (!Array.isArray(body.order_ids) || body.order_ids.length === 0) {
      throw new ApiError(400, 'order_ids must be a non-empty array when scope is "selected"');
    }
    for (const id of body.order_ids) {
      if (!id || !mongoose.Types.ObjectId.isValid(String(id))) {
        throw new ApiError(400, `Invalid order_id "${id}"`);
      }
    }
  }

  const booleanFlags = [
    'include_closed_delivered',
    'include_cancelled',
    'include_on_hold',
    'include_drafts',
    'transfer_created_by',
    'transfer_unbilled',
  ];
  for (const key of booleanFlags) {
    if (body[key] !== undefined && typeof body[key] !== 'boolean') {
      throw new ApiError(400, `${key} must be a boolean`);
    }
  }

  if (body.remarks != null && typeof body.remarks !== 'string') {
    throw new ApiError(400, 'remarks must be a string');
  }
  if (typeof body.remarks === 'string' && body.remarks.trim().length > 500) {
    throw new ApiError(400, 'remarks must be 500 characters or fewer');
  }
}

module.exports = { assertTransition, assertRollback, assertBulkSalesTransfer };
