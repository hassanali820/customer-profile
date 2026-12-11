const { execFile } = require('child_process');
const { httpError } = require('../middleware/errorHandler');

function run(command, args) {
  return new Promise((resolve, reject) => {
    execFile(command, args, { timeout: 20000 }, (error, stdout, stderr) => {
      if (error) {
        error.stderr = stderr;
        reject(error);
        return;
      }
      resolve(String(stdout || ''));
    });
  });
}

async function getVideoDuration(filePath) {
  let stdout;
  try {
    stdout = await run('ffprobe', [
      '-v', 'error',
      '-show_entries', 'format=duration',
      '-of', 'default=noprint_wrappers=1:nokey=1',
      filePath,
    ]);
  } catch {
    throw httpError(400, 'Could not read this video. Upload a valid MP4 or WebM file.');
  }

  const duration = Number.parseFloat(stdout.trim());
  if (!Number.isFinite(duration) || duration <= 0) {
    throw httpError(400, 'Could not read this video. Upload a valid MP4 or WebM file.');
  }
  return duration;
}

async function assertHasVideoStream(filePath) {
  let stdout = '';
  try {
    stdout = await run('ffprobe', [
      '-v', 'error',
      '-select_streams', 'v:0',
      '-show_entries', 'stream=codec_type',
      '-of', 'csv=p=0',
      filePath,
    ]);
  } catch {
    throw httpError(400, 'Could not read this video. Upload a valid MP4 or WebM file.');
  }

  if (!stdout.includes('video')) {
    throw httpError(400, 'The file does not contain a video track.');
  }
}

async function createPoster(videoAbsolute, posterAbsolute) {
  await run('ffmpeg', [
    '-y',
    '-i', videoAbsolute,
    '-frames:v', '1',
    '-vf', 'scale=1280:-2',
    posterAbsolute,
  ]);
}

module.exports = {
  getVideoDuration,
  assertHasVideoStream,
  createPoster,
};
