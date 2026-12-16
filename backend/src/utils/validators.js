const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const env = require('../config/env');
const { httpError } = require('../middleware/errorHandler');

const LOGO_TYPES = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
};

const VIDEO_TYPES = {
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
};

const DOCUMENT_TYPES = {
  '.pdf': 'application/pdf',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.ppt': 'application/vnd.ms-powerpoint',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};

const GENERIC_MIME = new Set(['', 'application/octet-stream']);

function extensionOf(filename) {
  return path.extname(filename || '').toLowerCase();
}

function normalizeOriginalName(name) {
  const value = name || 'file';
  if (/[^\u0000-\u00ff]/.test(value)) return value;
  const decoded = Buffer.from(value, 'latin1').toString('utf8');
  if (decoded.includes('\uFFFD')) return value;
  return decoded;
}

function cleanOriginalName(name) {
  const normalized = normalizeOriginalName(name);
  const base = path.basename(normalized).replace(/[\u0000-\u001f\u007f]/g, '').trim();
  return (base || 'file').slice(0, 255);
}

function readBytes(filePath, start, length) {
  const fd = fs.openSync(filePath, 'r');
  try {
    const size = fs.fstatSync(fd).size;
    const offset = Math.min(Math.max(start, 0), size);
    const count = Math.min(length, size - offset);
    const buffer = Buffer.alloc(count);
    if (count > 0) fs.readSync(fd, buffer, 0, count, offset);
    return buffer;
  } finally {
    fs.closeSync(fd);
  }
}

function fileIncludes(filePath, marker) {
  const needle = Buffer.from(marker);
  const window = 256 * 1024;
  const start = readBytes(filePath, 0, window);
  if (start.includes(needle)) return true;
  const size = fs.statSync(filePath).size;
  if (size > window) {
    const end = readBytes(filePath, size - window, window);
    if (end.includes(needle)) return true;
  }
  return false;
}

function matchesMagic(filePath, ext) {
  const header = readBytes(filePath, 0, 64);
  if (ext === '.png') {
    return header.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  }
  if (ext === '.jpg' || ext === '.jpeg') {
    return header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
  }
  if (ext === '.webp') {
    return header.subarray(0, 4).toString() === 'RIFF' && header.subarray(8, 12).toString() === 'WEBP';
  }
  if (ext === '.pdf') return header.subarray(0, 4).toString() === '%PDF';
  if (ext === '.mp4') return header.includes(Buffer.from('ftyp'));
  if (ext === '.webm') return header[0] === 0x1a && header[1] === 0x45 && header[2] === 0xdf && header[3] === 0xa3;
  if (ext === '.doc' || ext === '.xls' || ext === '.ppt') {
    return header.subarray(0, 4).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0]));
  }
  if (ext === '.docx') return header[0] === 0x50 && header[1] === 0x4b && fileIncludes(filePath, 'word/');
  if (ext === '.xlsx') return header[0] === 0x50 && header[1] === 0x4b && fileIncludes(filePath, 'xl/');
  if (ext === '.pptx') return header[0] === 0x50 && header[1] === 0x4b && fileIncludes(filePath, 'ppt/');
  return false;
}

function mimeAllowed(file, expected) {
  const given = String(file.mimetype || '').toLowerCase();
  return given === expected || GENERIC_MIME.has(given);
}

function assertSize(file, maxBytes, label) {
  const size = file.size || 0;
  if (size <= 0) throw httpError(400, `${label} is empty.`);
  if (size > maxBytes) {
    const maxMb = Math.round(maxBytes / (1024 * 1024));
    throw httpError(400, `${label} must be ${maxMb} MB or smaller.`);
  }
}

function parseName(value) {
  const name = String(value || '').trim().replace(/\s+/g, ' ');
  if (!name) throw httpError(400, 'Candidate name is required.');
  if (name.length > 200) throw httpError(400, 'Candidate name must be 200 characters or fewer.');
  return name;
}

function parseDescription(value) {
  const description = String(value || '').trim();
  if (!description) return null;
  if (description.length > 2000) throw httpError(400, 'Description must be 2000 characters or fewer.');
  return description;
}

function parseEmail(value) {
  const email = String(value || '').trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 255) {
    throw httpError(400, 'Enter a valid email address.');
  }
  return email;
}

