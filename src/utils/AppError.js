/**
 * Error with an HTTP status code.
 * `errorHandler` reads `statusCode` and `message` from it.
 */
class AppError extends Error {
  constructor(message, statusCode) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
  }
}

module.exports = AppError;
