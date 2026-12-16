const fs = require('fs/promises');
const env = require('../config/env');
const storage = require('./storage');
const videoTools = require('./video');
const { posterKeyForVideo } = require('../utils/slug');
const { httpError } = require('../middleware/errorHandler');
const {
  assertLogo,
  assertVideo,
  assertDocument,
  randomStoredName,
  cleanOriginalName,
} = require('../utils/validators');

async function saveLogo(file) {
  const { ext } = assertLogo(file);
  return storage.moveUploadedFile(file.path, 'logos', randomStoredName(ext));
}

async function saveVideo(file) {
  const { ext, mime } = assertVideo(file);
  await videoTools.assertHasVideoStream(file.path);
  const duration = await videoTools.getVideoDuration(file.path);
  if (duration > env.maxVideoSeconds + 0.05) {
    throw httpError(400, `Introduction video must be ${env.maxVideoSeconds} seconds or shorter.`);
  }

  const storedName = randomStoredName(ext);
  const relativePath = await storage.moveUploadedFile(file.path, 'videos', storedName);
  const stat = await fs.stat(storage.absolutePath(relativePath));
  const posterPath = posterKeyForVideo(relativePath);
  const saved = {
    relativePath,
    mimeType: mime,
    posterPath,
    originalName: cleanOriginalName(file.originalname),
    storedName,
    fileSize: stat.size,
  };

  try {
    await videoTools.createPoster(storage.absolutePath(relativePath), storage.absolutePath(posterPath));
    return saved;
  } catch (error) {
    console.error('Could not create a video poster');
    await storage.remove(posterPath);
    return { ...saved, posterPath: null };
  }
}

async function saveDocument(file) {
  const { ext, mime, originalName } = assertDocument(file);
  const storedName = randomStoredName(ext);
  const relativePath = await storage.moveUploadedFile(file.path, 'documents', storedName);
  const stat = await fs.stat(storage.absolutePath(relativePath));
  return {
    originalName,
    storedName,
    relativePath,
    mimeType: mime,
    fileSize: stat.size,
  };
}

async function removeStored(keys) {
  const unique = [...new Set((keys || []).filter(Boolean))];
  await Promise.all(unique.map((key) => storage.remove(key)));
}

module.exports = {
  saveLogo,
  saveVideo,
  saveDocument,
  removeStored,
};
