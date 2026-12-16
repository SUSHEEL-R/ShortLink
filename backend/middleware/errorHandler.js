/**
 * Handle unmatched routes with a consistent JSON 404 response.
 */
function notFoundHandler(req, res) {
  return res.status(404).json({
    success: false,
    error: `Resource not found: ${req.originalUrl}`
  });
}

/**
 * Centralized Express error handler.
 */
function errorHandler(err, req, res, _next) {
  if (err.name === 'CastError') {
    return res.status(400).json({
      success: false,
      error: 'Invalid URL ID format.'
    });
  }

  if (err.code === 11000) {
    return res.status(409).json({
      success: false,
      error: 'Duplicate short code conflict. Please try again.'
    });
  }

  if (err.name === 'ValidationError') {
    const messages = Object.values(err.errors || {}).map((e) => e.message);
    return res.status(400).json({
      success: false,
      error: messages.join(', ') || 'Validation error.'
    });
  }

  const statusCode = err.statusCode || 500;
  const response = {
    success: false,
    error: statusCode >= 500 ? 'Internal server error.' : err.message
  };

  if (process.env.NODE_ENV !== 'production' && statusCode >= 500) {
    console.error(err);
  }

  return res.status(statusCode).json(response);
}

module.exports = { notFoundHandler, errorHandler };
