const http = require('http');
const fs = require('fs');
const path = require('path');
const apiHandler = require('./api/index');

const PORT = Number(process.env.PORT || 3000);
const PUBLIC_DIR = path.resolve(process.cwd(), 'public');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.csv': 'text/csv; charset=utf-8'
};

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  if (urlPath.startsWith('/api/')) {
    return apiHandler(req, res);
  }

  const relPath = urlPath.replace(/^\/+/, '');
  let targetPath = relPath ? path.resolve(PUBLIC_DIR, relPath) : path.join(PUBLIC_DIR, 'index.html');
  if (!targetPath.startsWith(PUBLIC_DIR)) {
    res.statusCode = 403;
    return res.end();
  }

  if (!fs.existsSync(targetPath) || fs.statSync(targetPath).isDirectory()) {
    const ext = path.extname(targetPath);
    if (ext && ext.toLowerCase() !== '.html') {
      res.statusCode = 404;
      return res.end();
    }
    targetPath = path.join(PUBLIC_DIR, 'index.html');
  }

  const ext = path.extname(targetPath).toLowerCase();
  res.statusCode = 200;
  res.setHeader('Content-Type', MIME_TYPES[ext] || 'application/octet-stream');
  fs.createReadStream(targetPath).pipe(res);
});

server.listen(PORT, () => {
  console.log(`NUMBER MANIA Node server running at http://localhost:${PORT}`);
});
