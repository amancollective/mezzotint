import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { staticFile, manifest, createServer, BROWSER_SRC } from '../server.mjs';
import { root } from './helpers.js';

const dirs = { templates: path.join(root, 'templates'), fonts: path.join(root, 'fonts') };

test('the editor\'s files are served, and nothing else', () => {
  assert.equal(staticFile('/', dirs), path.join(root, 'site', 'index.html'));
  assert.equal(staticFile('/src/render.js', dirs), path.join(root, 'src', 'render.js'));
  assert.equal(staticFile('/src/handler.js', dirs), null);
  assert.equal(staticFile('/src/sign.js', dirs), null);
  assert.equal(staticFile('/lib/templates/spring-sale.json', dirs), path.join(dirs.templates, 'spring-sale.json'));
  assert.equal(staticFile('/lib/fonts/archivo-bold.ttf', dirs), path.join(dirs.fonts, 'archivo-bold.ttf'));
  assert.equal(staticFile('/lib/fonts/README.md', dirs), null);
  for (const bad of ['/../package.json', '/%2e%2e/package.json', '/lib/templates/../../server.mjs', '/.env', '/%E0%A4%A']) assert.equal(staticFile(bad, dirs), null, bad);
  assert.ok(BROWSER_SRC.every((f) => !['handler.js', 'images.js', 'safe-fetch.js', 'sign.js'].includes(f)));
});

test('the manifest lists templates and fonts', () => {
  const m = manifest(dirs);
  assert.ok(m.templates.includes('spring-sale'));
  assert.ok(m.fonts.includes('fraunces-bold.ttf'));
});

test('the server answers the editor and the API', async () => {
  const server = createServer({ keys: [], signingSecret: '', cacheSeconds: 60, allowWebImages: false });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const page = await fetch(`${base}/`);
    assert.equal(page.status, 200);
    assert.match(await page.text(), /Mezzotint/);
    assert.equal((await fetch(`${base}/lib/manifest.json`)).status, 200);
    const img = await fetch(`${base}/v1/images/quote-card.png`);
    assert.equal(img.headers.get('content-type'), 'image/png');
    assert.equal((await fetch(`${base}/package.json`)).status, 404);
    assert.equal((await fetch(`${base}/`, { method: 'POST' })).status, 405);
  } finally {
    server.close();
  }
});
