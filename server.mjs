// Runs Mezzotint as a normal Node server, with the template editor at /.
//   PORT                      port to listen on (default 8080)
//   MEZZOTINT_API_KEYS        comma-separated keys; when set, requests need one
//   MEZZOTINT_SIGNING_SECRET  lets you make image links that work without a key (see the README)
//   MEZZOTINT_CACHE_SECONDS   how long browsers and email apps may keep an image (default 86400)
//   MEZZOTINT_WEB_IMAGES      set to 0 to refuse pictures from web addresses

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { createHandler, optionsFromEnv, nodeAdapter } from './src/handler.js';
import { loadFonts, loadTemplates } from './src/library.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf', '.txt': 'text/plain; charset=utf-8' };
// The editor runs the same drawing code in the browser.
export const BROWSER_SRC = ['errors.js', 'template.js', 'text.js', 'fonts.js', 'render.js'];

function inside(base, parts) {
  if (parts.some((p) => p === '..' || p.startsWith('.') || p === '')) return null;
  const file = path.join(base, ...parts);
  return file.startsWith(base + path.sep) ? file : null;
}

/** Maps an address to a file for the editor, or null. */
export function staticFile(urlPath, dirs) {
  let rel;
  try { rel = decodeURIComponent(urlPath.split('?')[0]); } catch { return null; }
  if (rel.endsWith('/')) rel += 'index.html';
  const parts = rel.split('/').filter(Boolean);
  if (parts[0] === 'src') return parts.length === 2 && BROWSER_SRC.includes(parts[1]) ? path.join(here, 'src', parts[1]) : null;
  if (rel === '/vendor/opentype.module.js') return require.resolve('opentype.js/dist/opentype.module.js');
  if (parts[0] === 'lib' && parts[1] === 'templates') return inside(dirs.templates, parts.slice(2));
  if (parts[0] === 'lib' && parts[1] === 'fonts') return parts.length === 3 && /\.(ttf|otf)$/i.test(parts[2]) ? inside(dirs.fonts, parts.slice(2)) : null;
  return inside(path.join(here, 'site'), parts);
}

export function manifest(dirs) {
  return {
    templates: fs.readdirSync(dirs.templates).filter((f) => f.endsWith('.json')).sort().map((f) => f.replace(/\.json$/, '')),
    fonts: fs.readdirSync(dirs.fonts).filter((f) => /\.(ttf|otf)$/i.test(f)).sort(),
  };
}

export function createServer(options = optionsFromEnv(), dirs = { templates: path.join(here, 'templates'), fonts: path.join(here, 'fonts') }, extra = {}) {
  const fonts = loadFonts(dirs.fonts);
  const templates = loadTemplates(dirs.templates);
  const api = nodeAdapter(createHandler({ ...options, ...extra, fonts, templates, templateDir: dirs.templates }));
  const server = http.createServer(async (req, res) => {
    try {
      const p = new URL(req.url, 'http://localhost').pathname;
      if (/^\/(api\/)?(v1\/|health)/.test(p)) return await api(req, res);
      if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { Allow: 'GET, HEAD' }); return res.end(); }
      if (p === '/lib/manifest.json') {
        res.writeHead(200, { 'Content-Type': TYPES['.json'], 'Cache-Control': 'no-cache' });
        return res.end(JSON.stringify(manifest(dirs)));
      }
      const file = staticFile(p, dirs);
      if (!file || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Not found.'); }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
      if (req.method === 'HEAD') return res.end();
      fs.createReadStream(file).pipe(res);
    } catch (e) {
      console.error(e);
      if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Something went wrong.');
    }
  });
  server.info = { templates: templates.size, fonts: fonts.list() };
  return server;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 8080;
  const options = optionsFromEnv();
  let server;
  try { server = createServer(options); } catch (e) { console.error(e.message); process.exit(1); }
  server.listen(port, process.env.HOST || '0.0.0.0', () => {
    console.log(`Mezzotint is running at http://localhost:${port}`);
    console.log(`  ${server.info.templates} templates and ${server.info.fonts.length} font families loaded.`);
    console.log(`  Try: http://localhost:${port}/v1/images/spring-sale.png?title=Linen%20shirt&price=%2448`);
    if (!options.keys.length) console.log('  No API keys set, so anyone who can reach this server can make images. Set MEZZOTINT_API_KEYS before putting it online.');
  });
}
