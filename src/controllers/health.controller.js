const { pool } = require('../config/db');
const HTTP_STATUS = require('../constants/httpStatus');

async function getHealth(req, res, next) {
  try {
    await pool.query('SELECT 1');

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Server is healthy',
      data: {
        status: 'ok',
        uptime: process.uptime(),
        timestamp: new Date().toISOString(),
        database: 'connected',
      },
    });
  } catch (error) {
    error.statusCode = HTTP_STATUS.INTERNAL_SERVER_ERROR;
    error.message = 'Database connection failed';
    next(error);
  }
}

module.exports = {
  getHealth,
};
