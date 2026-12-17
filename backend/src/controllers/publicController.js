const path = require('path');
const { pool } = require('../config/db');
const storage = require('../services/storage');
const { presentPublicProfile, presentVideo, presentFeedback } = require('../utils/present');
const { posterKeyForVideo } = require('../utils/slug');
const { streamFile } = require('../utils/stream');
const { httpError } = require('../middleware/errorHandler');
const {
  parseId,
  parseSlug,
  parsePersonName,
  parseComment,
  parseRating,
  parseVisitorKey,
} = require('../utils/validators');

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

  const [documents, videos, feedback] = await Promise.all([
    pool.query(
      `SELECT id, original_name, mime_type, file_size
       FROM documents
       WHERE client_id = $1
       ORDER BY created_at ASC, id ASC`,
      [client.id]
    ),
    pool.query(
      `SELECT *
       FROM videos
       WHERE client_id = $1
       ORDER BY sort_order ASC, id ASC`,
      [client.id]
    ),
    pool.query(
      `SELECT id, reviewer_name, company_name, comment, rating, created_at
       FROM feedback
       WHERE client_id = $1
       ORDER BY created_at DESC, id DESC`,
      [client.id]
    ),
  ]);
  const presentedVideos = await Promise.all(videos.rows.map(async (row) => (
    presentVideo(row, await storage.exists(posterKeyForVideo(row.file_path)))
  )));
  res.json({
    success: true,
    data: presentPublicProfile(client, documents.rows, presentedVideos, feedback.rows),
  });
}

async function findPublicVideo(client, videoId) {
  const result = await pool.query(
    'SELECT * FROM videos WHERE id = $1 AND client_id = $2',
    [videoId, client.id]
  );
  return result.rows[0] || null;
}

async function streamVideoById(req, res) {
  const client = await requireActiveClient(req.params.slug);
  const video = await findPublicVideo(client, parseId(req.params.videoId));
  if (!video) throw httpError(404, 'Video not found.');
  streamFile(req, res, storage.absolutePath(video.file_path), {
    mimeType: video.mime_type,
    inline: true,
  });
}

async function streamPosterById(req, res) {
  const client = await requireActiveClient(req.params.slug);
  const video = await findPublicVideo(client, parseId(req.params.videoId));
  if (!video) throw httpError(404, 'Poster not found.');
  const poster = posterKeyForVideo(video.file_path);
  if (!poster || !(await storage.exists(poster))) throw httpError(404, 'Poster not found.');
  streamFile(req, res, storage.absolutePath(poster), {
    mimeType: 'image/jpeg',
    inline: true,
  });
}

async function getOwnFeedback(req, res) {
  const client = await requireActiveClient(req.params.slug);
  const visitorKey = parseVisitorKey(req.query.visitorKey);
  const result = await pool.query(
    `SELECT reviewer_name, company_name, comment, rating, created_at
     FROM feedback
     WHERE client_id = $1 AND visitor_key = $2`,
    [client.id, visitorKey]
  );
  const row = result.rows[0];
  res.json({
    success: true,
    data: row
      ? { submitted: true, feedback: presentFeedback(row) }
      : { submitted: false },
  });
}

async function submitFeedback(req, res) {
  const client = await requireActiveClient(req.params.slug);
  const reviewerName = parsePersonName(req.body.reviewerName, 'Your name', 80);
  const companyName = parsePersonName(req.body.companyName, 'Company name', 120);
  const comment = parseComment(req.body.comment);
  const rating = parseRating(req.body.rating);
  const visitorKey = parseVisitorKey(req.body.visitorKey);

  try {
    const inserted = await pool.query(
      `INSERT INTO feedback (client_id, reviewer_name, company_name, comment, rating, visitor_key)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING reviewer_name, company_name, comment, rating, created_at`,
      [client.id, reviewerName, companyName, comment, rating, visitorKey]
    );
    res.status(201).json({
      success: true,
      data: { submitted: true, feedback: presentFeedback(inserted.rows[0]) },
    });
  } catch (error) {
    if (error.code === '23505') {
      throw httpError(409, 'You have already submitted a response for this profile.');
    }
    throw error;
  }
}

async function streamVideo(req, res) {
  const client = await requireActiveClient(req.params.slug);
  if (!client.video_path) throw httpError(404, 'Video not found.');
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
  streamVideoById,
  streamPosterById,
  streamLogo,
  streamPoster,
  downloadDocument,
  getOwnFeedback,
  submitFeedback,
};
