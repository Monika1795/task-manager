const { pool } = require('../config/db');

/**
 * Columns that are safe to return to clients.
 * Never use `SELECT *` on users: it would include password_hash.
 */
const PUBLIC_COLUMNS =
  'id, name, email, role, is_active, created_at, updated_at';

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

/**
 * Inserts a new active user. `passwordHash` must already be a bcrypt hash.
 * Throws a pg error with code 23505 if the email is already taken.
 * Returns the public columns only (never password_hash).
 */
async function create({ name, email, passwordHash }) {
  const result = await pool.query(
    `
      INSERT INTO users (name, email, password_hash)
      VALUES ($1, $2, $3)
      RETURNING ${PUBLIC_COLUMNS};
    `,
    [name, email, passwordHash]
  );

  return result.rows[0];
}

/**
 * Returns one user by id, or null if not found.
 * `id` is a validated numeric string; it is cast to BIGINT in SQL.
 */
async function findById(id) {
  const result = await pool.query(
    `SELECT ${PUBLIC_COLUMNS} FROM users WHERE id = $1;`,
    [id]
  );

  return result.rows[0] || null;
}

/**
 * Login lookup by email. Includes password_hash — never return this row to clients.
 * Email should already be lowercased by the validator.
 */
async function findByEmailForAuth(email) {
  const result = await pool.query(
    `
      SELECT id, name, email, role, password_hash, is_active, created_at, updated_at
      FROM users
      WHERE email = $1;
    `,
    [email]
  );

  return result.rows[0] || null;
}

// Only these columns can be changed through updateById (fixed whitelist)
const UPDATABLE_COLUMNS = ['name', 'email'];

/**
 * Updates name and/or email. `fields` is already validated by the validator.
 * Column names come from the whitelist above; values go through $1, $2, ...
 * updated_at is set by the database trigger.
 * Returns the updated user, or null if the id does not exist.
 */
async function updateById(id, fields) {
  const assignments = [];
  const params = [];

  for (const column of UPDATABLE_COLUMNS) {
    if (fields[column] !== undefined) {
      params.push(fields[column]);
      assignments.push(`${column} = $${params.length}`);
    }
  }

  if (assignments.length === 0) {
    throw new Error('updateById called without any updatable field');
  }

  params.push(id);

  const result = await pool.query(
    `
      UPDATE users
      SET ${assignments.join(', ')}
      WHERE id = $${params.length}::bigint
      RETURNING ${PUBLIC_COLUMNS};
    `,
    params
  );

  return result.rows[0] || null;
}

/**
 * Soft delete: sets is_active = false. Users are never physically deleted.
 * Safe to call on an already inactive user.
 * Returns the user, or null if the id does not exist.
 */
async function deactivateById(id) {
  const result = await pool.query(
    `
      UPDATE users
      SET is_active = false
      WHERE id = $1::bigint
      RETURNING ${PUBLIC_COLUMNS};
    `,
    [id]
  );

  return result.rows[0] || null;
}

module.exports = {
  PUBLIC_COLUMNS,
  create,
  findAll,
  findById,
  findByEmailForAuth,
  updateById,
  deactivateById,
};
