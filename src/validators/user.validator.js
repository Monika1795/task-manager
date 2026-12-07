const AppError = require('../utils/AppError');
const HTTP_STATUS = require('../constants/httpStatus');

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 100;
const MAX_SEARCH_LENGTH = 100;

function badRequest(message) {
  return new AppError(message, HTTP_STATUS.BAD_REQUEST);
}

/**
 * Parses an optional positive-integer query param.
 * Returns `{ value }` on success or `{ error }` on failure.
 */
function parseIntParam(name, raw, { defaultValue, min, max, rule }) {
  if (raw === undefined) {
    return { value: defaultValue };
  }

  // Digits only: rejects "abc", "1.5", "-1", "" and "1e3"
  if (!/^\d+$/.test(raw)) {
    return { error: badRequest(`Invalid query parameter "${name}": ${rule}`) };
  }

  const value = Number(raw);

  if (!Number.isSafeInteger(value) || value < min || value > max) {
    return { error: badRequest(`Invalid query parameter "${name}": ${rule}`) };
  }

  return { value };
}

/**
 * Validates GET /users query params and stores clean values in `req.validated`.
 * (Express 5 `req.query` is read-only, so we do not write back to it.)
 */
function validateListUsersQuery(req, res, next) {
  const raw = {
    page: req.query.page,
    limit: req.query.limit,
    search: req.query.search,
    is_active: req.query.is_active,
  };

  // Repeated params (?page=1&page=2) arrive as arrays
  for (const [name, value] of Object.entries(raw)) {
    if (value !== undefined && typeof value !== 'string') {
      return next(
        badRequest(`Invalid query parameter "${name}": provide it only once`)
      );
    }
  }

  const page = parseIntParam('page', raw.page, {
    defaultValue: DEFAULT_PAGE,
    min: 1,
    max: Number.MAX_SAFE_INTEGER,
    rule: 'must be an integer greater than or equal to 1',
  });
  if (page.error) {
    return next(page.error);
  }

  const limit = parseIntParam('limit', raw.limit, {
    defaultValue: DEFAULT_LIMIT,
    min: 1,
    max: MAX_LIMIT,
    rule: `must be an integer between 1 and ${MAX_LIMIT}`,
  });
  if (limit.error) {
    return next(limit.error);
  }

  let search;
  if (raw.search !== undefined) {
    const trimmed = raw.search.trim();

    if (trimmed.length > MAX_SEARCH_LENGTH) {
      return next(
        badRequest(
          `Invalid query parameter "search": must be at most ${MAX_SEARCH_LENGTH} characters`
        )
      );
    }

    // Blank search means "no search filter"
    search = trimmed.length > 0 ? trimmed : undefined;
  }

  let isActive;
  if (raw.is_active !== undefined) {
    if (raw.is_active === 'true') {
      isActive = true;
    } else if (raw.is_active === 'false') {
      isActive = false;
    } else {
      return next(
        badRequest(
          'Invalid query parameter "is_active": must be "true" or "false"'
        )
      );
    }
  }

  req.validated = {
    page: page.value,
    limit: limit.value,
    search,
    isActive,
  };

  return next();
}

// BIGINT max in PostgreSQL. Compared with BigInt so big ids never lose precision.
const MAX_BIGINT = 9223372036854775807n;
const ID_PATTERN = /^[1-9]\d{0,18}$/;

/**
 * Validates the `:id` path param (positive BIGINT) and stores it in
 * `req.validated.id` as a string. Never convert it with Number().
 */
function validateUserIdParam(req, res, next) {
  const { id } = req.params;

  if (!ID_PATTERN.test(id) || BigInt(id) > MAX_BIGINT) {
    return next(
      badRequest(
        'Invalid path parameter "id": must be a positive integer within BIGINT range'
      )
    );
  }

  req.validated = { id };

  return next();
}

const MAX_NAME_LENGTH = 100; // users.name is VARCHAR(100)
const MAX_EMAIL_LENGTH = 255; // users.email is VARCHAR(255)
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// bcrypt only reads the first 72 bytes, so a longer password would be silently cut
const MIN_PASSWORD_BYTES = 8;
const MAX_PASSWORD_BYTES = 72;

