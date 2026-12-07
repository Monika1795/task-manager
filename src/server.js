const app = require('./app');
const { validateEnv, env } = require('./config/env');
const { testConnection } = require('./config/db');

// Safety net for errors outside the request cycle (timers, background work).
// Log the full error, then exit so a process manager can restart the app.
process.on('unhandledRejection', (reason) => {
  console.error('Unhandled promise rejection:', reason);
  process.exit(1);
});

process.on('uncaughtException', (error) => {
  console.error('Uncaught exception:', error);
  process.exit(1);
});

async function startServer() {
  try {
    validateEnv();
    await testConnection();

    app.listen(env.port, () => {
      console.log(`Server running on port ${env.port} (${env.nodeEnv})`);
    });
  } catch (error) {
    // Log the full error: some errors (e.g. AggregateError) have an empty message
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

startServer();
