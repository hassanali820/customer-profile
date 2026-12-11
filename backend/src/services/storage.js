const fs = require('fs/promises');
const path = require('path');
const env = require('../config/env');

const FOLDERS = ['tmp', 'logos', 'videos', 'documents'];

function absolutePath(relativeKey) {
  if (!relativeKey || typeof relativeKey !== 'string') {
    const error = new Error('Invalid file path');
    error.status = 400;
    throw error;
  }

  const normalized = relativeKey.replace(/\\/g, '/').replace(/^\/+/, '');
  if (normalized.includes('..')) {
    const error = new Error('Invalid file path');
    error.status = 400;
    throw error;
  }

  const root = path.resolve(env.uploadDir);
  const absolute = path.resolve(root, normalized);
  if (absolute !== root && !absolute.startsWith(root + path.sep)) {
    const error = new Error('Invalid file path');
    error.status = 400;
    throw error;
  }
  return absolute;
}

async function ensureDirs() {
  await Promise.all(FOLDERS.map((folder) => fs.mkdir(path.join(env.uploadDir, folder), { recursive: true })));
}

async function moveUploadedFile(tempPath, folder, filename) {
  const relativeKey = `${folder}/${filename}`;
  const destination = absolutePath(relativeKey);
  await fs.mkdir(path.dirname(destination), { recursive: true });
  try {
    await fs.rename(tempPath, destination);
  } catch (error) {
    if (error.code !== 'EXDEV') throw error;
    await fs.copyFile(tempPath, destination);
    await fs.unlink(tempPath).catch(() => {});
  }
  return relativeKey;
}

async function remove(relativeKey) {
  if (!relativeKey) return;
  try {
    await fs.unlink(absolutePath(relativeKey));
  } catch (error) {
    if (error.code !== 'ENOENT') {
      console.error(`Could not delete stored file ${relativeKey}`);
    }
  }
}

async function exists(relativeKey) {
  if (!relativeKey) return false;
  try {
    await fs.access(absolutePath(relativeKey));
    return true;
  } catch {
    return false;
  }
}

module.exports = {
  ensureDirs,
  absolutePath,
  moveUploadedFile,
  remove,
  exists,
};
