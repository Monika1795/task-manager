const { pool } = require('../config/db');

function escapeLike(value) {
  return value.replace(/[\\%_]/g, '\\$&');
}

/** `$OWNER` is replaced with a pg placeholder (e.g. `$2`) for owner comparison. */
const MEMBER_SELECT = `
  pm.id,
  pm.project_id,
  pm.user_id,
  pm.joined_at,
  (pm.user_id = $OWNER::bigint) AS is_owner,
  u.name AS name,
  u.email AS email,
  u.role AS role,
  u.is_active AS is_active,
  u.created_at AS user_created_at,
  u.updated_at AS user_updated_at
`;

/**
 * Active users for the given ids. Returns rows with public columns only.
 */
async function findActiveUsersByIds(userIds, client = pool) {
  if (userIds.length === 0) {
    return [];
  }

  const result = await client.query(
    `
      SELECT id, name, email, role, is_active, created_at, updated_at
      FROM users
      WHERE id = ANY($1::bigint[])
        AND is_active = true;
    `,
    [userIds]
  );

  return result.rows;
}

/**
 * Returns user_ids that are already members of the project (subset of given ids).
 */
async function findExistingMemberUserIds(projectId, userIds, client = pool) {
  if (userIds.length === 0) {
    return [];
  }

  const result = await client.query(
    `
      SELECT user_id
      FROM project_members
      WHERE project_id = $1::bigint
        AND user_id = ANY($2::bigint[]);
    `,
    [projectId, userIds]
  );

  return result.rows.map((row) => String(row.user_id));
}

/**
 * Strict multi-insert. Caller must ensure no conflicts. Uses a transaction client.
 */
async function insertMany(projectId, userIds, client) {
  if (userIds.length === 0) {
    return [];
  }

  const values = [];
  const params = [projectId];

  userIds.forEach((userId, index) => {
    params.push(userId);
    values.push(`($1::bigint, $${index + 2}::bigint)`);
  });

  const result = await client.query(
    `
      INSERT INTO project_members (project_id, user_id)
      VALUES ${values.join(', ')}
      RETURNING id, project_id, user_id, joined_at;
    `,
    params
  );

  return result.rows;
}

/**
 * Paginated members for a project, with public user fields.
 */
async function findPageByProject({
  projectId,
  ownerId,
  page,
  limit,
  search,
}) {
  const conditions = ['pm.project_id = $1::bigint'];
  const params = [projectId, ownerId];

  if (search) {
    params.push(`%${escapeLike(search)}%`);
    const index = params.length;
    conditions.push(
      `(u.name ILIKE $${index} ESCAPE '\\' OR u.email ILIKE $${index} ESCAPE '\\')`
    );
  }

  const whereClause = `WHERE ${conditions.join(' AND ')}`;
  const offset = (page - 1) * limit;
  const limitIndex = params.length + 1;
  const offsetIndex = params.length + 2;

  const selectList = MEMBER_SELECT.replaceAll('$OWNER', '$2');

  const listSql = `
    SELECT ${selectList}
    FROM project_members pm
    INNER JOIN users u ON u.id = pm.user_id
    ${whereClause}
    ORDER BY pm.joined_at ASC, pm.id ASC
    LIMIT $${limitIndex} OFFSET $${offsetIndex};
  `;

  let countSql;
  let countParams;

  if (search) {
    countSql = `
      SELECT COUNT(*)::int AS total
      FROM project_members pm
      INNER JOIN users u ON u.id = pm.user_id
      WHERE pm.project_id = $1::bigint
        AND (u.name ILIKE $2 ESCAPE '\\' OR u.email ILIKE $2 ESCAPE '\\');
    `;
    countParams = [projectId, `%${escapeLike(search)}%`];
  } else {
    countSql = `
      SELECT COUNT(*)::int AS total
      FROM project_members pm
      WHERE pm.project_id = $1::bigint;
    `;
    countParams = [projectId];
  }

  const [listResult, countResult] = await Promise.all([
    pool.query(listSql, [...params, limit, offset]),
    pool.query(countSql, countParams),
  ]);

  return {
    rows: listResult.rows,
    total: countResult.rows[0].total,
  };
}

/**
 * Deletes one membership. Returns the deleted row or null.
 */
async function deleteOne(projectId, userId) {
  const result = await pool.query(
    `
      DELETE FROM project_members
      WHERE project_id = $1::bigint
        AND user_id = $2::bigint
      RETURNING id, project_id, user_id, joined_at;
    `,
    [projectId, userId]
  );

  return result.rows[0] || null;
}

/**
 * Loads memberships with public user data (for POST response).
 */
async function findByProjectAndUserIds(projectId, userIds, ownerId, client = pool) {
  if (userIds.length === 0) {
    return [];
  }

  const selectList = MEMBER_SELECT.replaceAll('$OWNER', '$3');

  const result = await client.query(
    `
      SELECT ${selectList}
      FROM project_members pm
      INNER JOIN users u ON u.id = pm.user_id
      WHERE pm.project_id = $1::bigint
        AND pm.user_id = ANY($2::bigint[])
      ORDER BY pm.joined_at ASC, pm.id ASC;
    `,
    [projectId, userIds, ownerId]
  );

  return result.rows;
}

module.exports = {
  findActiveUsersByIds,
  findExistingMemberUserIds,
  insertMany,
  findPageByProject,
  deleteOne,
  findByProjectAndUserIds,
};
