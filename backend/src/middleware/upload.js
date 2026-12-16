const crypto = require('crypto');
const path = require('path');
const multer = require('multer');
const env = require('../config/env');

const storage = multer.diskStorage({
  destination(req, file, callback) {
    callback(null, path.join(env.uploadDir, 'tmp'));
  },
  filename(req, file, callback) {
    const ext = path.extname(file.originalname || '').toLowerCase().slice(0, 10);
    const safeExt = /^\.[a-z0-9]+$/.test(ext) ? ext : '';
    callback(null, `${crypto.randomBytes(16).toString('hex')}${safeExt}`);
  },
});

function uploadFields(fields) {
  return multer({
    storage,
    limits: { fileSize: env.maxVideoBytes, files: 30 },
  }).fields(fields);
}

function uploadDocuments() {
  return multer({
    storage,
    limits: { fileSize: env.maxDocumentBytes, files: 20 },
  }).array('documents', 20);
}

const clientFields = [
  { name: 'logo', maxCount: 1 },
  { name: 'videos', maxCount: 5 },
  { name: 'documents', maxCount: 20 },
];

module.exports = {
  uploadClientFiles: uploadFields(clientFields),
  uploadClientUpdate: uploadFields([
    { name: 'logo', maxCount: 1 },
    { name: 'videos', maxCount: 5 },
  ]),
  uploadDocuments,
};
