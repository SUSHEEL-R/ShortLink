const mongoose = require('mongoose');
const { customAlphabet } = require('nanoid');
const QRCode = require('qrcode');
const Url = require('../models/Url');
const { getDbStatus } = require('../config/db');

const generateShortCode = customAlphabet(
  '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ',
  6
);

const MAX_COLLISION_RETRIES = 5;
const CUSTOM_CODE_REGEX = /^[a-zA-Z0-9_-]{4,16}$/;

/**
 * Resolve base URL for generated short links.
 */
function resolveBaseUrl(req) {
  if (process.env.BASE_URL && process.env.BASE_URL.trim()) {
    return process.env.BASE_URL.trim().replace(/\/+$/, '');
  }
  return `${req.protocol}://${req.get('host')}`;
}

/**
 * Generate a QR code Data URL for a given link.
 */
async function buildQrCode(targetUrl) {
  return QRCode.toDataURL(targetUrl, {
    width: 240,
    margin: 2,
    color: {
      dark: '#0f172a',
      light: '#ffffff'
    }
  });
}

/**
 * GET /api/health & GET /health
 * Return service and database health status.
 */
function healthCheck(_req, res) {
  return res.status(200).json({
    status: 'ok',
    service: 'ShortLink',
    database: getDbStatus(),
    uptime: Math.round(process.uptime()),
    timestamp: new Date().toISOString()
  });
}

/**
 * POST /api/shorten
 * Create a new shortened URL with automatic collision handling.
 */
async function createShortUrl(req, res, next) {
  try {
    const originalUrl = req.validatedUrl;
    const rawCustomCode = req.body && req.body.customCode;
    const baseUrl = resolveBaseUrl(req);

    if (rawCustomCode !== undefined && rawCustomCode !== null && String(rawCustomCode).trim() !== '') {
      const customCode = String(rawCustomCode).trim();
      if (!CUSTOM_CODE_REGEX.test(customCode)) {
        return res.status(400).json({
          success: false,
          error: 'Custom code must be 4-16 characters (letters, numbers, - or _).'
        });
      }

      const existing = await Url.findOne({ shortCode: customCode }).lean();
      if (existing) {
        return res.status(409).json({
          success: false,
          error: `Short code "${customCode}" is already in use.`
        });
      }

      const shortUrl = `${baseUrl}/${customCode}`;
      const created = await Url.create({
        originalUrl,
        shortCode: customCode,
        shortUrl
      });
      const qrCode = await buildQrCode(shortUrl);

      return res.status(201).json({
        success: true,
        data: {
          ...created.toObject(),
          qrCode
        }
      });
    }

    let created = null;
    for (let attempt = 0; attempt < MAX_COLLISION_RETRIES; attempt += 1) {
      const shortCode = generateShortCode();
      const exists = await Url.exists({ shortCode });
      if (exists) {
        continue;
      }

      const shortUrl = `${baseUrl}/${shortCode}`;
      try {
        created = await Url.create({
          originalUrl,
          shortCode,
          shortUrl
        });
        break;
      } catch (err) {
        if (err.code === 11000 && attempt < MAX_COLLISION_RETRIES - 1) {
          continue;
        }
        throw err;
      }
    }

    if (!created) {
      return res.status(503).json({
        success: false,
        error: 'Unable to generate a unique short code. Please try again.'
      });
    }

    const qrCode = await buildQrCode(created.shortUrl);

    return res.status(201).json({
      success: true,
      data: {
        ...created.toObject(),
        qrCode
      }
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/urls
 * List all shortened URLs, newest first.
 */
async function getAllUrls(_req, res, next) {
  try {
    const urls = await Url.find({}).sort({ createdAt: -1 }).lean();
    return res.status(200).json({
      success: true,
      count: urls.length,
      data: urls
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/urls/:id
 * Fetch details and QR code for a single URL document.
 */
async function getUrlById(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid URL ID format.'
      });
    }

    const urlDoc = await Url.findById(id).lean();
    if (!urlDoc) {
      return res.status(404).json({
        success: false,
        error: 'Short URL not found.'
      });
    }

    const qrCode = await buildQrCode(urlDoc.shortUrl);

    return res.status(200).json({
      success: true,
      data: {
        ...urlDoc,
        qrCode
      }
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * DELETE /api/urls/:id
 * Delete a shortened URL by ID.
 */
async function deleteUrl(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid URL ID format.'
      });
    }

    const deleted = await Url.findByIdAndDelete(id).lean();
    if (!deleted) {
      return res.status(404).json({
        success: false,
        error: 'Short URL not found.'
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Short URL deleted successfully.',
      data: deleted
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/analytics
 * Aggregate total URLs, total clicks, top links, and recent links.
 */
async function getAnalytics(_req, res, next) {
  try {
    const [summaryAgg, topUrls, recentUrls, activeLinks] = await Promise.all([
      Url.aggregate([
        {
          $group: {
            _id: null,
            totalUrls: { $sum: 1 },
            totalClicks: { $sum: '$clicks' },
            averageClicks: { $avg: '$clicks' }
          }
        }
      ]),
      Url.find({}).sort({ clicks: -1, createdAt: -1 }).limit(5).lean(),
      Url.find({}).sort({ createdAt: -1 }).limit(5).lean(),
      Url.countDocuments({ clicks: { $gt: 0 } })
    ]);

    const summary = summaryAgg[0] || {
      totalUrls: 0,
      totalClicks: 0,
      averageClicks: 0
    };

    return res.status(200).json({
      success: true,
      data: {
        totalUrls: summary.totalUrls,
        totalClicks: summary.totalClicks,
        activeLinks,
        averageClicks: Number((summary.averageClicks || 0).toFixed(2)),
        topUrls,
        recentUrls
      }
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/qr/:shortCode
 * Generate a QR code Data URL for a stored short code.
 */
async function getQrByShortCode(req, res, next) {
  try {
    const { shortCode } = req.params;
    const urlDoc = await Url.findOne({ shortCode }).lean();
    if (!urlDoc) {
      return res.status(404).json({
        success: false,
        error: 'Short URL not found.'
      });
    }

    const qrCode = await buildQrCode(urlDoc.shortUrl);
    return res.status(200).json({
      success: true,
      data: {
        shortCode: urlDoc.shortCode,
        shortUrl: urlDoc.shortUrl,
        qrCode
      }
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /:shortCode
 * Increment click count, update lastAccessedAt, and redirect to originalUrl.
 */
async function redirectToOriginalUrl(req, res, next) {
  try {
    const { shortCode } = req.params;

    const urlDoc = await Url.findOneAndUpdate(
      { shortCode },
      {
        $inc: { clicks: 1 },
        $set: { lastAccessedAt: new Date() }
      },
      { new: true }
    ).lean();

    if (!urlDoc) {
      return res.status(404).json({
        success: false,
        error: 'Short URL not found.'
      });
    }

    return res.redirect(302, urlDoc.originalUrl);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  healthCheck,
  createShortUrl,
  getAllUrls,
  getUrlById,
  deleteUrl,
  getAnalytics,
  getQrByShortCode,
  redirectToOriginalUrl
};
