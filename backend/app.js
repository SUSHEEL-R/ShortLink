const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');

const urlRoutes = require('./routes/urlRoutes');
const { healthCheck, redirectToOriginalUrl } = require('./controllers/urlController');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

const app = express();

// Security headers configured so inline scripts/QR data URLs and frontend styles load cleanly
app.use(
  helmet({
    contentSecurityPolicy: false
  })
);
app.use(cors());
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: true }));

// Health endpoint at root for CI/CD & Docker health checks
app.get('/health', healthCheck);

// REST API routes
app.use('/api', urlRoutes);

// Serve static frontend dashboard
const frontendDir = path.resolve(__dirname, '../frontend');
app.use(express.static(frontendDir));

app.get('/', (_req, res) => {
  res.sendFile(path.join(frontendDir, 'index.html'));
});

// Avoid treating missing favicon as a shortCode lookup
app.get('/favicon.ico', (_req, res) => res.status(204).end());

// Short URL redirection route (must come after static & /api routes)
app.get('/:shortCode', redirectToOriginalUrl);

// 404 and error handling middleware
app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
