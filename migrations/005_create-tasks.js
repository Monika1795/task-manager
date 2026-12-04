exports.up = (pgm) => {
  pgm.sql(`
    CREATE TABLE tasks (
      id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      title VARCHAR(255) NOT NULL,
      description TEXT NULL,
      project_id BIGINT NOT NULL,
      created_by BIGINT NOT NULL,
      assignee_id BIGINT NULL,
      status VARCHAR(30) NOT NULL DEFAULT 'todo',
      priority VARCHAR(20) NOT NULL DEFAULT 'medium',
      due_date DATE NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT tasks_project_id_fkey
        FOREIGN KEY (project_id) REFERENCES projects (id) ON DELETE CASCADE,
      CONSTRAINT tasks_created_by_fkey
        FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE RESTRICT,
      CONSTRAINT tasks_assignee_id_fkey
        FOREIGN KEY (assignee_id) REFERENCES users (id) ON DELETE SET NULL,
      CONSTRAINT tasks_status_check
        CHECK (status IN ('todo', 'in_progress', 'done')),
      CONSTRAINT tasks_priority_check
        CHECK (priority IN ('low', 'medium', 'high', 'urgent'))
    );

    CREATE INDEX tasks_project_id_idx ON tasks (project_id);
    CREATE INDEX tasks_assignee_id_idx ON tasks (assignee_id);
    CREATE INDEX tasks_project_id_status_idx ON tasks (project_id, status);

    CREATE TRIGGER tasks_set_updated_at
    BEFORE UPDATE ON tasks
    FOR EACH ROW
    EXECUTE PROCEDURE set_updated_at();
  `);
};

exports.down = (pgm) => {
  pgm.sql(`
    DROP TRIGGER IF EXISTS tasks_set_updated_at ON tasks;
    DROP TABLE IF EXISTS tasks;
  `);
};
