const path = require('path');
const { pool } = require('../config/db');
const storage = require('../services/storage');
const { saveLogo, saveVideo, saveDocument, removeStored } = require('../services/uploads');
const { presentClient } = require('../utils/present');
const { makeSlug, posterKeyForVideo } = require('../utils/slug');
const { streamFile } = require('../utils/stream');
const { httpError } = require('../middleware/errorHandler');
const {
  parseName,
  parseDescription,
  parseId,
  parseOptionalBoolean,
  parseRequiredBoolean,
} = require('../utils/validators');

const MAX_DOCUMENTS = 50;
const LOGO_MIME = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
};

async function getRawClient(id) {
  const result = await pool.query('SELECT * FROM clients WHERE id = $1', [id]);
  return result.rows[0] || null;
}

async function loadClient(id) {
  const client = await getRawClient(id);
  if (!client) return null;
  const documents = await pool.query(
    'SELECT * FROM documents WHERE client_id = $1 ORDER BY created_at ASC, id ASC',
    [id]
  );
  return presentClient(client, documents.rows);
}

function readPaging(req) {
  const search = String(req.query.search || '').trim().slice(0, 200);
  let page = Number(req.query.page || 1);
  let limit = Number(req.query.limit || 8);
  if (!Number.isInteger(page) || page < 1) page = 1;
  if (!Number.isInteger(limit) || limit < 1) limit = 8;
  return { search, page, limit: Math.min(limit, 50) };
}

async function documentCount(clientId) {
  const result = await pool.query(
    'SELECT COUNT(*)::int AS count FROM documents WHERE client_id = $1',
    [clientId]
  );
  return result.rows[0].count;
}

