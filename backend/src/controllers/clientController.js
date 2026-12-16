const path = require('path');
const { pool } = require('../config/db');
const storage = require('../services/storage');
const { saveLogo, saveVideo, saveDocument, removeStored } = require('../services/uploads');
const { presentClient, presentVideo } = require('../utils/present');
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
const MAX_VIDEOS = 5;

const CLIENT_SUMMARY = `
  c.*,
  (SELECT COUNT(*)::int FROM documents d WHERE d.client_id = c.id) AS document_count,
  (SELECT COUNT(*)::int FROM videos v WHERE v.client_id = c.id) AS video_count,
  (SELECT COUNT(*)::int FROM feedback f WHERE f.client_id = c.id) AS feedback_count,
  (SELECT ROUND(AVG(f.rating)::numeric, 1) FROM feedback f WHERE f.client_id = c.id) AS average_rating
`;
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

function videoFilesFrom(req) {
  const files = req.files?.videos || req.files?.video || [];
  return Array.isArray(files) ? files : [];
}

async function loadClient(id) {
  const client = await getRawClient(id);
  if (!client) return null;
  const [documents, videos, feedback] = await Promise.all([
    pool.query('SELECT * FROM documents WHERE client_id = $1 ORDER BY created_at ASC, id ASC', [id]),
    pool.query('SELECT * FROM videos WHERE client_id = $1 ORDER BY sort_order ASC, id ASC', [id]),
    pool.query('SELECT * FROM feedback WHERE client_id = $1 ORDER BY created_at DESC, id DESC', [id]),
  ]);
  const presentedVideos = await Promise.all(videos.rows.map(async (row) => (
    presentVideo(row, await storage.exists(posterKeyForVideo(row.file_path)))
  )));
  return presentClient(client, documents.rows, presentedVideos, feedback.rows);
}

