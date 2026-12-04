const app = require('./app');
const { validateEnv, env } = require('./config/env');
const { testConnection } = require('./config/db');

async function startServer() {
  try {
    validateEnv();
    await testConnection();

    app.listen(env.port, () => {
      console.log(`Server running on port ${env.port} (${env.nodeEnv})`);
    });
  } catch (error) {
    console.error('Failed to start server:', error.message);
    process.exit(1);
  }
}

startServer();
