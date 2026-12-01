function errorMiddleware(err, req, res, next) {
  if (err && (err.code === 11000 || err.code === 11001)) {
    const keys = err.keyValue ? Object.keys(err.keyValue).join(', ') : 'record';
    return res.status(409).json({
      success: false,
      message: `Duplicate value for ${keys}: record already exists`,
      details: err.keyValue || null,
    });
  }

  const statusCode = err.statusCode || 500;
  const message = err.message || 'Internal Server Error';
  return res.status(statusCode).json({
    success: false,
    message,
    details: err.details || null,
  });
}

module.exports = { errorMiddleware };
