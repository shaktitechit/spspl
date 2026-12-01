/**
 * @fileoverview Shared validation, normalization, and batch-reference-check helpers
 * for Party Geo (Country / State / District / City) bulk upload & bulk delete.
 */
const mongoose = require('mongoose');
const { ApiError } = require('../../utils/ApiError');
const { normalizeGeoName } = require('./partyGeo.resolve');

const DEFAULT_MAX_BULK_ITEMS = 500;

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function extractBulkItems(body, { maxItems = DEFAULT_MAX_BULK_ITEMS, entityLabel = 'items' } = {}) {
  const items = Array.isArray(body) ? body : body && Array.isArray(body.items) ? body.items : null;
  if (!items) {
    throw new ApiError(400, `Payload must be an array of ${entityLabel} (or { items: [...] })`);
  }
  if (items.length === 0) {
    throw new ApiError(400, `At least one ${entityLabel} entry is required`);
  }
  if (items.length > maxItems) {
    throw new ApiError(400, `Bulk upload supports at most ${maxItems} rows per request`);
  }
  return items;
}

function extractBulkDeleteIds(body, { maxItems = DEFAULT_MAX_BULK_ITEMS } = {}) {
  const ids = body && Array.isArray(body.ids) ? body.ids : null;
  if (!ids) {
    throw new ApiError(400, 'ids must be an array of strings');
  }
  if (ids.length > maxItems) {
    throw new ApiError(400, `Bulk delete supports at most ${maxItems} IDs per request`);
  }

  const seen = new Set();
  const validObjectIds = [];
  const validIdStrings = [];
  const invalidIds = [];

  for (const raw of ids) {
    const str = raw != null ? String(raw).trim() : '';
    if (!str || seen.has(str)) continue;
    seen.add(str);
    if (mongoose.Types.ObjectId.isValid(str)) {
      validIdStrings.push(str);
      validObjectIds.push(new mongoose.Types.ObjectId(str));
    } else {
      invalidIds.push(str);
    }
  }

  return { validObjectIds, validIdStrings, invalidIds };
}

function parseActiveFlag(value, defaultValue = true) {
  if (value === undefined || value === null || value === '') return defaultValue;
  if (typeof value === 'boolean') return value;
  const s = String(value).trim().toLowerCase();
  if (['false', '0', 'no', 'n', 'inactive', 'disabled'].includes(s)) return false;
  if (['true', '1', 'yes', 'y', 'active', 'enabled'].includes(s)) return true;
  return defaultValue;
}

function isObjectIdString(value) {
  if (!value) return false;
  const str = String(value).trim();
  return /^[a-fA-F0-9]{24}$/.test(str) && mongoose.Types.ObjectId.isValid(str);
}

/**
 * Batch-count active references pointing to a set of ObjectIds using a single aggregation.
 * Returns Map<stringId, number>.
 */
async function aggregateActiveRefCounts(Model, fieldName, objectIds) {
  const counts = new Map();
  if (!objectIds || objectIds.length === 0) return counts;

  const rows = await Model.aggregate([
    {
      $match: {
        [fieldName]: { $in: objectIds },
        deletedAt: null,
      },
    },
    {
      $group: {
        _id: `$${fieldName}`,
        count: { $sum: 1 },
      },
    },
  ]);

  for (const row of rows) {
    if (row._id) {
      counts.set(String(row._id), row.count);
    }
  }
  return counts;
}

function formatBlockerReason(parts, entityNoun) {
  if (parts.length === 0) return `Referenced by other records`;
  if (parts.length === 1) return `${parts[0]} reference this ${entityNoun}`;
  if (parts.length === 2) return `${parts[0]} and ${parts[1]} reference this ${entityNoun}`;
  return `${parts.slice(0, -1).join(', ')}, and ${parts[parts.length - 1]} reference this ${entityNoun}`;
}

function pluralize(count, singular, plural) {
  return `${count} ${count === 1 ? singular : plural}`;
}

module.exports = {
  DEFAULT_MAX_BULK_ITEMS,
  escapeRegex,
  normalizeGeoName,
  extractBulkItems,
  extractBulkDeleteIds,
  parseActiveFlag,
  isObjectIdString,
  aggregateActiveRefCounts,
  formatBlockerReason,
  pluralize,
};
