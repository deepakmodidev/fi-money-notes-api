const app = require('./app');
const config = require('./config');
const { initSchema, pool } = require('./db');

async function main() {
  try {
    await initSchema();
    console.log('Database schema ready');
  } catch (err) {
    console.error('Failed to initialize database schema:', err);
    process.exit(1);
  }

  const server = app.listen(config.port, () => {
    console.log(`Notes API listening on port ${config.port}`);
  });

  const shutdown = async (signal) => {
    console.log(`Received ${signal}, shutting down...`);
    server.close(async () => {
      await pool.end();
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main();
