const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');
const { initAndSeedDatabase } = require('./db/database');
const { handleAuthRoutes } = require('./routes/authRoutes');
const { handleClinicalRoutes } = require('./routes/clinicalRoutes');
const { handleOperationsRoutes } = require('./routes/operationsRoutes');
const { handleAdminRoutes } = require('./routes/adminRoutes');
const { sendJson } = require('./utils/httpHelpers');

initAndSeedDatabase();

const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png'
};

function serveStatic(res, reqPath) {
  const safePath = reqPath === '/' ? '/index.html' : reqPath;
  const fullPath = path.normalize(path.join(PUBLIC_DIR, safePath));
  if (!fullPath.startsWith(PUBLIC_DIR) || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
    return false;
  }
  const ext = path.extname(fullPath).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    'X-Content-Type-Options': 'nosniff'
  });
  fs.createReadStream(fullPath).pipe(res);
  return true;
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS'
    });
    return res.end();
  }

  const parsed = new URL(req.url || '/', 'http://localhost');
  const urlPath = parsed.pathname;

  try {
    if (req.method === 'GET' && urlPath === '/health') {
      return sendJson(res, 200, { status: 'UP', service: 'HMS Rumah Sakit Bhumi Waras (SQLite Relational)' });
    }

    if (urlPath.startsWith('/api/')) {
      if (await handleAuthRoutes(req, res, urlPath)) return;
      if (await handleClinicalRoutes(req, res, urlPath, parsed.searchParams)) return;
      if (await handleOperationsRoutes(req, res, urlPath)) return;
      if (await handleAdminRoutes(req, res, urlPath, parsed.searchParams)) return;
      return sendJson(res, 404, { error: 'NOT_FOUND', message: 'Endpoint API tidak ditemukan.' });
    }

    if (serveStatic(res, urlPath)) return;

    // Fallback ke SPA index.html
    serveStatic(res, '/index.html');
  } catch (err) {
    if (err.message === 'INVALID_JSON') {
      return sendJson(res, 400, { error: 'INVALID_JSON', message: 'Format JSON tidak valid.' });
    }
    return sendJson(res, 500, { error: 'INTERNAL_ERROR', message: err.message });
  }
});

const PORT = Number(process.env.PORT || 3000);
server.keepAliveTimeout = 60000;
server.listen(PORT, () => {
  console.log(`HMS Rumah Sakit Bhumi Waras berjalan di http://localhost:${PORT}`);
});
