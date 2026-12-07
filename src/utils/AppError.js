const HTTP_STATUS = require('../constants/httpStatus');

/**
 * Operational error: an expected problem we can describe to the client
 * (validation failed, not found, conflict, ...).
 *
 * `errorHandler` sends `message` and `statusCode` to the client as they are,
 * so never put internal details (SQL, stack, credentials) in `message`.
 *
 * Pass the original error as `cause` to keep it in server-side logs:
 *   new AppError('Failed to fetch users', 500, { cause: error })
 */
class AppError extends Error {
  constructor(message, statusCode = HTTP_STATUS.INTERNAL_SERVER_ERROR, options = {}) {
    super(message, options.cause !== undefined ? { cause: options.cause } : undefined);

    this.name = 'AppError';
    // Only real HTTP error codes (400-599); anything else becomes 500
    this.statusCode =
      Number.isInteger(statusCode) && statusCode >= 400 && statusCode <= 599
        ? statusCode
        : HTTP_STATUS.INTERNAL_SERVER_ERROR;
    this.isOperational = true;

    Error.captureStackTrace(this, this.constructor);
  }
}

module.exports = AppError;
