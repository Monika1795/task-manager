const AppError = require('../utils/AppError');
const HTTP_STATUS = require('../constants/httpStatus');

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 100;
const MAX_SEARCH_LENGTH = 100;
const MAX_USER_IDS = 50;
const MAX_BIGINT = 9223372036854775807n;
const ID_PATTERN = /^[1-9]\d{0,18}$/;

function badRequest(message) {
  return new AppError(message, HTTP_STATUS.BAD_REQUEST);
}

function isValidBigIntId(value) {
  return (
    typeof value === 'string' &&
    ID_PATTERN.test(value) &&
    BigInt(value) <= MAX_BIGINT
  );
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

function validateProjectIdParam(req, res, next) {
  const { projectId } = req.params;

  if (!isValidBigIntId(projectId)) {
    return next(
      badRequest(
        'Invalid path parameter "projectId": must be a positive integer within BIGINT range'
      )
    );
  }

  req.validated = { ...req.validated, projectId };
  return next();
}

function validateMemberUserIdParam(req, res, next) {
  const { userId } = req.params;

  if (!isValidBigIntId(userId)) {
    return next(
      badRequest(
        'Invalid path parameter "userId": must be a positive integer within BIGINT range'
      )
    );
  }

  req.validated = { ...req.validated, userId };
  return next();
}

function validateListMembersQuery(req, res, next) {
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
    ...req.validated,
    page: page.value,
    limit: limit.value,
    search,
  };

  return next();
}

function validateAddMembersBody(req, res, next) {
  const body = req.body;

  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    return next(badRequest('Request body must be a JSON object'));
  }

  const keys = Object.keys(body);
  const unknownKeys = keys.filter((key) => key !== 'userIds');

  if (unknownKeys.length > 0) {
    return next(
      badRequest(
        `Unknown field(s): ${unknownKeys.join(', ')}. Only "userIds" is allowed`
      )
    );
  }

  if (body.userIds === undefined) {
    return next(badRequest('Missing required field(s): userIds'));
  }

  if (!Array.isArray(body.userIds)) {
    return next(badRequest('Invalid field "userIds": must be an array of id strings'));
  }

  if (body.userIds.length < 1) {
    return next(badRequest('Invalid field "userIds": must contain at least 1 id'));
  }

  if (body.userIds.length > MAX_USER_IDS) {
    return next(
      badRequest(
        `Invalid field "userIds": must contain at most ${MAX_USER_IDS} ids`
      )
    );
  }

  for (const id of body.userIds) {
    if (!isValidBigIntId(id)) {
      return next(
        badRequest(
          'Invalid field "userIds": each id must be a positive integer string within BIGINT range'
        )
      );
    }
  }

  const uniqueIds = [...new Set(body.userIds)];

  if (uniqueIds.length !== body.userIds.length) {
    return next(
      badRequest('Invalid field "userIds": duplicate ids are not allowed')
    );
  }

  req.validated = {
    ...req.validated,
    userIds: uniqueIds,
  };

  return next();
}

module.exports = {
  validateProjectIdParam,
  validateMemberUserIdParam,
  validateListMembersQuery,
  validateAddMembersBody,
};
