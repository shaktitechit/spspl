/**
 * @fileoverview ProductCategories: request body guards.
 * @module modules/productCategories/productCategory.validation
 */
const { ApiError } = require('../../utils/ApiError');

const SALES_LIST_VALUES = new Set(['yes', 'no']);

function assertCreate(body) {
  if (!body || typeof body !== 'object') throw new ApiError(400, 'JSON body required');

  const name = body.name != null ? String(body.name).trim() : '';
  if (!name) throw new ApiError(400, 'name is required');

  if (
    body.is_included_in_sales_list !== undefined &&
    !SALES_LIST_VALUES.has(String(body.is_included_in_sales_list).trim().toLowerCase())
  ) {
    throw new ApiError(400, 'is_included_in_sales_list must be "yes" or "no"');
  }
}

function assertUpdate(body) {
  if (!body || typeof body !== 'object') throw new ApiError(400, 'JSON body required');

  if (
    body.is_included_in_sales_list !== undefined &&
    !SALES_LIST_VALUES.has(String(body.is_included_in_sales_list).trim().toLowerCase())
  ) {
    throw new ApiError(400, 'is_included_in_sales_list must be "yes" or "no"');
  }
}

module.exports = { assertCreate, assertUpdate };
