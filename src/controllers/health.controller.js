const { pool } = require('../config/db');
const HTTP_STATUS = require('../constants/httpStatus');
const AppError = require('../utils/AppError');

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
    // Same client message as before; `cause` keeps the real DB error in server logs
    next(
      new AppError(
        'Database connection failed',
        HTTP_STATUS.INTERNAL_SERVER_ERROR,
        { cause: error }
      )
    );
  }
}

module.exports = {
  getHealth,
};
