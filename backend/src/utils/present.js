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

function presentVideo(row, hasPoster) {
  return {
    id: row.id,
    name: row.original_name,
    mimeType: row.mime_type,
    fileSize: Number(row.file_size),
    hasPoster: Boolean(hasPoster),
    createdAt: row.created_at,
  };
}

function presentFeedback(row) {
  return {
    id: row.id,
    reviewerName: row.reviewer_name,
    companyName: row.company_name,
    comment: row.comment,
    rating: Number(row.rating),
    createdAt: row.created_at,
  };
}

function attachSummary(data, row) {
  if (row.document_count !== undefined && row.document_count !== null) {
    data.documentCount = Number(row.document_count);
  }
  if (row.video_count !== undefined && row.video_count !== null) {
    data.videoCount = Number(row.video_count);
    data.hasVideo = data.videoCount > 0;
  }
  if (row.feedback_count !== undefined && row.feedback_count !== null) {
    data.feedbackCount = Number(row.feedback_count);
    data.averageRating = row.average_rating === null || row.average_rating === undefined
      ? null
      : Number(row.average_rating);
  }
}

function presentClient(row, documents, videos, feedback) {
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

  attachSummary(data, row);

  if (documents) {
    data.documents = documents.map(presentDocument);
    data.documentCount = documents.length;
  }
  if (videos) {
    data.videos = videos;
    data.videoCount = videos.length;
    data.hasVideo = videos.length > 0;
  }
  if (feedback) {
    data.feedback = feedback.map(presentFeedback);
    data.feedbackCount = feedback.length;
    if (feedback.length) {
      const total = feedback.reduce((sum, item) => sum + Number(item.rating), 0);
      data.averageRating = Math.round((total / feedback.length) * 10) / 10;
    } else {
      data.averageRating = null;
    }
  }

  return data;
}

function presentPublicProfile(row, documents, videos, feedback) {
  const responses = (feedback || []).map(presentFeedback);
  const averageRating = responses.length
    ? Math.round((responses.reduce((sum, item) => sum + item.rating, 0) / responses.length) * 10) / 10
    : null;
  return {
    name: row.name,
    slug: row.slug,
    description: row.description,
    hasLogo: Boolean(row.logo_path),
    updatedAt: row.updated_at,
    videos,
    feedback: responses,
    feedbackCount: responses.length,
    averageRating,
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
  presentVideo,
  presentFeedback,
  presentClient,
  presentPublicProfile,
};
