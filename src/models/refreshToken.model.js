const { pool } = require('../config/db');

const SESSION_COLUMNS = `
  id, user_id, family_id, token_hash, expires_at, revoked_at, replaced_by_id,
  user_agent, ip_address, created_at, updated_at
`;

/**
 * Creates a new refresh-token session row.
 * `tokenHash` must already be a SHA-256 hex of the raw token.
 * If `familyId` is omitted, the new row id becomes the family id (new device/login).
 */
async function create(
  { userId, tokenHash, expiresAt, userAgent, ipAddress, familyId = null },
  client = pool
) {
  // Pre-allocate IDENTITY id so a new family can set family_id = id in one insert
  const result = await client.query(
    `
      WITH seq AS (
        SELECT nextval(pg_get_serial_sequence('refresh_tokens', 'id'))::bigint AS id
      )
      INSERT INTO refresh_tokens
        (id, user_id, token_hash, expires_at, user_agent, ip_address, family_id)
      OVERRIDING SYSTEM VALUE
      SELECT
        s.id,
        $1::bigint,
        $2,
        $3,
        $4,
        $5,
        COALESCE($6::bigint, s.id)
      FROM seq s
      RETURNING id, user_id, family_id, expires_at, created_at;
    `,
    [userId, tokenHash, expiresAt, userAgent, ipAddress, familyId]
  );

  return result.rows[0];
}

/**
 * Looks up a session by primary key.
 */
async function findById(id, client = pool) {
  const result = await client.query(
    `
      SELECT ${SESSION_COLUMNS}
      FROM refresh_tokens
      WHERE id = $1::bigint;
    `,
    [id]
  );

  return result.rows[0] || null;
}

/**
 * Looks up a session by token hash. Returns null if not found.
 */
async function findByTokenHash(tokenHash, client = pool) {
  const result = await client.query(
    `
      SELECT ${SESSION_COLUMNS}
      FROM refresh_tokens
      WHERE token_hash = $1;
    `,
    [tokenHash]
  );

  return result.rows[0] || null;
}

/**
 * Revokes one session. Optionally links it to the replacement session (rotation).
 */
async function revokeById(id, { replacedById = null } = {}, client = pool) {
  const result = await client.query(
    `
      UPDATE refresh_tokens
      SET revoked_at = NOW(),
          replaced_by_id = COALESCE($2::bigint, replaced_by_id)
      WHERE id = $1::bigint
        AND revoked_at IS NULL
      RETURNING id, user_id, family_id, revoked_at, replaced_by_id;
    `,
    [id, replacedById]
  );

  return result.rows[0] || null;
}

/**
 * Revokes every active token in one device/login family (current-device logout).
 */
async function revokeActiveByFamilyId(familyId, client = pool) {
  const result = await client.query(
    `
      UPDATE refresh_tokens
      SET revoked_at = NOW()
      WHERE family_id = $1::bigint
        AND revoked_at IS NULL;
    `,
    [familyId]
  );

  return result.rowCount;
}

/**
 * Revokes every active session for a user (theft detection / logout-all).
 */
async function revokeAllForUser(userId, client = pool) {
  const result = await client.query(
    `
      UPDATE refresh_tokens
      SET revoked_at = NOW()
      WHERE user_id = $1::bigint
        AND revoked_at IS NULL;
    `,
    [userId]
  );

  return result.rowCount;
}

module.exports = {
  create,
  findById,
  findByTokenHash,
  revokeById,
  revokeActiveByFamilyId,
  revokeAllForUser,
};
