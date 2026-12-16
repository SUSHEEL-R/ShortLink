const fs = require('fs');
const path = require('path');

const requiredFiles = [
  'backend/app.js',
  'backend/server.js',
  'backend/config/db.js',
  'backend/models/Url.js',
  'backend/controllers/urlController.js',
  'backend/routes/urlRoutes.js',
  'backend/middleware/validateUrl.js',
  'backend/middleware/errorHandler.js',
  'frontend/index.html',
  'frontend/style.css',
  'frontend/script.js'
];

const rootDir = path.resolve(__dirname, '..');
const missing = requiredFiles.filter((file) => !fs.existsSync(path.join(rootDir, file)));

if (missing.length > 0) {
  console.error('Build check failed. Missing files:', missing);
  process.exit(1);
}

console.log('Build check passed: all backend and frontend assets verified.');
