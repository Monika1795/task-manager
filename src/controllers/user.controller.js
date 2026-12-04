const userModel = require('../models/user.model');
const HTTP_STATUS = require('../constants/httpStatus');
const AppError = require('../utils/AppError');

async function listUsers(req, res, next) {
  try {
    const { page, limit, search, isActive } = req.validated;

    const { users, total } = await userModel.findAll({
      page,
      limit,
      search,
      isActive,
    });

    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Users fetched successfully',
      data: {
        users,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      },
    });
  } catch (error) {
    // Log the real cause, but do not leak database details to the client
    console.error('listUsers failed:', error);
    next(new AppError('Failed to fetch users', HTTP_STATUS.INTERNAL_SERVER_ERROR));
  }
}

module.exports = {
  listUsers,
};
