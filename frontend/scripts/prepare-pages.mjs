import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const project = process.argv[2];

if (!project || !['storefront', 'admin'].includes(project)) {
  console.error('Usage: node scripts/prepare-pages.mjs <storefront|admin>');
  process.exit(1);
}

const outDir = path.resolve(__dirname, '..', 'dist', project, 'browser');
if (!fs.existsSync(outDir)) {
  console.error(`Build output not found at ${outDir}`);
  process.exit(1);
}

const apiBaseUrl = (process.env.API_BASE_URL || '').trim().replace(/\/+$/, '');
const storefrontUrl = (process.env.STOREFRONT_URL || '').trim().replace(/\/+$/, '');

const envJs = [
  `window.__AERON_API_BASE_URL__ = ${JSON.stringify(apiBaseUrl)};`,
  `window.__AERON_STOREFRONT_URL__ = ${JSON.stringify(storefrontUrl)};`,
  '',
].join('\n');

fs.writeFileSync(path.join(outDir, 'env.js'), envJs, 'utf8');
fs.writeFileSync(path.join(outDir, '_redirects'), '/* /index.html 200\n', 'utf8');

if (project === 'admin') {
  const headers = [
    '/push-sw.js',
    '  Cache-Control: no-cache, no-store, must-revalidate',
    '  Service-Worker-Allowed: /',
    '',
    '/manifest.webmanifest',
    '  Content-Type: application/manifest+json; charset=utf-8',
    '  Cache-Control: no-cache',
    '',
  ].join('\n');
  fs.writeFileSync(path.join(outDir, '_headers'), headers, 'utf8');
}

console.log(`Prepared Cloudflare Pages output for "${project}" in ${outDir}`);
console.log(`  API_BASE_URL   = ${apiBaseUrl || '(relative /api/v1)'}`);
if (project === 'admin') {
  console.log(`  STOREFRONT_URL = ${storefrontUrl || '(auto localhost:4200)'}`);
}
