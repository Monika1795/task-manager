const AppError = require('../utils/AppError');
const HTTP_STATUS = require('../constants/httpStatus');
const userModel = require('../models/user.model');
const refreshTokenModel = require('../models/refreshToken.model');
const { verifyAccessToken } = require('../utils/tokens');

function isSessionActive(session, userId) {
  if (!session) {
    return false;
  }

  if (String(session.user_id) !== String(userId)) {
    return false;
  }

  if (session.revoked_at) {
    return false;
  }

  if (new Date(session.expires_at) <= new Date()) {
    return false;
  }

  return true;
}

/**
 * Requires `Authorization: Bearer <accessToken>`.
 * Verifies JWT, then checks the refresh_tokens session (`sid`) is still active.
 * Sets `req.user` to the public user row and `req.auth` with token claims.
 */
async function authenticate(req, res, next) {
  try {
    const header = req.get('authorization');

    if (!header || !header.startsWith('Bearer ')) {
      return next(
        new AppError('Authentication required', HTTP_STATUS.UNAUTHORIZED)
      );
    }

    const token = header.slice('Bearer '.length).trim();

    if (!token) {
      return next(
        new AppError('Authentication required', HTTP_STATUS.UNAUTHORIZED)
      );
    }

    let claims;

    try {
      claims = verifyAccessToken(token);
    } catch (error) {
      return next(
        new AppError('Invalid or expired access token', HTTP_STATUS.UNAUTHORIZED, {
          cause: error,
        })
      );
    }

    const session = await refreshTokenModel.findById(claims.sessionId);

    if (!isSessionActive(session, claims.userId)) {
      return next(
        new AppError('Invalid or expired access token', HTTP_STATUS.UNAUTHORIZED)
      );
    }

    const user = await userModel.findById(claims.userId);

    if (!user || !user.is_active) {
      return next(
        new AppError('Invalid or expired access token', HTTP_STATUS.UNAUTHORIZED)
      );
    }

    req.user = user;
    req.auth = {
      userId: claims.userId,
      sessionId: claims.sessionId,
      email: claims.email,
    };

    return next();
  } catch (error) {
    return next(
      new AppError('Authentication failed', HTTP_STATUS.INTERNAL_SERVER_ERROR, {
        cause: error,
      })
    );
  }
}

module.exports = authenticate;
