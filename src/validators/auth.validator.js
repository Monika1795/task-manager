const AppError = require('../utils/AppError');
const HTTP_STATUS = require('../constants/httpStatus');

const MAX_EMAIL_LENGTH = 255;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_BYTES = 1;
const MAX_PASSWORD_BYTES = 72;

function badRequest(message) {
  return new AppError(message, HTTP_STATUS.BAD_REQUEST);
}

function requireJsonObject(body) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    return badRequest('Request body must be a JSON object');
  }

  return null;
}

function parseEmail(raw) {
  const email = typeof raw === 'string' ? raw.trim().toLowerCase() : '';

  if (
    email.length < 1 ||
    email.length > MAX_EMAIL_LENGTH ||
    !EMAIL_PATTERN.test(email)
  ) {
    return {
      error: badRequest(
        `Invalid field "email": must be a valid email address of at most ${MAX_EMAIL_LENGTH} characters`
      ),
    };
  }

  return { value: email };
}

/**
 * Login: email + password required. Unknown fields rejected.
 * Password is not trimmed (spaces may be intentional).
 */
function validateLoginBody(req, res, next) {
  const bodyError = requireJsonObject(req.body);
  if (bodyError) {
    return next(bodyError);
  }

  const body = req.body;
  const keys = Object.keys(body);
  const allowed = ['email', 'password'];
  const unknownKeys = keys.filter((key) => !allowed.includes(key));

  if (unknownKeys.length > 0) {
    return next(
      badRequest(
        `Unknown field(s): ${unknownKeys.join(', ')}. Only "email" and "password" are allowed`
      )
    );
  }

  const missing = allowed.filter((key) => body[key] === undefined);
  if (missing.length > 0) {
    return next(
      badRequest(`Missing required field(s): ${missing.join(', ')}`)
    );
  }

  const email = parseEmail(body.email);
  if (email.error) {
    return next(email.error);
  }

  const passwordBytes =
    typeof body.password === 'string'
      ? Buffer.byteLength(body.password, 'utf8')
      : 0;

  if (
    typeof body.password !== 'string' ||
    passwordBytes < MIN_PASSWORD_BYTES ||
    passwordBytes > MAX_PASSWORD_BYTES
  ) {
    return next(
      badRequest(
        `Invalid field "password": must be a string between ${MIN_PASSWORD_BYTES} and ${MAX_PASSWORD_BYTES} bytes`
      )
    );
  }

  req.validated = {
    email: email.value,
    password: body.password,
  };

  return next();
}

/**
 * Refresh: refreshToken required.
 */
function validateRefreshTokenBody(req, res, next) {
  const bodyError = requireJsonObject(req.body);
  if (bodyError) {
    return next(bodyError);
  }

  const body = req.body;
  const keys = Object.keys(body);
  const allowed = ['refreshToken'];
  const unknownKeys = keys.filter((key) => !allowed.includes(key));

  if (unknownKeys.length > 0) {
    return next(
      badRequest(
        `Unknown field(s): ${unknownKeys.join(', ')}. Only "refreshToken" is allowed`
      )
    );
  }

  if (body.refreshToken === undefined) {
    return next(badRequest('Missing required field(s): refreshToken'));
  }

  if (typeof body.refreshToken !== 'string' || body.refreshToken.length < 1) {
    return next(
      badRequest('Invalid field "refreshToken": must be a non-empty string')
    );
  }

  req.validated = {
    refreshToken: body.refreshToken,
  };

  return next();
}

module.exports = {
  validateLoginBody,
  validateRefreshTokenBody,
};
