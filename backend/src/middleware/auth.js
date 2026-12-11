const jwt = require('jsonwebtoken');
const { pool } = require('../config/db');
const env = require('../config/env');
const { httpError } = require('./errorHandler');

function readCookie(req, name) {
  const header = req.headers.cookie || '';
  const parts = header.split(';');
  for (const part of parts) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return decodeURIComponent(rest.join('='));
  }
  return null;
}

function readToken(req) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) return header.slice(7).trim();
  return readCookie(req, 'token');
}

function setAuthCookie(res, token) {
  const secure = env.cookieSecure ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `token=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${env.jwtMaxAgeSeconds}${secure}`
  );
}

function clearAuthCookie(res) {
  const secure = env.cookieSecure ? '; Secure' : '';
  res.setHeader('Set-Cookie', `token=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure}`);
}

async function requireAuth(req, res, next) {
  try {
    const token = readToken(req);
    if (!token) throw httpError(401, 'Authentication required.');

    let payload;
    try {
      payload = jwt.verify(token, env.jwtSecret);
    } catch {
      throw httpError(401, 'Invalid or expired session.');
    }

    const result = await pool.query('SELECT id, name, email FROM admins WHERE id = $1', [payload.sub]);
    if (!result.rowCount) throw httpError(401, 'Invalid or expired session.');
    req.admin = result.rows[0];
    next();
  } catch (error) {
    next(error);
  }
}

module.exports = {
  requireAuth,
  setAuthCookie,
  clearAuthCookie,
};
