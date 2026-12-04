const { pool } = require('../config/db');

/**
 * Columns that are safe to return to clients.
 * Never use `SELECT *` on users: it would include password_hash.
 */
const PUBLIC_COLUMNS = 'id, name, email, is_active, created_at, updated_at';

/**
 * Escapes LIKE wildcards so user input is matched literally.
 * Example: "100%" must not match every row.
 */
function escapeLike(value) {
  return value.replace(/[\\%_]/g, '\\$&');
}

/**
 * Returns one page of users plus the total number of matching users.
 * All user input goes through query parameters ($1, $2, ...).
 * Only fixed SQL fragments and placeholder numbers are concatenated.
 */
async function findAll({ page, limit, search, isActive }) {
  const conditions = [];
  const params = [];

  if (search) {
    params.push(`%${escapeLike(search)}%`);
    const index = params.length;
    conditions.push(
      `(name ILIKE $${index} ESCAPE '\\' OR email ILIKE $${index} ESCAPE '\\')`
    );
  }

  if (isActive !== undefined) {
    params.push(isActive);
    conditions.push(`is_active = $${params.length}`);
  }

  const whereClause =
    conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const offset = (page - 1) * limit;
  const limitIndex = params.length + 1;
  const offsetIndex = params.length + 2;

  const [listResult, countResult] = await Promise.all([
    pool.query(
      `
        SELECT ${PUBLIC_COLUMNS}
        FROM users
        ${whereClause}
        ORDER BY created_at DESC, id DESC
        LIMIT $${limitIndex} OFFSET $${offsetIndex};
      `,
      [...params, limit, offset]
    ),
    pool.query(
      `SELECT COUNT(*)::int AS total FROM users ${whereClause};`,
      params
    ),
  ]);

  return {
    users: listResult.rows,
    total: countResult.rows[0].total,
  };
}

module.exports = {
  PUBLIC_COLUMNS,
  findAll,
};
