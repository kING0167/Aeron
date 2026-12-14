import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = path.resolve(process.cwd());
const STORAGE_DIR = path.resolve(ROOT, '..', 'backend', 'storage', 'app', 'public');
const API_HOST = '127.0.0.1';
const API_PORT = 8000;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
};

const COMPRESSIBLE = new Set(['.html', '.js', '.mjs', '.css', '.json', '.svg']);

function serveFile(req, res, filePath, cacheControl) {
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404);
      res.end('Not Found');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME[ext] || 'application/octet-stream';
    const acceptEnc = String(req.headers['accept-encoding'] || '');
    const useGzip = COMPRESSIBLE.has(ext) && acceptEnc.includes('gzip');

    const headers = {
      'Content-Type': contentType,
      'Cache-Control': cacheControl,
      Vary: 'Accept-Encoding',
    };
    if (useGzip) {
      headers['Content-Encoding'] = 'gzip';
    }

    res.writeHead(200, headers);
    const stream = fs.createReadStream(filePath);
    if (useGzip) {
      stream.pipe(zlib.createGzip({ level: 6 })).pipe(res);
    } else {
      stream.pipe(res);
    }
  });
}

function proxyToLaravel(req, res) {
  const proxyReq = http.request(
    {
      hostname: API_HOST,
      port: API_PORT,
      path: req.url,
      method: req.method,
      headers: {
        ...req.headers,
        host: `${API_HOST}:${API_PORT}`,
      },
    },
    (proxyRes) => {
      res.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
      proxyRes.pipe(res);
    },
  );

  proxyReq.on('error', (err) => {
    if (!res.headersSent) {
      res.writeHead(502, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ message: 'Backend unavailable', error: err.message }));
    }
  });

  req.pipe(proxyReq);
}

function startApp(name, distDir, port) {
  const indexHtml = path.join(distDir, 'index.html');
  const server = http.createServer((req, res) => {
    const rawUrl = req.url || '/';
    const cleanPath = decodeURIComponent(rawUrl.split('?')[0]);

    if (cleanPath.startsWith('/api/')) {
      proxyToLaravel(req, res);
      return;
    }

    if (cleanPath.startsWith('/storage/')) {
      const rel = cleanPath.replace(/^\/storage\//, '').replace(/\.\./g, '');
      const target = path.join(STORAGE_DIR, rel);
      serveFile(req, res, target, 'public, max-age=86400');
      return;
    }

    const candidate = path.join(distDir, cleanPath === '/' ? 'index.html' : cleanPath.replace(/^\/+/, ''));
    fs.stat(candidate, (err, stat) => {
      if (!err && stat.isFile()) {
        const isHashed = /\-[A-Z0-9]{8}\.(js|css)$/i.test(candidate);
        serveFile(req, res, candidate, isHashed ? 'public, max-age=31536000, immutable' : 'no-cache');
      } else {
        serveFile(req, res, indexHtml, 'no-cache');
      }
    });
  });

  server.listen(port, '127.0.0.1', () => {
    console.log(`[fast-serve] ${name} listening on http://127.0.0.1:${port} -> ${distDir}`);
  });
}

startApp('storefront', path.join(ROOT, 'dist', 'storefront', 'browser'), 4200);
startApp('admin', path.join(ROOT, 'dist', 'admin', 'browser'), 4201);
