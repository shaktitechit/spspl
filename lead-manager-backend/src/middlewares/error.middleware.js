/**
 * @fileoverview Express global error handling middleware.
 * @module middlewares/error.middleware
 */
function errorMiddleware(err, req, res, next) {
  // Handle malformed JSON payloads from express.json() cleanly as 400
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({
      success: false,
      code: 'INVALID_JSON',
      message: 'Malformed JSON in request body',
      ...(req.requestId ? { request_id: req.requestId } : {}),
    });
  }

  const statusCode = err.statusCode || err.status || 500;
  const message = err.message || 'Internal Server Error';

  if (statusCode >= 500) {
    console.error('[ERROR]', err);
  }

  res.status(statusCode).json({
    success: false,
    ...(err.code ? { code: err.code } : {}),
    message,
    ...(req.requestId ? { request_id: req.requestId } : {}),
    ...(err.details ? { details: err.details } : {}),
  });
}

module.exports = { errorMiddleware };
