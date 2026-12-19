import test from 'node:test';
import assert from 'node:assert/strict';
import { createHandler, optionsFromEnv } from '../src/handler.js';
import { sign, signUrl, verify } from '../src/sign.js';
import { fonts, templates, templateDir, PNG_1PX } from './helpers.js';

const fetchFile = async () => ({ status: 200, body: PNG_1PX });
const make = (o = {}) => createHandler({ templates, fonts, templateDir, fetchFile, ...o });
const get = (h, url, headers = {}) => h({ method: 'GET', url, headers });
const post = (h, body, headers = {}) => h({ method: 'POST', url: '/v1/images', headers, body: typeof body === 'string' ? body : JSON.stringify(body) });
const json = (r) => JSON.parse(r.body);

test('health and the template list', async () => {
  const h = make();
  const health = json(await get(h, '/health'));
  assert.equal(health.ok, true);
  assert.equal(health.templates, 4);
  const list = json(await get(h, '/v1/templates'));
  assert.equal(list.templates.length, 4);
  const sale = list.templates.find((t) => t.id === 'spring-sale');
  assert.deepEqual(sale.sizes, ['1080x1080', '1200x628', '1080x1920']);
  assert.equal(sale.fields.title.default, 'Linen shirt');
  assert.equal((await get(h, '/v1/templates/spring-sale')).status, 200);
  assert.equal((await get(h, '/v1/templates/nope')).status, 404);
});

test('GET makes an image from the address', async () => {
  const h = make();
  const r = await get(h, '/v1/images/spring-sale.png?size=1200x628&title=Wool%20coat&price=%24120');
  assert.equal(r.status, 200);
  assert.equal(r.headers['Content-Type'], 'image/png');
  assert.equal(r.body.readUInt32BE(16), 1200);
  assert.match(r.headers['Cache-Control'], /max-age=86400/);
  const again = await get(h, '/v1/images/spring-sale.png?size=1200x628&title=Wool%20coat&price=%24120', { 'if-none-match': r.headers.ETag });
  assert.equal(again.status, 304);
  const jpg = await get(h, '/v1/images/quote-card.jpg');
  assert.equal(jpg.headers['Content-Type'], 'image/jpeg');
  const svg = await get(h, '/v1/images/blog-cover.svg');
  assert.match(svg.headers['Content-Security-Policy'], /default-src 'none'/);
});

test('mistakes get plain answers', async () => {
  const h = make();
  assert.match(json(await get(h, '/v1/images/spring-sale.png?size=9x9')).error, /no 9x9 size/);
  assert.match(json(await get(h, '/v1/images/spring-sale.png?colour=red')).error, /no field called "colour"/);
  assert.match(json(await get(h, '/v1/images/spring-sale.png?scale=9')).error, /scale/);
  assert.equal((await get(h, '/v1/images/nope.png')).status, 404);
  assert.equal((await post(h, '{oops')).status, 400);
  assert.match(json(await post(h, { data: {} })).error, /Say which "template"/);
  assert.match(json(await post(h, { template: 'spring-sale', data: [] })).error, /"data" should be an object/);
});

test('POST makes one image, a zip of every size, or JSON', async () => {
  const h = make();
  const one = await post(h, { template: 'event', size: '1920x1080', data: { event: 'Launch night' } });
  assert.equal(one.headers['Content-Type'], 'image/png');
  assert.equal(one.body.readUInt32BE(16), 1920);
  const all = await post(h, { template: 'spring-sale', sizes: 'all', data: { photo: 'https://example.com/shirt.png' } });
  assert.equal(all.headers['Content-Type'], 'application/zip');
  assert.equal(all.body.readUInt32LE(0), 0x04034b50);
  for (const name of ['spring-sale-1080x1080.png', 'spring-sale-1200x628.png', 'spring-sale-1080x1920.png']) assert.ok(all.body.includes(Buffer.from(name)), name);
  const asJson = json(await post(h, { template: 'quote-card', sizes: ['1080x1080', '1080x1350'], format: 'jpg', as: 'json' }));
  assert.equal(asJson.images.length, 2);
  assert.match(asJson.images[0].data, /^data:image\/jpeg;base64,/);
});

test('API keys are needed when set', async () => {
  const h = make({ keys: ['k1', 'k2'] });
  assert.equal((await get(h, '/health')).status, 200);
  assert.equal((await get(h, '/v1/templates')).status, 401);
  assert.equal((await get(h, '/v1/templates', { authorization: 'Bearer k2' })).status, 200);
  assert.equal((await get(h, '/v1/images/event.png?key=k1')).status, 200);
  assert.equal((await post(h, { template: 'event' }, { authorization: 'Bearer nope' })).status, 401);
});

test('signed links work without a key, and break when changed', async () => {
  const secret = 'shh';
  const h = make({ keys: ['k1'], signingSecret: secret });
  const link = signUrl('https://img.example.com/v1/images/event.png?event=Launch%20night&size=1080x1080', secret);
  const path = link.replace('https://img.example.com', '');
  assert.equal((await get(h, path)).status, 200);
  assert.equal((await get(h, path.replace('Launch', 'Lunch'))).status, 401);
  assert.equal((await get(h, '/v1/images/event.png?sig=abc')).status, 401);
  const q = new URLSearchParams('b=2&a=1');
  q.set('sig', sign(new URLSearchParams('a=1&b=2'), secret));
  assert.equal(verify(q, secret), true, 'order of fields doesn\'t matter');
});

test('settings come from the environment', () => {
  const o = optionsFromEnv({ MEZZOTINT_API_KEYS: 'a, b', MEZZOTINT_CACHE_SECONDS: '60', MEZZOTINT_WEB_IMAGES: '0' });
  assert.deepEqual(o.keys, ['a', 'b']);
  assert.equal(o.cacheSeconds, 60);
  assert.equal(o.allowWebImages, false);
  assert.equal(optionsFromEnv({}).cacheSeconds, 86400);
});
