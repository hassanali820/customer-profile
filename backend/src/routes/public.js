const express = require('express');
const { asyncHandler } = require('../middleware/errorHandler');
const profiles = require('../controllers/publicController');

const router = express.Router();

router.get('/profiles/:slug', asyncHandler(profiles.getProfile));
router.get('/profiles/:slug/video', asyncHandler(profiles.streamVideo));
router.get('/profiles/:slug/logo', asyncHandler(profiles.streamLogo));
router.get('/profiles/:slug/poster', asyncHandler(profiles.streamPoster));
router.get('/profiles/:slug/documents/:documentId/download', asyncHandler(profiles.downloadDocument));

module.exports = router;
