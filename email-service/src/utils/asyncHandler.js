/**
 * @fileoverview Async route wrapper.
 * @module utils/asyncHandler
 */
module.exports =
  (fn) =>
  (req, res, next) =>
    Promise.resolve(fn(req, res, next)).catch(next);
