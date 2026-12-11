const path = require('path');

function required(name) {
  const value = process.env[name];
  if (value === undefined || value === '') {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return String(value);
}

function integer(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`${name} must be a positive whole number`);
  }
  return value;
}

function expiresInSeconds(value) {
  if (/^\d+$/.test(value)) return Number(value);
  const match = /^(\d+)([smhd])$/.exec(value);
  if (!match) {
    throw new Error('JWT_EXPIRES_IN must look like 12h, 30m, 7d, or a number of seconds');
  }
  const amount = Number(match[1]);
  const units = { s: 1, m: 60, h: 3600, d: 86400 };
  return amount * units[match[2]];
}

const jwtExpiresIn = process.env.JWT_EXPIRES_IN || '12h';
const jwtSecret = required('JWT_SECRET');

if (jwtSecret.length < 24) {
  throw new Error('JWT_SECRET must be at least 24 characters');
}

const adminEmail = required('ADMIN_EMAIL').trim().toLowerCase();
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail)) {
  throw new Error('ADMIN_EMAIL is not a valid email address');
}

const adminName = required('ADMIN_NAME').trim();
if (adminName.length < 2) {
  throw new Error('ADMIN_NAME must be at least 2 characters');
}

module.exports = {
  port: integer('PORT', 4000),
  pg: {
    host: required('PGHOST'),
    port: integer('PGPORT', 5432),
    user: required('PGUSER'),
    password: required('PGPASSWORD'),
    database: required('PGDATABASE'),
  },
  jwtSecret,
  jwtExpiresIn,
  jwtMaxAgeSeconds: expiresInSeconds(jwtExpiresIn),
  adminName: adminName.slice(0, 120),
  adminEmail,
  adminPassword: required('ADMIN_PASSWORD'),
  uploadDir: path.resolve(process.env.UPLOAD_DIR || '/app/uploads'),
  maxVideoBytes: integer('MAX_VIDEO_MB', 100) * 1024 * 1024,
  maxDocumentBytes: integer('MAX_DOCUMENT_MB', 25) * 1024 * 1024,
  maxLogoBytes: integer('MAX_LOGO_MB', 5) * 1024 * 1024,
  maxVideoMb: integer('MAX_VIDEO_MB', 100),
  maxDocumentMb: integer('MAX_DOCUMENT_MB', 25),
  maxLogoMb: integer('MAX_LOGO_MB', 5),
  maxVideoSeconds: integer('MAX_VIDEO_SECONDS', 60),
  cookieSecure: process.env.COOKIE_SECURE === 'true',
  corsOrigin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',').map((item) => item.trim()).filter(Boolean) : false,
};
