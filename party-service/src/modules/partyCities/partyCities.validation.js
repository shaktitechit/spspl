/**
 * @fileoverview PartyCities: request body guards.
 */
const { ApiError } = require('../../utils/ApiError');

const VALID_LOCALITY_TYPES = new Set(['city', 'town', 'other']);

function assertCreate(body) {
  if (!body || typeof body !== 'object') throw new ApiError(400, 'JSON body required');
  const name = body.name != null ? String(body.name).trim() : '';
  if (!name) throw new ApiError(400, 'name is required');
  const state = body.state != null ? String(body.state).trim() : '';
  const district = body.district != null ? String(body.district).trim() : '';
  if (!state && !district) {
    throw new ApiError(400, 'state or district is required');
  }
  if (body.locality_type != null && body.locality_type !== '' && !VALID_LOCALITY_TYPES.has(String(body.locality_type))) {
    throw new ApiError(400, 'Invalid locality_type (expected city, town, or other)');
  }
}

function assertUpdate(body) {
  if (!body || typeof body !== 'object') throw new ApiError(400, 'JSON body required');
  if (body.locality_type != null && body.locality_type !== '' && !VALID_LOCALITY_TYPES.has(String(body.locality_type))) {
    throw new ApiError(400, 'Invalid locality_type (expected city, town, or other)');
  }
}

module.exports = { assertCreate, assertUpdate, VALID_LOCALITY_TYPES };
