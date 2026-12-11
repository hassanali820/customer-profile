const path = require('path');
const { pool } = require('../config/db');
const storage = require('../services/storage');
const { presentPublicProfile } = require('../utils/present');
const { posterKeyForVideo } = require('../utils/slug');
const { streamFile } = require('../utils/stream');
const { httpError } = require('../middleware/errorHandler');
const { parseId, parseSlug } = require('../utils/validators');

const LOGO_MIME = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
};

async function findClient(slug) {
  const result = await pool.query('SELECT * FROM clients WHERE slug = $1', [parseSlug(slug)]);
  return result.rows[0] || null;
}

async function requireActiveClient(slug) {
  const client = await findClient(slug);
  if (!client) throw httpError(404, 'Profile not found.');
  if (!client.is_active) throw httpError(403, 'This profile is currently unavailable.');
  return client;
}

async function getProfile(req, res) {
  const client = await findClient(req.params.slug);
  if (!client) throw httpError(404, 'Profile not found.');
  if (!client.is_active) {
    res.status(403).json({
      success: false,
      code: 'PROFILE_UNAVAILABLE',
      message: 'This profile is currently unavailable.',
    });
    return;
  }

  const documents = await pool.query(
    `SELECT id, original_name, mime_type, file_size
     FROM documents
     WHERE client_id = $1
     ORDER BY created_at ASC, id ASC`,
    [client.id]
  );
  const hasPoster = await storage.exists(posterKeyForVideo(client.video_path));
  res.json({
    success: true,
    data: presentPublicProfile(client, documents.rows, hasPoster),
  });
}

async function streamVideo(req, res) {
  const client = await requireActiveClient(req.params.slug);
  streamFile(req, res, storage.absolutePath(client.video_path), {
    mimeType: client.video_mime_type,
    inline: true,
  });
}

async function streamLogo(req, res) {
  const client = await requireActiveClient(req.params.slug);
  if (!client.logo_path) throw httpError(404, 'Logo not found.');
  const mime = LOGO_MIME[path.extname(client.logo_path).toLowerCase()] || 'application/octet-stream';
  streamFile(req, res, storage.absolutePath(client.logo_path), {
    mimeType: mime,
    inline: true,
  });
}

async function streamPoster(req, res) {
  const client = await requireActiveClient(req.params.slug);
  const poster = posterKeyForVideo(client.video_path);
  if (!poster || !(await storage.exists(poster))) throw httpError(404, 'Poster not found.');
  streamFile(req, res, storage.absolutePath(poster), {
    mimeType: 'image/jpeg',
    inline: true,
  });
}

async function downloadDocument(req, res) {
  const slug = parseSlug(req.params.slug);
  const documentId = parseId(req.params.documentId);
  const result = await pool.query(
    `SELECT d.original_name, d.file_path, d.mime_type, c.is_active
     FROM documents d
     JOIN clients c ON c.id = d.client_id
     WHERE d.id = $1 AND c.slug = $2`,
    [documentId, slug]
  );
  const document = result.rows[0];
  if (!document) throw httpError(404, 'Document not found.');
  if (!document.is_active) throw httpError(403, 'This profile is currently unavailable.');

  streamFile(req, res, storage.absolutePath(document.file_path), {
    mimeType: document.mime_type,
    filename: document.original_name,
  });
}

module.exports = {
  getProfile,
  streamVideo,
  streamLogo,
  streamPoster,
  downloadDocument,
};
