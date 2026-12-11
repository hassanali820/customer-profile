const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { pool } = require('../config/db');
const env = require('../config/env');
const { setAuthCookie, clearAuthCookie } = require('../middleware/auth');
const { httpError } = require('../middleware/errorHandler');
const { parseEmail, parsePassword, parseAdminName } = require('../utils/validators');

let dummyHash;

async function dummyPasswordHash() {
  if (!dummyHash) dummyHash = await bcrypt.hash('not-a-real-password', 12);
  return dummyHash;
}

function signToken(admin) {
  return jwt.sign({ sub: admin.id, email: admin.email }, env.jwtSecret, { expiresIn: env.jwtExpiresIn });
}

function publicAdmin(admin) {
  return { id: admin.id, name: admin.name, email: admin.email };
}

async function login(req, res) {
  const email = parseEmail(req.body.email);
  const password = String(req.body.password || '');
  if (!password) throw httpError(400, 'Email and password are required.');

  const result = await pool.query(
    'SELECT id, name, email, password_hash FROM admins WHERE email = $1',
    [email]
  );
  const admin = result.rows[0];
  const hash = admin ? admin.password_hash : await dummyPasswordHash();
  const matches = await bcrypt.compare(password, hash);
  if (!admin || !matches) throw httpError(401, 'Invalid email or password.');

  const token = signToken(admin);
  setAuthCookie(res, token);
  res.json({ success: true, data: { token, admin: publicAdmin(admin) } });
}

function me(req, res) {
  res.json({ success: true, data: publicAdmin(req.admin) });
}

function logout(req, res) {
  clearAuthCookie(res);
  res.json({ success: true, data: { loggedOut: true } });
}

async function updateProfile(req, res) {
  const name = parseAdminName(req.body.name);
  const result = await pool.query(
    'UPDATE admins SET name = $1 WHERE id = $2 RETURNING id, name, email',
    [name, req.admin.id]
  );
  res.json({ success: true, data: result.rows[0] });
}

async function updatePassword(req, res) {
  const currentPassword = String(req.body.currentPassword || '');
  const newPassword = parsePassword(req.body.newPassword, 'New password');
  if (!currentPassword) throw httpError(400, 'Current password is required.');

  const result = await pool.query('SELECT password_hash FROM admins WHERE id = $1', [req.admin.id]);
  const admin = result.rows[0];
  if (!admin) throw httpError(401, 'Invalid or expired session.');

  const matches = await bcrypt.compare(currentPassword, admin.password_hash);
  if (!matches) throw httpError(400, 'Current password is incorrect.');

  const same = await bcrypt.compare(newPassword, admin.password_hash);
  if (same) throw httpError(400, 'New password must be different from the current password.');

  const passwordHash = await bcrypt.hash(newPassword, 12);
  await pool.query('UPDATE admins SET password_hash = $1 WHERE id = $2', [passwordHash, req.admin.id]);
  res.json({ success: true, data: { updated: true } });
}

module.exports = {
  login,
  me,
  logout,
  updateProfile,
  updatePassword,
};
