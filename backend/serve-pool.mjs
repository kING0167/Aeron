/**
 * Multi-worker local Laravel API pool for Windows development.
 *
 * Windows PHP's built-in `artisan serve` is single-threaded, so a slow request
 * (like waiting 10-30s for local Ollama AI or Semaphore SMS) blocks all other
 * Storefront, Admin, POS, and Live GPS requests.
 *
 * This script spawns 4 independent Laravel PHP workers (ports 8001-8004) and
 * exposes a least-connections reverse proxy on http://127.0.0.1:8000 so slow AI
 * turns never freeze Storefront or Admin & POS.
 */
import http from 'node:http';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PHP_BIN = process.env.PHP_BIN || 'C:\\xampp\\php\\php.exe';
const LISTEN_HOST = '127.0.0.1';
const LISTEN_PORT = 8000;
const WORKER_PORTS = [8001, 8002, 8003, 8004];

const workers = WORKER_PORTS.map((port) => ({
  port,
  inFlight: 0,
  proc: null,
}));

function startWorker(w) {
  const proc = spawn(
    PHP_BIN,
    ['artisan', 'serve', '--host=127.0.0.1', `--port=${w.port}`, '--no-reload'],
    { cwd: __dirname, stdio: ['ignore', 'pipe', 'pipe'] },
  );
  w.proc = proc;

  proc.stderr.on('data', (chunk) => {
    const msg = chunk.toString().trim();
    if (msg && !msg.includes('Development Server')) {
      process.stderr.write(`[worker:${w.port}] ${msg}\n`);
    }
  });

  proc.on('exit', (code) => {
    if (!shuttingDown) {
      process.stderr.write(`[worker:${w.port}] exited (${code}), restarting in 1s...\n`);
      setTimeout(() => startWorker(w), 1000);
    }
  });
}

let shuttingDown = false;
let rrCursor = 0;

for (const w of workers) {
  startWorker(w);
}

function pickWorker() {
  // Least-connections with round-robin tie-breaking
  let best = workers[rrCursor % workers.length];
  for (let i = 1; i < workers.length; i++) {
    const candidate = workers[(rrCursor + i) % workers.length];
    if (candidate.inFlight < best.inFlight) {
      best = candidate;
    }
  }
  rrCursor = (rrCursor + 1) % workers.length;
  return best;
}

const server = http.createServer((req, res) => {
  const worker = pickWorker();
  worker.inFlight++;

  let released = false;
  const release = () => {
    if (!released) {
      released = true;
      worker.inFlight = Math.max(0, worker.inFlight - 1);
    }
  };

  const proxyReq = http.request(
    {
      hostname: '127.0.0.1',
      port: worker.port,
      path: req.url,
      method: req.method,
      headers: {
        ...req.headers,
        host: `127.0.0.1:${LISTEN_PORT}`,
      },
    },
    (proxyRes) => {
      res.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
      proxyRes.pipe(res);
      proxyRes.on('end', release);
      proxyRes.on('close', release);
    },
  );

  proxyReq.on('error', (err) => {
    release();
    if (!res.headersSent) {
      res.writeHead(502, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ message: `Backend worker unavailable: ${err.message}` }));
    }
  });

  res.on('close', release);
  req.pipe(proxyReq);
});

server.listen(LISTEN_PORT, LISTEN_HOST, () => {
  console.log(`AERON Multi-Worker Laravel Pool ready on http://${LISTEN_HOST}:${LISTEN_PORT} (${WORKER_PORTS.length} PHP workers: ${WORKER_PORTS.join(', ')})`);
});

function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  server.close();
  for (const w of workers) {
    try {
      w.proc?.kill();
    } catch {
      // ignore
    }
  }
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
