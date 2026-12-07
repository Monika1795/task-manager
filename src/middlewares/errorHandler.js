const http = require('http');
const { env } = require('../config/env');
const HTTP_STATUS = require('../constants/httpStatus');
const AppError = require('../utils/AppError');

const GENERIC_SERVER_MESSAGE = 'Internal Server Error';

// Safe messages for known errors coming from Express / body-parser
const CLIENT_ERROR_MESSAGES = {
  'entity.parse.failed': 'Invalid JSON in request body',
  'entity.too.large': 'Request body too large',
  'encoding.unsupported': 'Unsupported content encoding',
  'charset.unsupported': 'Unsupported charset',
  'request.aborted': 'Request aborted',
};

function isHttpErrorStatus(code, min, max) {
  return Number.isInteger(code) && code >= min && code <= max;
}

function isDevelopment() {
  return env.nodeEnv === 'development';
}

/**
 * Decides what the client is allowed to see.
 * - AppError: its own status and message (operational error).
 * - Library error with a 4xx status (bad JSON, bad URL, ...): safe generic message.
 * - Anything else: 500 with a generic message. Real message only in development.
 */
function describeError(error) {
  if (error instanceof AppError) {
    const statusCode = isHttpErrorStatus(error.statusCode, 400, 599)
      ? error.statusCode
      : HTTP_STATUS.INTERNAL_SERVER_ERROR;

    return { statusCode, message: error.message || http.STATUS_CODES[statusCode] };
  }

  // Express/body-parser/router use `statusCode` or `status`
  const libraryStatus = error.statusCode ?? error.status;

  if (isHttpErrorStatus(libraryStatus, 400, 499)) {
    const safeMessage =
      CLIENT_ERROR_MESSAGES[error.type] ||
      (error instanceof URIError ? 'Malformed URL' : null) ||
      http.STATUS_CODES[libraryStatus] ||
      'Bad Request';

    return {
      statusCode: libraryStatus,
      message: isDevelopment() && error.message ? error.message : safeMessage,
    };
  }

  const statusCode = isHttpErrorStatus(libraryStatus, 500, 599)
    ? libraryStatus
    : HTTP_STATUS.INTERNAL_SERVER_ERROR;

  return {
    statusCode,
    message:
      isDevelopment() && error.message
        ? error.message
        : http.STATUS_CODES[statusCode] || GENERIC_SERVER_MESSAGE,
  };
}

/**
 * Server-side log. The full error (stack and cause) is always kept here,
 * even in production. Query strings are not logged (they may hold secrets).
 */
function logError(error, req, statusCode) {
  const route = `${req.method} ${req.originalUrl.split('?')[0]}`;

  if (statusCode >= 500) {
    console.error(`[error] ${route} -> ${statusCode}`, error);
  } else {
    console.warn(`[warn] ${route} -> ${statusCode}: ${error.message}`);
  }
}

function errorHandler(err, req, res, next) {
  // Response already started: let Express close the connection (it logs the error)
  if (res.headersSent) {
    return next(err);
  }

  // Anything can be thrown or passed to next(); make sure we have an Error
  const error =
    err instanceof Error
      ? err
      : new Error(typeof err === 'string' ? err : 'Non-error value thrown');

  const { statusCode, message } = describeError(error);

  logError(error, req, statusCode);

  const response = {
    success: false,
    message,
  };

  // Stack traces are for development only
  if (isDevelopment()) {
    response.stack = error.stack;
  }

  return res.status(statusCode).json(response);
}

module.exports = errorHandler;
