const express = require('express');
const { asyncHandler } = require('../middleware/errorHandler');
const { requireAuth } = require('../middleware/auth');
const { uploadClientFiles, uploadClientUpdate, uploadDocuments } = require('../middleware/upload');
const clients = require('../controllers/clientController');

const router = express.Router();

router.use(requireAuth);
router.get('/stats', asyncHandler(clients.getStats));
router.get('/', asyncHandler(clients.listClients));
router.post('/', uploadClientFiles, asyncHandler(clients.createClient));
router.get('/:id/video', asyncHandler(clients.streamClientVideo));
router.get('/:id/videos/:videoId', asyncHandler(clients.streamClientVideoById));
router.delete('/:id/videos/:videoId', asyncHandler(clients.deleteVideo));
router.get('/:id/logo', asyncHandler(clients.streamClientLogo));
router.post('/:id/documents', uploadDocuments(), asyncHandler(clients.addDocuments));
router.get('/:id', asyncHandler(clients.getClient));
router.put('/:id', uploadClientUpdate, asyncHandler(clients.updateClient));
router.patch('/:id/status', asyncHandler(clients.updateStatus));
router.delete('/:id', asyncHandler(clients.deleteClient));

module.exports = router;
