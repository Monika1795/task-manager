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

module.exports = {
  validateListUsersQuery,
};
