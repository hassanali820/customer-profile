const express = require('express');
const { asyncHandler } = require('../middleware/errorHandler');
const profiles = require('../controllers/publicController');

const router = express.Router();

router.get('/profiles/:slug', asyncHandler(profiles.getProfile));
router.get('/profiles/:slug/response', asyncHandler(profiles.getOwnFeedback));
router.post('/profiles/:slug/response', asyncHandler(profiles.submitFeedback));
router.get('/profiles/:slug/video', asyncHandler(profiles.streamVideo));
router.get('/profiles/:slug/videos/:videoId', asyncHandler(profiles.streamVideoById));
router.get('/profiles/:slug/videos/:videoId/poster', asyncHandler(profiles.streamPosterById));
router.get('/profiles/:slug/logo', asyncHandler(profiles.streamLogo));
router.get('/profiles/:slug/poster', asyncHandler(profiles.streamPoster));
router.get('/profiles/:slug/documents/:documentId/download', asyncHandler(profiles.downloadDocument));

module.exports = router;