async function insertVideos(db, clientId, videos, startOrder) {
  for (let index = 0; index < videos.length; index += 1) {
    const video = videos[index];
    await db.query(
      `INSERT INTO videos (client_id, original_name, stored_name, file_path, mime_type, file_size, sort_order)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        clientId,
        video.originalName,
        video.storedName,
        video.relativePath,
        video.mimeType,
        video.fileSize,
        startOrder + index,
      ]
    );
  }
}

async function syncPrimaryVideo(db, clientId) {
  const first = await db.query(
    `SELECT file_path, mime_type
     FROM videos
     WHERE client_id = $1
     ORDER BY sort_order ASC, id ASC
     LIMIT 1`,
    [clientId]
  );
  const row = first.rows[0];
  await db.query(
    'UPDATE clients SET video_path = $1, video_mime_type = $2 WHERE id = $3',
    [row ? row.file_path : null, row ? row.mime_type : null, clientId]
  );
}

async function videoCount(clientId) {
  const result = await pool.query(
    'SELECT COUNT(*)::int AS count FROM videos WHERE client_id = $1',
    [clientId]
  );
  return result.rows[0].count;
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
    `SELECT ${CLIENT_SUMMARY}
     FROM clients c
     WHERE ($1 = '' OR strpos(lower(c.name), lower($1)) > 0)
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
       (SELECT COUNT(*)::int FROM videos) AS total_videos,
       (SELECT COUNT(*)::int FROM documents) AS total_documents`
  );
  const recent = await pool.query(
    `SELECT ${CLIENT_SUMMARY}
     FROM clients c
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
  const videoFiles = videoFilesFrom(req);
  const documentFiles = req.files?.documents || [];

  if (!videoFiles.length) throw httpError(400, 'Add at least one video.');
  if (videoFiles.length > MAX_VIDEOS) {
    throw httpError(400, `A profile can have up to ${MAX_VIDEOS} videos.`);
  }
  if (documentFiles.length > MAX_DOCUMENTS) {
    throw httpError(400, `A profile can have up to ${MAX_DOCUMENTS} documents.`);
  }

  const saved = [];
  let committedId = null;

  try {
    const videos = [];
    for (const file of videoFiles) {
      const video = await saveVideo(file);
      saved.push(video.relativePath, video.posterPath);
      videos.push(video);
    }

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
            [name, slug, logoPath, description, videos[0].relativePath, videos[0].mimeType]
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
      await insertVideos(db, inserted.rows[0].id, videos, 0);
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
  const videoFiles = videoFilesFrom(req);
  const currentVideos = await videoCount(id);
  if (currentVideos + videoFiles.length > MAX_VIDEOS) {
    throw httpError(400, `A profile can have up to ${MAX_VIDEOS} videos.`);
  }

  const saved = [];
  let newLogo = null;
  const newVideos = [];

  try {
    if (logoFile) {
      newLogo = await saveLogo(logoFile);
      saved.push(newLogo);
    }
    for (const file of videoFiles) {
      const video = await saveVideo(file);
      saved.push(video.relativePath, video.posterPath);
      newVideos.push(video);
    }

    const db = await pool.connect();
    try {
      await db.query('BEGIN');
      if (newVideos.length) await insertVideos(db, id, newVideos, currentVideos);
      await db.query(
        `UPDATE clients
         SET name = $1,
             description = $2,
             is_active = $3,
             logo_path = $4
         WHERE id = $5`,
        [name, description, isActive, newLogo || existing.logo_path, id]
      );
      await syncPrimaryVideo(db, id);
      await db.query('COMMIT');
    } catch (error) {
      await db.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      db.release();
    }
  } catch (error) {
    await removeStored(saved);
    throw error;
  }

  if (newLogo && existing.logo_path && existing.logo_path !== newLogo) {
    await storage.remove(existing.logo_path);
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
  const videos = await pool.query('SELECT file_path FROM videos WHERE client_id = $1', [id]);
  await pool.query('DELETE FROM clients WHERE id = $1', [id]);
  await removeStored([
    existing.logo_path,
    existing.video_path,
    posterKeyForVideo(existing.video_path),
    ...videos.rows.flatMap((row) => [row.file_path, posterKeyForVideo(row.file_path)]),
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

async function findVideo(clientId, videoId) {
  const result = await pool.query(
    'SELECT * FROM videos WHERE id = $1 AND client_id = $2',
    [videoId, clientId]
  );
  return result.rows[0] || null;
}

async function streamClientVideo(req, res) {
  const client = await getRawClient(parseId(req.params.id));
  if (!client?.video_path) throw httpError(404, 'Video not found.');
  streamFile(req, res, storage.absolutePath(client.video_path), {
    mimeType: client.video_mime_type,
    inline: true,
  });
}

async function streamClientVideoById(req, res) {
  const clientId = parseId(req.params.id);
  const video = await findVideo(clientId, parseId(req.params.videoId));
  if (!video) throw httpError(404, 'Video not found.');
  streamFile(req, res, storage.absolutePath(video.file_path), {
    mimeType: video.mime_type,
    inline: true,
  });
}

async function deleteVideo(req, res) {
  const clientId = parseId(req.params.id);
  const existing = await getRawClient(clientId);
  if (!existing) throw httpError(404, 'Client not found.');

  const video = await findVideo(clientId, parseId(req.params.videoId));
  if (!video) throw httpError(404, 'Video not found.');
  if (await videoCount(clientId) <= 1) {
    throw httpError(400, 'A profile needs at least one video.');
  }

  await pool.query('DELETE FROM videos WHERE id = $1', [video.id]);
  await syncPrimaryVideo(pool, clientId);
  await removeStored([video.file_path, posterKeyForVideo(video.file_path)]);
  const loaded = await loadClient(clientId);
  res.json({ success: true, data: loaded });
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
  streamClientVideoById,
  deleteVideo,
  streamClientLogo,
};
