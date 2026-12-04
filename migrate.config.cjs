require('dotenv').config();

const {
  DB_HOST,
  DB_PORT,
  DB_NAME,
  DB_USER,
  DB_PASSWORD,
} = process.env;

if (!DB_HOST || !DB_PORT || !DB_NAME || !DB_USER || !DB_PASSWORD) {
  throw new Error(
    'Missing DB_* env vars. Check .env before running migrations.'
  );
}

/**
 * node-pg-migrate reads either:
 * - `url` (connection string), or
 * - client fields (host/user/database/password), optionally under `db`
 */
module.exports = {
  db: {
    user: DB_USER,
    password: DB_PASSWORD,
    host: DB_HOST,
    port: Number(DB_PORT),
    database: DB_NAME,
  },
  'migrations-dir': 'migrations',
  'migrations-table': 'pgmigrations',
  'migration-file-language': 'js',
  'migration-filename-format': 'index',
  verbose: true,
};
