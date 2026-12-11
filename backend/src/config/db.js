const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { Pool } = require('pg');
const env = require('./env');

const pool = new Pool({
  host: env.pg.host,
  port: env.pg.port,
  user: env.pg.user,
  password: env.pg.password,
  database: env.pg.database,
  max: 10,
});

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForDatabase() {
  let lastError;
  for (let attempt = 1; attempt <= 30; attempt += 1) {
    try {
      await pool.query('SELECT 1');
      return;
    } catch (error) {
      lastError = error;
      console.log(`Waiting for PostgreSQL (${attempt}/30)`);
      await sleep(2000);
    }
  }
  throw lastError;
}

async function seedAdmin() {
  const existing = await pool.query('SELECT id FROM admins WHERE email = $1', [env.adminEmail]);
  if (existing.rowCount > 0) return;

  const passwordHash = await bcrypt.hash(env.adminPassword, 12);
  await pool.query(
    'INSERT INTO admins (name, email, password_hash) VALUES ($1, $2, $3)',
    [env.adminName, env.adminEmail, passwordHash]
  );
  console.log(`Initial administrator created for ${env.adminEmail}`);
}

async function initDatabase() {
  await waitForDatabase();
  const schema = fs.readFileSync(path.join(__dirname, '../db/schema.sql'), 'utf8');
  await pool.query(schema);
  await seedAdmin();
}

module.exports = { pool, initDatabase };
