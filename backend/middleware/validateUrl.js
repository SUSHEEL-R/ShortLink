const MAX_URL_LENGTH = 2048;

/**
 * Validate incoming URL payloads for POST /api/shorten.
 * Accepts either `originalUrl` or `url` in request body.
 */
function validateUrl(req, res, next) {
  const rawInput = req.body && (req.body.originalUrl ?? req.body.url);

  if (typeof rawInput !== 'string' || rawInput.trim().length === 0) {
    return res.status(400).json({
      success: false,
      error: 'Please provide a valid URL in originalUrl.'
    });
  }

  const trimmed = rawInput.trim();

  if (trimmed.length > MAX_URL_LENGTH) {
    return res.status(400).json({
      success: false,
      error: `URL must not exceed ${MAX_URL_LENGTH} characters.`
    });
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return res.status(400).json({
      success: false,
      error: 'Invalid URL format. Include http:// or https://.'
    });
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return res.status(400).json({
      success: false,
      error: 'Only http:// and https:// URLs are supported.'
    });
  }

  const hostname = parsed.hostname;
  if (!hostname || (!hostname.includes('.') && hostname !== 'localhost')) {
    return res.status(400).json({
      success: false,
      error: 'URL must contain a valid domain name.'
    });
  }

  req.validatedUrl = parsed.toString();
  return next();
}

module.exports = { validateUrl };