/**
 * Shared name rule (create and update). Returns `{ value }` or `{ error }`.
 */
function parseName(raw) {
  const name = typeof raw === 'string' ? raw.trim() : '';

  if (name.length < 1 || name.length > MAX_NAME_LENGTH) {
    return {
      error: badRequest(
        `Invalid field "name": must be a string between 1 and ${MAX_NAME_LENGTH} characters`
      ),
    };
  }

  return { value: name };
}

/**
 * Shared email rule (create and update). Returns `{ value }` or `{ error }`.
 * Lowercased because the UNIQUE constraint on email is case-sensitive.
 */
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
 * Password rule (create only). Not trimmed: spaces are part of the password.
 * Length is counted in bytes because bcrypt works on bytes.
 */
function parsePassword(raw) {
  const bytes = typeof raw === 'string' ? Buffer.byteLength(raw, 'utf8') : 0;

  if (bytes < MIN_PASSWORD_BYTES || bytes > MAX_PASSWORD_BYTES) {
    return {
      error: badRequest(
        `Invalid field "password": must be a string between ${MIN_PASSWORD_BYTES} and ${MAX_PASSWORD_BYTES} bytes`
      ),
    };
  }

  return { value: raw };
}

const UPDATABLE_FIELDS = ['name', 'email'];

/**
 * Validates the PATCH body. Only `name` and/or `email` are allowed.
 * Clean values are stored in `req.validated.fields`.
 * Runs after validateUserIdParam, so it keeps `req.validated.id`.
 */
function validateUpdateUserBody(req, res, next) {
  const body = req.body;

  // Express 5 leaves req.body undefined when no JSON body was sent
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    return next(badRequest('Request body must be a JSON object'));
  }

  const keys = Object.keys(body);

  if (keys.length === 0) {
    return next(badRequest('At least one of "name" or "email" is required'));
  }

  // Reject (not ignore) anything else: password_hash, is_active, id, ...
  const unknownKeys = keys.filter((key) => !UPDATABLE_FIELDS.includes(key));
  if (unknownKeys.length > 0) {
    return next(
      badRequest(
        `Unknown field(s): ${unknownKeys.join(', ')}. Only "name" and "email" can be updated`
      )
    );
  }

  const fields = {};

  if (keys.includes('name')) {
    const name = parseName(body.name);
    if (name.error) {
      return next(name.error);
    }
    fields.name = name.value;
  }

  if (keys.includes('email')) {
    const email = parseEmail(body.email);
    if (email.error) {
      return next(email.error);
    }
    fields.email = email.value;
  }

  req.validated = { ...req.validated, fields };

  return next();
}

const CREATE_USER_FIELDS = ['name', 'email', 'password'];

/**
 * Validates the POST body. name, email and password are all required.
 * Unknown fields (is_active, password_hash, id, ...) are rejected.
 * Clean values are stored in `req.validated.fields`; the password is
 * hashed in the controller, never stored or returned as plain text.
 */
function validateCreateUserBody(req, res, next) {
  const body = req.body;

  // Express 5 leaves req.body undefined when no JSON body was sent
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    return next(badRequest('Request body must be a JSON object'));
  }

  const keys = Object.keys(body);

  const unknownKeys = keys.filter((key) => !CREATE_USER_FIELDS.includes(key));
  if (unknownKeys.length > 0) {
    return next(
      badRequest(
        `Unknown field(s): ${unknownKeys.join(', ')}. Only "name", "email" and "password" are allowed`
      )
    );
  }

  const missingFields = CREATE_USER_FIELDS.filter(
    (key) => body[key] === undefined
  );
  if (missingFields.length > 0) {
    return next(
      badRequest(`Missing required field(s): ${missingFields.join(', ')}`)
    );
  }

  const name = parseName(body.name);
  if (name.error) {
    return next(name.error);
  }

  const email = parseEmail(body.email);
  if (email.error) {
    return next(email.error);
  }

  const password = parsePassword(body.password);
  if (password.error) {
    return next(password.error);
  }

  req.validated = {
    fields: {
      name: name.value,
      email: email.value,
      password: password.value,
    },
  };

  return next();
}

module.exports = {
  validateListUsersQuery,
  validateUserIdParam,
  validateUpdateUserBody,
  validateCreateUserBody,
};
