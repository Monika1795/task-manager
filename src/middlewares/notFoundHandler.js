const HTTP_STATUS = require('../constants/httpStatus');
const AppError = require('../utils/AppError');

function notFoundHandler(req, res, next) {
  // Path only: the query string may contain secrets (tokens, etc.)
  const path = req.originalUrl.split('?')[0];

  next(
    new AppError(`Route not found: ${req.method} ${path}`, HTTP_STATUS.NOT_FOUND)
  );
}

module.exports = notFoundHandler;
