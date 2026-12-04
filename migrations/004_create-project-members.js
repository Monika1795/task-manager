exports.up = (pgm) => {
  pgm.sql(`
    CREATE TABLE project_members (
      id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      project_id BIGINT NOT NULL,
      user_id BIGINT NOT NULL,
      joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT project_members_project_id_fkey
        FOREIGN KEY (project_id) REFERENCES projects (id) ON DELETE CASCADE,
      CONSTRAINT project_members_user_id_fkey
        FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
      CONSTRAINT project_members_project_id_user_id_key
        UNIQUE (project_id, user_id)
    );

    CREATE INDEX project_members_user_id_idx ON project_members (user_id);
  `);
};

exports.down = (pgm) => {
  pgm.sql('DROP TABLE IF EXISTS project_members;');
};
