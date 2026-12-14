/**
 * Global user role for authorization (admin vs normal user).
 * Ownership of a project remains separate (projects.owner_id / project_members).
 */
exports.up = (pgm) => {
  pgm.sql(`
    ALTER TABLE users
      ADD COLUMN role VARCHAR(20) NOT NULL DEFAULT 'user';

    ALTER TABLE users
      ADD CONSTRAINT users_role_check
        CHECK (role IN ('admin', 'user'));
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
    ALTER TABLE users DROP COLUMN IF EXISTS role;
  `);
};
