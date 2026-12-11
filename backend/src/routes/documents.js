const express = require('express');
const { asyncHandler } = require('../middleware/errorHandler');
const { requireAuth } = require('../middleware/auth');
const documents = require('../controllers/documentController');

const router = express.Router();

router.use(requireAuth);
router.get('/:id/download', asyncHandler(documents.downloadDocument));
router.delete('/:id', asyncHandler(documents.deleteDocument));

module.exports = router;
