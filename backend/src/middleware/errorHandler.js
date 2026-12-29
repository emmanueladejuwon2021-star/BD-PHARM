const multer = require('multer');

function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }
  if (err instanceof multer.MulterError) {
    const message =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'Uploaded file exceeds the maximum allowed size.'
        : `File upload error: ${err.message}`;
    return res.status(400).json({
      success: false,
      message,
      errors: null
    });
  }

  let statusCode = err.statusCode || err.status || (res.statusCode >= 400 ? res.statusCode : 500);
  let message = err.message || 'Internal Server Error';

  const errCode = String(err.code || '').toUpperCase();
  const errMsg = String(err.message || '');

  if (err.type === 'entity.too.large' || statusCode === 413) {
    statusCode = 413;
    message = 'Uploaded file or request payload is too large. Please keep images/documents under 3 MB.';
  } else if (err.type === 'entity.parse.failed' || (err instanceof SyntaxError && statusCode === 400 && 'body' in err)) {
    statusCode = 400;
    message = 'Invalid JSON payload sent in request.';
  } else if (err.name === 'CastError') {
    statusCode = 400;
    message = 'Invalid resource identifier.';
  } else if (err.name === 'ValidationError') {
    statusCode = 400;
  } else if (
    err.name === 'JsonWebTokenError' ||
    err.name === 'TokenExpiredError' ||
    err.name === 'NotBeforeError'
  ) {
    statusCode = 401;
    message = err.name === 'TokenExpiredError'
      ? 'Your session has expired. Please sign in again.'
      : 'Invalid authentication token. Please sign in again.';
  } else if (
    /UNIQUE constraint failed/i.test(errMsg) ||
    err.code === 11000 ||
    (errCode.includes('SQLITE_CONSTRAINT') && !/FOREIGN KEY|NOT NULL|CHECK/i.test(errMsg))
  ) {
    statusCode = 409;
    message = 'A record with these unique details already exists. Please check your input or sign in instead.';
  } else if (errCode.includes('SQLITE_CONSTRAINT')) {
    statusCode = 400;
    message = 'Request violated a database data rule. Please check your input.';
  } else if (
    errCode.includes('SQLITE_BUSY') ||
    errCode.includes('SQLITE_LOCKED') ||
    /database is locked|connection reset|ECONNRESET|ETIMEDOUT/i.test(errMsg)
  ) {
    statusCode = 503;
    message = 'Database is temporarily busy. Please try again in a moment.';
  }

  const isProd = process.env.NODE_ENV === 'production';
  if (statusCode >= 500) {
    console.error('[API Error]', req.method, req.originalUrl, err.name || 'Error', err.code || '', err.message, err.stack);
  }
  if (isProd && statusCode >= 500 && statusCode !== 503) {
    message = 'Internal Server Error';
  }

  const response = {
    success: false,
    message,
    errors: isProd && statusCode >= 500 ? null : err.errors || null
  };

  if (!isProd && err.stack) {
    response.stack = err.stack;
  }

  return res.status(statusCode).json(response);
}

function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`
  });
}

module.exports = {
  errorHandler,
  notFoundHandler
};
