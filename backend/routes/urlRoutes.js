const express = require('express');
const {
  healthCheck,
  createShortUrl,
  getAllUrls,
  getUrlById,
  deleteUrl,
  getAnalytics,
  getQrByShortCode
} = require('../controllers/urlController');
const { validateUrl } = require('../middleware/validateUrl');

const router = express.Router();

router.get('/health', healthCheck);
router.post('/shorten', validateUrl, createShortUrl);
router.get('/urls', getAllUrls);
router.get('/urls/:id', getUrlById);
router.delete('/urls/:id', deleteUrl);
router.get('/analytics', getAnalytics);
router.get('/qr/:shortCode', getQrByShortCode);

module.exports = router;