async function insertDocuments(db, clientId, documents) {
  for (const document of documents) {
    await db.query(
      `INSERT INTO documents (client_id, original_name, stored_name, file_path, mime_type, file_size)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        clientId,
        document.originalName,
        document.storedName,
        document.relativePath,
        document.mimeType,
        document.fileSize,
      ]
    );
  }
}

async function listClients(req, res) {
  const { search, page, limit } = readPaging(req);
  const countResult = await pool.query(
    `SELECT COUNT(*)::int AS total
     FROM clients
     WHERE ($1 = '' OR strpos(lower(name), lower($1)) > 0)`,
    [search]
  );
  const total = countResult.rows[0].total;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const safePage = Math.min(page, totalPages);
  const offset = (safePage - 1) * limit;

  const result = await pool.query(
    `SELECT c.*, COUNT(d.id)::int AS document_count
     FROM clients c
     LEFT JOIN documents d ON d.client_id = c.id
     WHERE ($1 = '' OR strpos(lower(c.name), lower($1)) > 0)
     GROUP BY c.id
     ORDER BY c.created_at DESC, c.id DESC
     LIMIT $2 OFFSET $3`,
    [search, limit, offset]
  );

  res.json({
    success: true,
    data: {
      clients: result.rows.map((row) => presentClient(row)),
      pagination: { page: safePage, limit, total, totalPages },
    },
  });
}

async function getStats(req, res) {
  const counts = await pool.query(
    `SELECT
       (SELECT COUNT(*)::int FROM clients) AS total_clients,
       (SELECT COUNT(*)::int FROM clients WHERE video_path IS NOT NULL) AS total_videos,
       (SELECT COUNT(*)::int FROM documents) AS total_documents`
  );
  const recent = await pool.query(
    `SELECT c.*, COUNT(d.id)::int AS document_count
     FROM clients c
     LEFT JOIN documents d ON d.client_id = c.id
     GROUP BY c.id
     ORDER BY c.created_at DESC, c.id DESC
     LIMIT 5`
  );
  const row = counts.rows[0];
  res.json({
    success: true,
    data: {
      totalClients: row.total_clients,
      totalVideos: row.total_videos,
      totalDocuments: row.total_documents,
      recentClients: recent.rows.map((item) => presentClient(item)),
    },
  });
}

async function getClient(req, res) {
  const loaded = await loadClient(parseId(req.params.id));
  if (!loaded) throw httpError(404, 'Client not found.');
  res.json({ success: true, data: loaded });
}

async function createClient(req, res) {
  const name = parseName(req.body.name);
  const description = parseDescription(req.body.description);
  const logoFile = req.files?.logo?.[0];
  const videoFile = req.files?.video?.[0];
  const documentFiles = req.files?.documents || [];

  if (!videoFile) throw httpError(400, 'Introduction video is required.');
  if (documentFiles.length > MAX_DOCUMENTS) {
    throw httpError(400, `A profile can have up to ${MAX_DOCUMENTS} documents.`);
  }

  const saved = [];
  let committedId = null;

  try {
    const video = await saveVideo(videoFile);
    saved.push(video.relativePath, video.posterPath);

    let logoPath = null;
    if (logoFile) {
      logoPath = await saveLogo(logoFile);
      saved.push(logoPath);
    }

    const documents = [];
    for (const file of documentFiles) {
      const document = await saveDocument(file);
      saved.push(document.relativePath);
      documents.push(document);
    }

    const db = await pool.connect();
    try {
      await db.query('BEGIN');
      let inserted = null;
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const slug = makeSlug(name);
        try {
          await db.query('SAVEPOINT insert_client');
          inserted = await db.query(
            `INSERT INTO clients (name, slug, logo_path, description, video_path, video_mime_type, is_active)
             VALUES ($1, $2, $3, $4, $5, $6, TRUE)
             RETURNING id`,
            [name, slug, logoPath, description, video.relativePath, video.mimeType]
          );
          await db.query('RELEASE SAVEPOINT insert_client');
          break;
        } catch (error) {
          await db.query('ROLLBACK TO SAVEPOINT insert_client');
          if (error.code === '23505' && attempt < 4) continue;
          throw error;
        }
      }
      if (!inserted) throw httpError(500, 'Could not generate a unique profile URL.');
      await insertDocuments(db, inserted.rows[0].id, documents);
      await db.query('COMMIT');
      committedId = inserted.rows[0].id;
    } catch (error) {
      await db.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      db.release();
    }
  } catch (error) {
    if (!committedId) await removeStored(saved);
    throw error;
  }

  const loaded = await loadClient(committedId);
  res.status(201).json({ success: true, data: loaded });
}

async function updateClient(req, res) {
  const id = parseId(req.params.id);
  const existing = await getRawClient(id);
  if (!existing) throw httpError(404, 'Client not found.');

  const name = parseName(req.body.name);
  const description = parseDescription(req.body.description);
  const isActive = parseOptionalBoolean(req.body.isActive, existing.is_active);
  const logoFile = req.files?.logo?.[0];
  const videoFile = req.files?.video?.[0];

  const saved = [];
  let newLogo = null;
  let newVideo = null;

  try {
    if (logoFile) {
      newLogo = await saveLogo(logoFile);
      saved.push(newLogo);
    }
    if (videoFile) {
      newVideo = await saveVideo(videoFile);
      saved.push(newVideo.relativePath, newVideo.posterPath);
    }

    await pool.query(
      `UPDATE clients
       SET name = $1,
           description = $2,
           is_active = $3,
           logo_path = $4,
           video_path = $5,
           video_mime_type = $6
       WHERE id = $7`,
      [
        name,
        description,
        isActive,
        newLogo || existing.logo_path,
        newVideo ? newVideo.relativePath : existing.video_path,
        newVideo ? newVideo.mimeType : existing.video_mime_type,
        id,
      ]
    );
  } catch (error) {
    await removeStored(saved);
    throw error;
  }

  if (newLogo && existing.logo_path && existing.logo_path !== newLogo) {
    await storage.remove(existing.logo_path);
  }
  if (newVideo && existing.video_path && existing.video_path !== newVideo.relativePath) {
    await storage.remove(existing.video_path);
    await storage.remove(posterKeyForVideo(existing.video_path));
  }

  const loaded = await loadClient(id);
  res.json({ success: true, data: loaded });
}

async function updateStatus(req, res) {
  const id = parseId(req.params.id);
  const isActive = parseRequiredBoolean(req.body.isActive);
  const result = await pool.query(
    'UPDATE clients SET is_active = $1 WHERE id = $2 RETURNING id',
    [isActive, id]
  );
  if (!result.rowCount) throw httpError(404, 'Client not found.');
  const loaded = await loadClient(id);
  res.json({ success: true, data: loaded });
}

async function deleteClient(req, res) {
  const id = parseId(req.params.id);
  const existing = await getRawClient(id);
  if (!existing) throw httpError(404, 'Client not found.');

  const documents = await pool.query('SELECT file_path FROM documents WHERE client_id = $1', [id]);
  await pool.query('DELETE FROM clients WHERE id = $1', [id]);
  await removeStored([
    existing.logo_path,
    existing.video_path,
    posterKeyForVideo(existing.video_path),
    ...documents.rows.map((row) => row.file_path),
  ]);
  res.json({ success: true, data: { id } });
}

async function addDocuments(req, res) {
  const clientId = parseId(req.params.id);
  const existing = await getRawClient(clientId);
  if (!existing) throw httpError(404, 'Client not found.');

  const files = req.files || [];
  if (!files.length) throw httpError(400, 'Choose at least one document.');

  const current = await documentCount(clientId);
  if (current + files.length > MAX_DOCUMENTS) {
    throw httpError(400, `A profile can have up to ${MAX_DOCUMENTS} documents.`);
  }

  const saved = [];
  let committed = false;
  try {
    const documents = [];
    for (const file of files) {
      const document = await saveDocument(file);
      saved.push(document.relativePath);
      documents.push(document);
    }

    const db = await pool.connect();
    try {
      await db.query('BEGIN');
      await insertDocuments(db, clientId, documents);
      await db.query('COMMIT');
      committed = true;
    } catch (error) {
      await db.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      db.release();
    }
  } catch (error) {
    if (!committed) await removeStored(saved);
    throw error;
  }

  const loaded = await loadClient(clientId);
  res.status(201).json({ success: true, data: loaded });
}

function logoMime(logoPath) {
  return LOGO_MIME[path.extname(logoPath).toLowerCase()] || 'application/octet-stream';
}

async function streamClientVideo(req, res) {
  const client = await getRawClient(parseId(req.params.id));
  if (!client) throw httpError(404, 'Client not found.');
  streamFile(req, res, storage.absolutePath(client.video_path), {
    mimeType: client.video_mime_type,
    inline: true,
  });
}

async function streamClientLogo(req, res) {
  const client = await getRawClient(parseId(req.params.id));
  if (!client?.logo_path) throw httpError(404, 'Logo not found.');
  streamFile(req, res, storage.absolutePath(client.logo_path), {
    mimeType: logoMime(client.logo_path),
    inline: true,
  });
}

module.exports = {
  listClients,
  getStats,
  getClient,
  createClient,
  updateClient,
  updateStatus,
  deleteClient,
  addDocuments,
  streamClientVideo,
  streamClientLogo,
};
