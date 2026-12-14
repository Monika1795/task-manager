const { pool } = require('../config/db');

const PUBLIC_COLUMNS =
  'id, name, description, owner_id, created_at, updated_at';

function escapeLike(value) {
  return value.replace(/[\\%_]/g, '\\$&');
}

/**
 * Creates a project. Caller should also add the owner to project_members.
 */
async function create({ name, description, ownerId }, client = pool) {
  const result = await client.query(
    `
      INSERT INTO projects (name, description, owner_id)
      VALUES ($1, $2, $3::bigint)
      RETURNING ${PUBLIC_COLUMNS};
    `,
    [name, description, ownerId]
  );

  return result.rows[0];
}

/**
 * Ensures a user is a member of a project (idempotent).
 */
async function addMember(projectId, userId, client = pool) {
  await client.query(
    `
      INSERT INTO project_members (project_id, user_id)
      VALUES ($1::bigint, $2::bigint)
      ON CONFLICT (project_id, user_id) DO NOTHING;
    `,
    [projectId, userId]
  );
}

/**
 * Returns one project by id, or null.
 */
async function findById(id) {
  const result = await pool.query(
    `
      SELECT ${PUBLIC_COLUMNS}
      FROM projects
      WHERE id = $1::bigint;
    `,
    [id]
  );

  return result.rows[0] || null;
}

/**
 * Access flags for one user on one project. null if project does not exist.
 */
async function findAccessFlags(projectId, userId) {
  const result = await pool.query(
    `
      SELECT
        (p.owner_id = $2::bigint) AS is_owner,
        EXISTS (
          SELECT 1
          FROM project_members pm
          WHERE pm.project_id = p.id
            AND pm.user_id = $2::bigint
        ) AS is_member
      FROM projects p
      WHERE p.id = $1::bigint;
    `,
    [projectId, userId]
  );

  if (result.rows.length === 0) {
    return null;
  }

  return {
    isOwner: result.rows[0].is_owner === true,
    isMember: result.rows[0].is_member === true,
  };
}

/**
 * Paginated list of projects the viewer can see, plus ownership flags.
 * Admin: all projects. User: owned OR member.
 */
async function findAllAccessible({ userId, isAdmin, page, limit, search }) {
  const conditions = [];
  const params = [userId];

  if (!isAdmin) {
    conditions.push(`
      (
        p.owner_id = $1::bigint
        OR EXISTS (
          SELECT 1
          FROM project_members pm
          WHERE pm.project_id = p.id
            AND pm.user_id = $1::bigint
        )
      )
    `);
  }

  if (search) {
    params.push(`%${escapeLike(search)}%`);
    const index = params.length;
    conditions.push(
      `(p.name ILIKE $${index} ESCAPE '\\' OR COALESCE(p.description, '') ILIKE $${index} ESCAPE '\\')`
    );
  }

  const whereClause =
    conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const offset = (page - 1) * limit;
  const limitIndex = params.length + 1;
  const offsetIndex = params.length + 2;

  const selectSql = `
    SELECT
      p.id,
      p.name,
      p.description,
      p.owner_id,
      p.created_at,
      p.updated_at,
      (p.owner_id = $1::bigint) AS is_owner,
      EXISTS (
        SELECT 1
        FROM project_members pm
        WHERE pm.project_id = p.id
          AND pm.user_id = $1::bigint
      ) AS is_member
    FROM projects p
    ${whereClause}
    ORDER BY p.created_at DESC, p.id DESC
    LIMIT $${limitIndex} OFFSET $${offsetIndex};
  `;

  // Count query must not receive unused bind params (admin + no search => 0 params)
  let countSql;
  let countParams;

  if (isAdmin && !search) {
    countSql = `SELECT COUNT(*)::int AS total FROM projects p;`;
    countParams = [];
  } else if (isAdmin && search) {
    countSql = `
      SELECT COUNT(*)::int AS total
      FROM projects p
      WHERE (p.name ILIKE $1 ESCAPE '\\' OR COALESCE(p.description, '') ILIKE $1 ESCAPE '\\');
    `;
    countParams = [`%${escapeLike(search)}%`];
  } else {
    countSql = `
      SELECT COUNT(*)::int AS total
      FROM projects p
      ${whereClause};
    `;
    countParams = params;
  }

  const [listResult, countResult] = await Promise.all([
    pool.query(selectSql, [...params, limit, offset]),
    pool.query(countSql, countParams),
  ]);

  return {
    projects: listResult.rows,
    total: countResult.rows[0].total,
  };
}

const UPDATABLE_COLUMNS = ['name', 'description'];

/**
 * Updates name and/or description. Returns updated project or null.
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
      UPDATE projects
      SET ${assignments.join(', ')}
      WHERE id = $${params.length}::bigint
      RETURNING ${PUBLIC_COLUMNS};
    `,
    params
  );

  return result.rows[0] || null;
}

/**
 * Hard delete. Related members/tasks cascade via FK.
 */
async function deleteById(id) {
  const result = await pool.query(
    `
      DELETE FROM projects
      WHERE id = $1::bigint
      RETURNING id;
    `,
    [id]
  );

  return result.rows[0] || null;
}

module.exports = {
  PUBLIC_COLUMNS,
  create,
  addMember,
  findById,
  findAccessFlags,
  findAllAccessible,
  updateById,
  deleteById,
};
