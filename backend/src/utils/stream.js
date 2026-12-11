const fs = require('fs');

function encodeRFC5987(value) {
  return encodeURIComponent(value).replace(/['()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
}

function contentDisposition(type, filename) {
  const cleaned = String(filename || 'download').replace(/[\r\n]/g, '');
  const ascii = cleaned.replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_').trim() || 'download';
  return `${type}; filename="${ascii}"; filename*=UTF-8''${encodeRFC5987(cleaned)}`;
}

function streamFile(req, res, absolutePath, { mimeType, filename, inline = false }) {
  let stat;
  try {
    stat = fs.statSync(absolutePath);
  } catch (error) {
    if (error.code === 'ENOENT') {
      res.status(404).json({ success: false, message: 'File not found.' });
      return;
    }
    throw error;
  }
  const fileSize = stat.size;

  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Type', mimeType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, no-cache');
  if (filename) {
    res.setHeader('Content-Disposition', contentDisposition(inline ? 'inline' : 'attachment', filename));
  }

  const range = req.headers.range;
  if (!range) {
    res.status(200);
    res.setHeader('Content-Length', fileSize);
    const stream = fs.createReadStream(absolutePath);
    stream.on('error', () => res.destroy());
    req.on('close', () => stream.destroy());
    stream.pipe(res);
    return;
  }

  const match = /^bytes=(\d*)-(\d*)$/.exec(range);
  if (!match || (match[1] === '' && match[2] === '')) {
    res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
    return;
  }

  let start;
  let end;
  if (match[1] === '') {
    const suffix = Number.parseInt(match[2], 10);
    if (!Number.isFinite(suffix)) {
      res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
      return;
    }
    start = Math.max(fileSize - suffix, 0);
    end = fileSize - 1;
  } else {
    start = Number.parseInt(match[1], 10);
    end = match[2] ? Number.parseInt(match[2], 10) : fileSize - 1;
  }

  if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= fileSize) {
    res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
    return;
  }

  end = Math.min(end, fileSize - 1);
  res.status(206);
  res.setHeader('Content-Range', `bytes ${start}-${end}/${fileSize}`);
  res.setHeader('Content-Length', end - start + 1);
  const stream = fs.createReadStream(absolutePath, { start, end });
  stream.on('error', () => res.destroy());
  req.on('close', () => stream.destroy());
  stream.pipe(res);
}

module.exports = { streamFile };
