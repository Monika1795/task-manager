const { env } = require('../config/env');
const HTTP_STATUS = require('../constants/httpStatus');

function errorHandler(err, req, res, next) {
  const statusCode = err.statusCode || HTTP_STATUS.INTERNAL_SERVER_ERROR;

  const response = {
    success: false,
    message: err.message || 'Internal Server Error',
  };

  if (env.nodeEnv === 'development') {
    response.stack = err.stack;
  }

  res.status(statusCode).json(response);
}

module.exports = errorHandler;
