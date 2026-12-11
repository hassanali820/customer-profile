const path = require('path');

function fileExtension(name) {
  return path.extname(name || '').replace('.', '').toUpperCase();
}

function presentDocument(row) {
  return {
    id: row.id,
    name: row.original_name,
    mimeType: row.mime_type,
    fileSize: Number(row.file_size),
    extension: fileExtension(row.original_name),
    createdAt: row.created_at,
  };
}

function presentClient(row, documents) {
  const data = {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    hasLogo: Boolean(row.logo_path),
    hasVideo: Boolean(row.video_path),
    videoMimeType: row.video_mime_type,
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };

  if (documents) {
    data.documents = documents.map(presentDocument);
    data.documentCount = documents.length;
  } else if (row.document_count !== undefined && row.document_count !== null) {
    data.documentCount = Number(row.document_count);
  }

  return data;
}

function presentPublicProfile(row, documents, hasPoster) {
  return {
    name: row.name,
    slug: row.slug,
    description: row.description,
    hasLogo: Boolean(row.logo_path),
    hasPoster: Boolean(hasPoster),
    videoMimeType: row.video_mime_type,
    updatedAt: row.updated_at,
    documents: documents.map((document) => ({
      id: document.id,
      name: document.original_name,
      mimeType: document.mime_type,
      fileSize: Number(document.file_size),
      extension: fileExtension(document.original_name),
    })),
  };
}

module.exports = {
  presentDocument,
  presentClient,
  presentPublicProfile,
};