function parsePassword(value, label = 'Password') {
  const password = String(value || '');
  if (password.length < 8) throw httpError(400, `${label} must be at least 8 characters.`);
  if (password.length > 200) throw httpError(400, `${label} is too long.`);
  return password;
}

function parseAdminName(value) {
  const name = String(value || '').trim().replace(/\s+/g, ' ');
  if (name.length < 2) throw httpError(400, 'Name must be at least 2 characters.');
  if (name.length > 120) throw httpError(400, 'Name must be 120 characters or fewer.');
  return name;
}

function parseId(value) {
  if (!/^\d+$/.test(String(value || ''))) throw httpError(400, 'Invalid id.');
  return Number(value);
}

function parseSlug(value) {
  const slug = String(value || '').toLowerCase();
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 220) {
    throw httpError(404, 'Profile not found.');
  }
  return slug;
}

function parseOptionalBoolean(value, fallback) {
  if (value === undefined || value === null || value === '') return fallback;
  if (value === true || value === 'true' || value === '1') return true;
  if (value === false || value === 'false' || value === '0') return false;
  throw httpError(400, 'Invalid profile status.');
}

function parsePersonName(value, label, max) {
  const name = String(value || '').trim().replace(/\s+/g, ' ');
  if (name.length < 2) throw httpError(400, `${label} must be at least 2 characters.`);
  if (name.length > max) throw httpError(400, `${label} must be ${max} characters or fewer.`);
  return name;
}

function parseComment(value) {
  const comment = String(value || '').trim();
  if (comment.length < 2) throw httpError(400, 'Please write a short comment.');
  if (comment.length > 1000) throw httpError(400, 'Comment must be 1000 characters or fewer.');
  return comment;
}

function parseRating(value) {
  const rating = Number(value);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw httpError(400, 'Choose a rating from 1 to 5 stars.');
  }
  return rating;
}

function parseVisitorKey(value) {
  const key = String(value || '').toLowerCase();
  if (!/^[a-f0-9]{32}$/.test(key)) {
    throw httpError(400, 'Could not save this response. Refresh the page and try again.');
  }
  return key;
}

function parseRequiredBoolean(value) {
  if (value === true || value === 'true') return true;
  if (value === false || value === 'false') return false;
  throw httpError(400, 'Profile status is required.');
}

function assertLogo(file) {
  const ext = extensionOf(cleanOriginalName(file.originalname));
  const mime = LOGO_TYPES[ext];
  if (!mime || !mimeAllowed(file, mime) || !matchesMagic(file.path, ext)) {
    throw httpError(400, 'Profile picture must be a PNG, JPG, or WebP image.');
  }
  assertSize(file, env.maxLogoBytes, 'Profile picture');
  return { ext, mime };
}

function assertVideo(file) {
  const ext = extensionOf(cleanOriginalName(file.originalname));
  const mime = VIDEO_TYPES[ext];
  if (!mime || !mimeAllowed(file, mime) || !matchesMagic(file.path, ext)) {
    throw httpError(400, 'Introduction video must be an MP4 or WebM file.');
  }
  assertSize(file, env.maxVideoBytes, 'Introduction video');
  return { ext, mime };
}

function assertDocument(file) {
  const originalName = cleanOriginalName(file.originalname);
  const ext = extensionOf(originalName);
  const mime = DOCUMENT_TYPES[ext];
  if (!mime || !mimeAllowed(file, mime) || !matchesMagic(file.path, ext)) {
    throw httpError(400, 'Documents must be PDF, Word, Excel, or PowerPoint files.');
  }
  assertSize(file, env.maxDocumentBytes, 'Document');
  return { ext, mime, originalName };
}

function randomStoredName(ext) {
  return `${crypto.randomBytes(16).toString('hex')}${ext}`;
}

module.exports = {
  parseName,
  parseDescription,
  parseEmail,
  parsePassword,
  parseAdminName,
  parseId,
  parseSlug,
  parseOptionalBoolean,
  parseRequiredBoolean,
  parsePersonName,
  parseComment,
  parseRating,
  parseVisitorKey,
  assertLogo,
  assertVideo,
  assertDocument,
  randomStoredName,
  cleanOriginalName,
};
