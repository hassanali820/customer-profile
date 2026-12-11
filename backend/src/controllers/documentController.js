const { pool } = require('../config/db');
const storage = require('../services/storage');
const { streamFile } = require('../utils/stream');
const { httpError } = require('../middleware/errorHandler');
const { parseId } = require('../utils/validators');

async function findDocument(id) {
  const result = await pool.query('SELECT * FROM documents WHERE id = $1', [id]);
  return result.rows[0] || null;
}

async function deleteDocument(req, res) {
  const id = parseId(req.params.id);
  const document = await findDocument(id);
  if (!document) throw httpError(404, 'Document not found.');

  await pool.query('DELETE FROM documents WHERE id = $1', [id]);
  await storage.remove(document.file_path);
  res.json({ success: true, data: { id } });
}

async function downloadDocument(req, res) {
  const document = await findDocument(parseId(req.params.id));
  if (!document) throw httpError(404, 'Document not found.');

  streamFile(req, res, storage.absolutePath(document.file_path), {
    mimeType: document.mime_type,
    filename: document.original_name,
  });
}

module.exports = {
  deleteDocument,
  downloadDocument,
};
