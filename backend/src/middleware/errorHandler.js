const fs = require('fs');
const path = require('path');
const env = require('../config/env');

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function listUploadedFiles(req) {
  if (!req || !req.files) return [];
  if (Array.isArray(req.files)) return req.files.filter(Boolean);
  return Object.values(req.files).flat().filter(Boolean);
}

function cleanupTempUploads(req) {
  const tmpRoot = path.resolve(env.uploadDir, 'tmp');
  listUploadedFiles(req).forEach((file) => {
    if (!file.path) return;
    const absolute = path.resolve(file.path);
    if (!absolute.startsWith(tmpRoot + path.sep)) return;
    fs.unlink(absolute, () => {});
  });
}

function errorHandler(err, req, res, next) {
  cleanupTempUploads(req);
  if (res.headersSent) {
    next(err);
    return;
  }

  let status = err.status || 500;
  let message = err.message || 'Something went wrong. Please try again.';

  if (err.code === 'LIMIT_FILE_SIZE') {
    status = 400;
    message = `The uploaded file is too large. Limits are video ${env.maxVideoMb} MB, logo ${env.maxLogoMb} MB, and each document ${env.maxDocumentMb} MB.`;
  } else if (err.code === 'LIMIT_UNEXPECTED_FILE' || err.code === 'LIMIT_FILE_COUNT') {
    status = 400;
    message = 'Too many files were uploaded. You can add up to 5 videos and 20 documents at once.';
  } else if (err.code === '23505') {
    status = 409;
    message = 'That record already exists.';
  }

  if (status >= 500) {
    console.error(err);
    message = 'Something went wrong. Please try again.';
  }

  res.status(status).json({ success: false, message });
}

function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

module.exports = {
  httpError,
  errorHandler,
  asyncHandler,
  cleanupTempUploads,
};
