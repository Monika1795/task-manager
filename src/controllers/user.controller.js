const bcrypt = require('bcrypt');
const userModel = require('../models/user.model');
const HTTP_STATUS = require('../constants/httpStatus');
const AppError = require('../utils/AppError');

// Same cost as scripts/seed.dev.js
const BCRYPT_SALT_ROUNDS = 10;

// PostgreSQL error code for a unique constraint violation
const PG_UNIQUE_VIOLATION = '23505';

async function createUser(req, res, next) {
  try {
    const { name, email, password } = req.validated.fields;

    const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);

    const user = await userModel.create({ name, email, passwordHash });

    res.location(`/api/v1/users/${user.id}`);

    return res.status(HTTP_STATUS.CREATED).json({
      success: true,
      message: 'User created successfully',
      data: { user },
    });
  } catch (error) {
    // The UNIQUE constraint decides, so concurrent requests are safe too
    if (
      error.code === PG_UNIQUE_VIOLATION &&
      error.constraint === 'users_email_key'
    ) {
      return next(new AppError('Email already in use', HTTP_STATUS.CONFLICT));
    }

    return next(
      new AppError('Failed to create user', HTTP_STATUS.INTERNAL_SERVER_ERROR, {
        cause: error,
      })
    );
  }
}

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
    // Client gets a generic message; `cause` keeps the real error in server logs
    next(
      new AppError('Failed to fetch users', HTTP_STATUS.INTERNAL_SERVER_ERROR, {
        cause: error,
      })
    );
  }
}

async function getUserById(req, res, next) {
  try {
    const { id } = req.validated;

    const user = await userModel.findById(id);

    if (!user) {
      return next(new AppError('User not found', HTTP_STATUS.NOT_FOUND));
    }

    return res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'User fetched successfully',
      data: { user },
    });
  } catch (error) {
    return next(
      new AppError('Failed to fetch user', HTTP_STATUS.INTERNAL_SERVER_ERROR, {
        cause: error,
      })
    );
  }
}

async function updateUser(req, res, next) {
  try {
    const { id, fields } = req.validated;

    const user = await userModel.updateById(id, fields);

    if (!user) {
      return next(new AppError('User not found', HTTP_STATUS.NOT_FOUND));
    }

    return res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'User updated successfully',
      data: { user },
    });
  } catch (error) {
    // The UNIQUE constraint is the source of truth (also safe for concurrent requests)
    if (
      error.code === PG_UNIQUE_VIOLATION &&
      error.constraint === 'users_email_key'
    ) {
      return next(new AppError('Email already in use', HTTP_STATUS.CONFLICT));
    }

    return next(
      new AppError('Failed to update user', HTTP_STATUS.INTERNAL_SERVER_ERROR, {
        cause: error,
      })
    );
  }
}

async function deleteUser(req, res, next) {
  try {
    const { id } = req.validated;

    const user = await userModel.deactivateById(id);

    if (!user) {
      return next(new AppError('User not found', HTTP_STATUS.NOT_FOUND));
    }

    return res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'User deactivated successfully',
      data: { user },
    });
  } catch (error) {
    return next(
      new AppError(
        'Failed to deactivate user',
        HTTP_STATUS.INTERNAL_SERVER_ERROR,
        { cause: error }
      )
    );
  }
}

module.exports = {
  createUser,
  listUsers,
  getUserById,
  updateUser,
  deleteUser,
};
