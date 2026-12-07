const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { env } = require('../config/env');

/**
 * Parses durations like "15m", "7d", "3600s" into milliseconds.
 * Used to compute refresh_tokens.expires_at in the database.
 */
function durationToMs(duration) {
  const match = /^(\d+)([smhd])$/.exec(String(duration).trim());

  if (!match) {
    throw new Error(
      `Invalid duration "${duration}". Use formats like 15m, 7d, 3600s`
    );
  }

  const amount = Number(match[1]);
  const unit = match[2];
  const multipliers = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };

  return amount * multipliers[unit];
}

function hashToken(rawToken) {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

/**
 * Short-lived access JWT. `sid` is the refresh_tokens.id for this session.
 */
function signAccessToken({ userId, email, sessionId }) {
  return jwt.sign(
    {
      email,
      sid: String(sessionId),
      typ: 'access',
    },
    env.jwt.accessSecret,
    {
      subject: String(userId),
      expiresIn: env.jwt.accessExpiresIn,
    }
  );
}

/**
 * Opaque refresh token (not a JWT). Caller stores hashToken(raw) in DB.
 * HMAC with refresh secret so tokens from other envs cannot be replayed if DB leaked alone.
 */
function createRefreshToken() {
  const random = crypto.randomBytes(48).toString('base64url');
  const signature = crypto
    .createHmac('sha256', env.jwt.refreshSecret)
    .update(random)
    .digest('base64url');

  return `${random}.${signature}`;
}

function verifyRefreshTokenShape(rawToken) {
  if (typeof rawToken !== 'string') {
    return false;
  }

  const [random, signature] = rawToken.split('.');

  if (!random || !signature) {
    return false;
  }

  const expected = crypto
    .createHmac('sha256', env.jwt.refreshSecret)
    .update(random)
    .digest('base64url');

  const expectedBuf = Buffer.from(expected);
  const signatureBuf = Buffer.from(signature);

  if (expectedBuf.length !== signatureBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, signatureBuf);
}

function verifyAccessToken(token) {
  const payload = jwt.verify(token, env.jwt.accessSecret);

  if (payload.typ !== 'access' || !payload.sub || !payload.sid) {
    const error = new Error('Invalid access token payload');
    error.name = 'JsonWebTokenError';
    throw error;
  }

  return {
    userId: String(payload.sub),
    email: payload.email,
    sessionId: String(payload.sid),
  };
}

function refreshExpiresAt() {
  return new Date(Date.now() + durationToMs(env.jwt.refreshExpiresIn));
}

module.exports = {
  hashToken,
  signAccessToken,
  createRefreshToken,
  verifyRefreshTokenShape,
  verifyAccessToken,
  refreshExpiresAt,
  durationToMs,
};
