const crypto = require('crypto');

function makeSlug(name) {
  const base = String(name || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50)
    .replace(/-+$/g, '');
  const suffix = crypto.randomBytes(3).toString('hex');
  return `${base || 'client'}-${suffix}`;
}

function posterKeyForVideo(videoKey) {
  if (!videoKey) return null;
  return videoKey.replace(/\.[^.]+$/, '.jpg');
}

module.exports = { makeSlug, posterKeyForVideo };
