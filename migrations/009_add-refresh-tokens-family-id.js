/**
 * Groups rotated refresh tokens for one device/login into a family.
 * Logout (Bearer) revokes every active row with the same family_id.
 * Existing rows get family_id = id (each old row is its own family).
 */
exports.up = (pgm) => {
  pgm.sql(`
    ALTER TABLE refresh_tokens
      ADD COLUMN family_id BIGINT;

    UPDATE refresh_tokens
    SET family_id = id
    WHERE family_id IS NULL;

    ALTER TABLE refresh_tokens
      ALTER COLUMN family_id SET NOT NULL;

    CREATE INDEX refresh_tokens_family_id_idx ON refresh_tokens (family_id);
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    DROP INDEX IF EXISTS refresh_tokens_family_id_idx;
    ALTER TABLE refresh_tokens DROP COLUMN IF EXISTS family_id;
  `);
};
