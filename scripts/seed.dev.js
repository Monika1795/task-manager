/**
 * Optional development seed only.
 * Usage: npm run seed:dev
 * Never run against production.
 *
 * Safe to re-run: existing rows are reused/updated, nothing is duplicated.
 * Seeded users all share the dev password below (real bcrypt hash).
 */
require('dotenv').config();

const bcrypt = require('bcrypt');
const { env, validateEnv } = require('../src/config/env');
const { pool } = require('../src/config/db');

const ALLOWED_NODE_ENVS = ['development', 'test'];
const ALLOWED_DB_HOSTS = ['localhost', '127.0.0.1', '::1'];

const DEV_PASSWORD = 'Password@123';
const SALT_ROUNDS = 10;

const ALICE = {
  name: 'Alice Owner',
  email: 'alice@example.com',
  role: 'admin',
};
const BOB = {
  name: 'Bob Member',
  email: 'bob@example.com',
  role: 'user',
};
const PROJECT = {
  name: 'Demo Project',
  description: 'Seeded project for local development',
};

function assertSafeToSeed() {
  // Fail early if required env vars are missing (also catches unset NODE_ENV)
  validateEnv();

  if (!ALLOWED_NODE_ENVS.includes(env.nodeEnv)) {
    throw new Error(
      `Refusing to seed: NODE_ENV is "${env.nodeEnv}" (allowed: ${ALLOWED_NODE_ENVS.join(', ')})`
    );
  }

  // NODE_ENV is only a label; also make sure we are not pointing at a remote DB
  if (!ALLOWED_DB_HOSTS.includes(env.db.host)) {
    throw new Error(
      `Refusing to seed: DB_HOST "${env.db.host}" is not local (allowed: ${ALLOWED_DB_HOSTS.join(', ')})`
    );
  }
}

async function seed() {
  assertSafeToSeed();

  const passwordHash = await bcrypt.hash(DEV_PASSWORD, SALT_ROUNDS);

  let client;

  try {
    client = await pool.connect();
    await client.query('BEGIN');

    // 1) users: insert, or refresh name/hash if the email already exists.
    //    RETURNING gives ids for both new and existing rows -> map by email.
    const userResult = await client.query(
      `
        INSERT INTO users (name, email, password_hash, role)
        VALUES ($1, $2, $5, $6), ($3, $4, $5, $7)
        ON CONFLICT (email) DO UPDATE
          SET name = EXCLUDED.name,
              password_hash = EXCLUDED.password_hash,
              role = EXCLUDED.role
        RETURNING id, email;
      `,
      [
        ALICE.name,
        ALICE.email,
        BOB.name,
        BOB.email,
        passwordHash,
        ALICE.role,
        BOB.role,
      ]
    );

    const idByEmail = Object.fromEntries(
      userResult.rows.map((row) => [row.email, row.id])
    );
    const ownerId = idByEmail[ALICE.email];
    const memberId = idByEmail[BOB.email];

    if (!ownerId || !memberId) {
      throw new Error('Could not resolve seed users');
    }

    // 2) projects: reuse if (name, owner) already exists, otherwise insert
    const existingProject = await client.query(
      `SELECT id FROM projects WHERE name = $1 AND owner_id = $2 LIMIT 1;`,
      [PROJECT.name, ownerId]
    );

    let projectId;

    if (existingProject.rows.length > 0) {
      projectId = existingProject.rows[0].id;
    } else {
      const projectResult = await client.query(
        `
          INSERT INTO projects (name, description, owner_id)
          VALUES ($1, $2, $3)
          RETURNING id;
        `,
        [PROJECT.name, PROJECT.description, ownerId]
      );
      projectId = projectResult.rows[0].id;
    }

    // 3) project_members: owner must also be a member (app-level rule)
    await client.query(
      `
        INSERT INTO project_members (project_id, user_id)
        VALUES ($1, $2), ($1, $3)
        ON CONFLICT (project_id, user_id) DO NOTHING;
      `,
      [projectId, ownerId, memberId]
    );

    // 4) tasks: skip a task if the same title already exists in this project
    const tasks = [
      {
        title: 'Setup repo',
        description: 'Initial backend setup',
        assigneeId: ownerId,
        status: 'done',
        priority: 'high',
      },
      {
        title: 'Design schema',
        description: 'Phase 2 database foundation',
        assigneeId: memberId,
        status: 'in_progress',
        priority: 'medium',
      },
    ];

    let tasksInserted = 0;

    for (const task of tasks) {
      const result = await client.query(
        `
          INSERT INTO tasks
            (title, description, project_id, created_by, assignee_id, status, priority)
          SELECT
            $1::varchar, $2::text, $3::bigint, $4::bigint, $5::bigint,
            $6::varchar, $7::varchar
          WHERE NOT EXISTS (
            SELECT 1 FROM tasks
            WHERE project_id = $3::bigint AND title = $1::varchar
          );
        `,
        [
          task.title,
          task.description,
          projectId,
          ownerId,
          task.assigneeId,
          task.status,
          task.priority,
        ]
      );
      tasksInserted += result.rowCount;
    }

    await client.query('COMMIT');
    console.log('Dev seed completed successfully');
    console.log({ ownerId, memberId, projectId, tasksInserted });
    console.log(`Seed users can log in with password: ${DEV_PASSWORD}`);
  } catch (error) {
    if (client) {
      // Don't let a failed rollback hide the original error
      await client.query('ROLLBACK').catch(() => {});
    }
    throw error;
  } finally {
    if (client) {
      client.release();
    }
    await pool.end();
  }
}

seed().catch((error) => {
  console.error('Seed failed:', error.message);
  process.exit(1);
});
