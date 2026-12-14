const bcrypt = require('bcrypt');
const { pool } = require('../config/db');
const userModel = require('../models/user.model');
const refreshTokenModel = require('../models/refreshToken.model');
const HTTP_STATUS = require('../constants/httpStatus');
const AppError = require('../utils/AppError');
const {
  hashToken,
  signAccessToken,
  createRefreshToken,
  verifyRefreshTokenShape,
  refreshExpiresAt,
} = require('../utils/tokens');

const INVALID_CREDENTIALS = 'Invalid email or password';
const INVALID_REFRESH = 'Invalid or expired refresh token';

function clientMeta(req) {
  const forwarded = req.get('x-forwarded-for');
  const ipAddress = forwarded
    ? forwarded.split(',')[0].trim()
    : req.ip || null;
  const userAgent = req.get('user-agent') || null;

  return {
    ipAddress: ipAddress ? String(ipAddress).slice(0, 45) : null,
    userAgent: userAgent ? String(userAgent).slice(0, 512) : null,
  };
}

function toPublicUser(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    is_active: row.is_active,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

async function issueSession(user, req, { client = pool, familyId = null } = {}) {
  const rawRefreshToken = createRefreshToken();
  const tokenHash = hashToken(rawRefreshToken);
  const expiresAt = refreshExpiresAt();
  const meta = clientMeta(req);

  const session = await refreshTokenModel.create(
    {
      userId: user.id,
      tokenHash,
      expiresAt,
      userAgent: meta.userAgent,
      ipAddress: meta.ipAddress,
      familyId,
    },
    client
  );

  const accessToken = signAccessToken({
    userId: user.id,
    email: user.email,
    sessionId: session.id,
  });

  return {
    accessToken,
    refreshToken: rawRefreshToken,
    expiresAt: session.expires_at,
    sessionId: session.id,
  };
}

async function login(req, res, next) {
  try {
    const { email, password } = req.validated;

    const user = await userModel.findByEmailForAuth(email);

    // Same message for missing user / bad password / inactive — no account enumeration
    if (!user || !user.is_active) {
      return next(new AppError(INVALID_CREDENTIALS, HTTP_STATUS.UNAUTHORIZED));
    }

    const passwordMatches = await bcrypt.compare(password, user.password_hash);

    if (!passwordMatches) {
      return next(new AppError(INVALID_CREDENTIALS, HTTP_STATUS.UNAUTHORIZED));
    }

    const tokens = await issueSession(user, req);

    return res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Logged in successfully',
      data: {
        user: toPublicUser(user),
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        refreshTokenExpiresAt: tokens.expiresAt,
      },
    });
  } catch (error) {
    return next(
      new AppError('Failed to log in', HTTP_STATUS.INTERNAL_SERVER_ERROR, {
        cause: error,
      })
    );
  }
}

async function refresh(req, res, next) {
  const client = await pool.connect();

  try {
    const { refreshToken } = req.validated;

    if (!verifyRefreshTokenShape(refreshToken)) {
      return next(new AppError(INVALID_REFRESH, HTTP_STATUS.UNAUTHORIZED));
    }

    const tokenHash = hashToken(refreshToken);

    await client.query('BEGIN');

    const session = await refreshTokenModel.findByTokenHash(tokenHash, client);

    if (!session) {
      await client.query('ROLLBACK');
      return next(new AppError(INVALID_REFRESH, HTTP_STATUS.UNAUTHORIZED));
    }

    // Reuse of an already-rotated token → possible theft → kill all sessions
    if (session.revoked_at && session.replaced_by_id) {
      await refreshTokenModel.revokeAllForUser(session.user_id, client);
      await client.query('COMMIT');
      return next(
        new AppError(
          'Refresh token reuse detected. All sessions have been revoked',
          HTTP_STATUS.UNAUTHORIZED
        )
      );
    }

    if (session.revoked_at || new Date(session.expires_at) <= new Date()) {
      await client.query('ROLLBACK');
      return next(new AppError(INVALID_REFRESH, HTTP_STATUS.UNAUTHORIZED));
    }

    const user = await userModel.findById(session.user_id);

    if (!user || !user.is_active) {
      await refreshTokenModel.revokeById(session.id, {}, client);
      await client.query('COMMIT');
      return next(new AppError(INVALID_REFRESH, HTTP_STATUS.UNAUTHORIZED));
    }

    // Same family_id keeps rotated tokens on one device/login chain
    const tokens = await issueSession(user, req, {
      client,
      familyId: session.family_id,
    });

    await refreshTokenModel.revokeById(
      session.id,
      { replacedById: tokens.sessionId },
      client
    );

    await client.query('COMMIT');

    return res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Tokens refreshed successfully',
      data: {
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        refreshTokenExpiresAt: tokens.expiresAt,
      },
    });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    return next(
      new AppError('Failed to refresh tokens', HTTP_STATUS.INTERNAL_SERVER_ERROR, {
        cause: error,
      })
    );
  } finally {
    client.release();
  }
}

async function logout(req, res, next) {
  try {
    // userId = JWT sub, sessionId = JWT sid (set by authenticate middleware)
    const { userId, sessionId } = req.auth;

    const session = await refreshTokenModel.findById(sessionId);

    if (!session || String(session.user_id) !== String(userId)) {
      return next(
        new AppError('Invalid or expired access token', HTTP_STATUS.UNAUTHORIZED)
      );
    }

    // Revoke this device/login family only (rotated refresh rows share family_id)
    await refreshTokenModel.revokeActiveByFamilyId(session.family_id);

    return res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Logged out successfully',
      data: null,
    });
  } catch (error) {
    return next(
      new AppError('Failed to log out', HTTP_STATUS.INTERNAL_SERVER_ERROR, {
        cause: error,
      })
    );
  }
}

async function getCurrentUser(req, res, next) {
  try {
    return res.status(HTTP_STATUS.OK).json({
      success: true,
      message: 'Current user fetched successfully',
      data: { user: req.user },
    });
  } catch (error) {
    return next(
      new AppError(
        'Failed to fetch current user',
        HTTP_STATUS.INTERNAL_SERVER_ERROR,
        { cause: error }
      )
    );
  }
}

module.exports = {
  login,
  refresh,
  logout,
  getCurrentUser,
};
