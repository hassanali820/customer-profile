require('dotenv').config();

const app = require('./app');
const env = require('./config/env');
const { initDatabase, pool } = require('./config/db');
const storage = require('./services/storage');

async function start() {
  await storage.ensureDirs();
  await initDatabase();

  const server = app.listen(env.port, '0.0.0.0', () => {
    console.log(`API listening on port ${env.port}`);
  });

  function shutdown() {
    server.close(() => {
      pool.end().finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(1), 10000).unref();
  }

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

start().catch((error) => {
  console.error('Failed to start API');
  console.error(error);
  process.exit(1);
});
