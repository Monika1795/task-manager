const AppError = require('../utils/AppError');
const HTTP_STATUS = require('../constants/httpStatus');

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 100;
const MAX_SEARCH_LENGTH = 100;
const MAX_NAME_LENGTH = 150; // projects.name VARCHAR(150)
const MAX_BIGINT = 9223372036854775807n;
const ID_PATTERN = /^[1-9]\d{0,18}$/;

function badRequest(message) {
  return new AppError(message, HTTP_STATUS.BAD_REQUEST);
}

function parseIntParam(name, raw, { defaultValue, min, max, rule }) {
  if (raw === undefined) {
    return { value: defaultValue };
  }

  if (!/^\d+$/.test(raw)) {
    return { error: badRequest(`Invalid query parameter "${name}": ${rule}`) };
  }

  const value = Number(raw);

  if (!Number.isSafeInteger(value) || value < min || value > max) {
    return { error: badRequest(`Invalid query parameter "${name}": ${rule}`) };
  }

  return { value };
}

function validateListProjectsQuery(req, res, next) {
  const raw = {
    page: req.query.page,
    limit: req.query.limit,
    search: req.query.search,
  };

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

    search = trimmed.length > 0 ? trimmed : undefined;
  }

  req.validated = {
    page: page.value,
    limit: limit.value,
    search,
  };

  return next();
}

function validateProjectIdParam(req, res, next) {
  const { id } = req.params;

  if (!ID_PATTERN.test(id) || BigInt(id) > MAX_BIGINT) {
    return next(
      badRequest(
        'Invalid path parameter "id": must be a positive integer within BIGINT range'
      )
    );
  }

  req.validated = { ...req.validated, id };

  return next();
}

function parseProjectName(raw) {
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

function parseDescription(raw) {
  if (raw === null) {
    return { value: null };
  }

  if (typeof raw !== 'string') {
    return {
      error: badRequest(
        'Invalid field "description": must be a string or null'
      ),
    };
  }

  return { value: raw.trim() === '' ? null : raw.trim() };
}

function validateCreateProjectBody(req, res, next) {
  const body = req.body;

  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    return next(badRequest('Request body must be a JSON object'));
  }

  const keys = Object.keys(body);
  const allowed = ['name', 'description'];
  const unknownKeys = keys.filter((key) => !allowed.includes(key));

  if (unknownKeys.length > 0) {
    return next(
      badRequest(
        `Unknown field(s): ${unknownKeys.join(', ')}. Only "name" and "description" are allowed`
      )
    );
  }

  if (body.name === undefined) {
    return next(badRequest('Missing required field(s): name'));
  }

  const name = parseProjectName(body.name);
  if (name.error) {
    return next(name.error);
  }

  let description = null;
  if (body.description !== undefined) {
    const parsed = parseDescription(body.description);
    if (parsed.error) {
      return next(parsed.error);
    }
    description = parsed.value;
  }

  req.validated = {
    fields: {
      name: name.value,
      description,
    },
  };

  return next();
}

function validateUpdateProjectBody(req, res, next) {
  const body = req.body;

  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    return next(badRequest('Request body must be a JSON object'));
  }

  const keys = Object.keys(body);
  const allowed = ['name', 'description'];
  const unknownKeys = keys.filter((key) => !allowed.includes(key));

  if (unknownKeys.length > 0) {
    return next(
      badRequest(
        `Unknown field(s): ${unknownKeys.join(', ')}. Only "name" and "description" can be updated`
      )
    );
  }

  if (keys.length === 0) {
    return next(
      badRequest('At least one of "name" or "description" is required')
    );
  }

  const fields = {};

  if (keys.includes('name')) {
    const name = parseProjectName(body.name);
    if (name.error) {
      return next(name.error);
    }
    fields.name = name.value;
  }

  if (keys.includes('description')) {
    const description = parseDescription(body.description);
    if (description.error) {
      return next(description.error);
    }
    fields.description = description.value;
  }

  req.validated = { ...req.validated, fields };

  return next();
}

module.exports = {
  validateListProjectsQuery,
  validateProjectIdParam,
  validateCreateProjectBody,
  validateUpdateProjectBody,
};
