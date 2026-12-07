/**
 * Auth sessions: one row per refresh-token session.
 * Raw refresh tokens are never stored — only SHA-256 hex (token_hash).
 * Rotation creates a new row and points the old one via replaced_by_id.
 * Individual logout sets revoked_at on that session row.
 */
exports.up = (pgm) => {
  pgm.sql(`
    CREATE TABLE refresh_tokens (
      id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      user_id BIGINT NOT NULL,
      token_hash VARCHAR(64) NOT NULL,
      expires_at TIMESTAMPTZ NOT NULL,
      revoked_at TIMESTAMPTZ NULL,
      replaced_by_id BIGINT NULL,
      user_agent VARCHAR(512) NULL,
      ip_address VARCHAR(45) NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT refresh_tokens_user_id_fkey
        FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
      CONSTRAINT refresh_tokens_replaced_by_id_fkey
        FOREIGN KEY (replaced_by_id) REFERENCES refresh_tokens (id) ON DELETE SET NULL,
      CONSTRAINT refresh_tokens_token_hash_key UNIQUE (token_hash)
    );

    CREATE INDEX refresh_tokens_user_id_idx ON refresh_tokens (user_id);
    CREATE INDEX refresh_tokens_expires_at_idx ON refresh_tokens (expires_at);

    CREATE TRIGGER refresh_tokens_set_updated_at
    BEFORE UPDATE ON refresh_tokens
    FOR EACH ROW
    EXECUTE PROCEDURE set_updated_at();
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    DROP TRIGGER IF EXISTS refresh_tokens_set_updated_at ON refresh_tokens;
    DROP TABLE IF EXISTS refresh_tokens;
  `);
};
