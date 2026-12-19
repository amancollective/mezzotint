// The HTTP side of Mezzotint, independent of any server framework.
import crypto from 'node:crypto';
import { fillFields, pickSize, parseSize } from './template.js';
import { render, imageSources } from './render.js';
import { loadImages } from './images.js';
import { toPng, toJpg } from './raster.js';
import { verify } from './sign.js';
import { zip } from './zip.js';
import { TemplateError } from './errors.js';

const VERSION = '1.0.0';
const MAX_BODY = 15 * 1024 * 1024;
const RESERVED = new Set(['size', 'format', 'quality', 'scale', 'sig', 'key']);

class Lru {
  constructor(max) { this.max = max; this.map = new Map(); }
  get(k) { const v = this.map.get(k); if (v !== undefined) { this.map.delete(k); this.map.set(k, v); } return v; }
  set(k, v) { this.map.set(k, v); if (this.map.size > this.max) this.map.delete(this.map.keys().next().value); }
}

const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const etagOf = (buf) => `"${crypto.createHash('sha1').update(buf).digest('base64url').slice(0, 22)}"`;

/**
 * @param {{ templates: Map<string, object>, fonts: object, templateDir: string, keys?: string[], signingSecret?: string, cacheSeconds?: number, allowWebImages?: boolean, fetchFile?: Function }} o
 */
export function createHandler(o) {
  const { templates, fonts, templateDir, keys = [], signingSecret = '', cacheSeconds = 86400, allowWebImages = true, fetchFile } = o;
  const cache = new Lru(200);
  const cors = { 'Access-Control-Allow-Origin': '*' };
  const json = (status, data, extra = {}) => ({ status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...cors, ...extra }, body: JSON.stringify(data, null, 2) });

  function describe(t) {
    return { id: t.id, name: t.name, description: t.description || '', sizes: Object.keys(t.sizes), fields: Object.fromEntries(Object.entries(t.fields).map(([k, f]) => [k, { type: f.type ?? 'text', default: f.default ?? '', ...(f.max ? { max: f.max } : {}), ...(f.required ? { required: true } : {}) }])) };
  }

  async function make(t, size, data, format, quality, scale) {
    const values = fillFields(t, data);
    const key = JSON.stringify([t.id, size, values, format, quality, scale]);
    const hit = cache.get(key);
    if (hit) return hit;
    const images = await loadImages(imageSources(t, size, values), { templateDir, allowWeb: allowWebImages, ...(fetchFile ? { fetchFile } : {}) });
    const svg = render(t, size, values, { fonts, images });
    const body = format === 'svg' ? Buffer.from(svg) : format === 'jpg' ? toJpg(svg, quality, scale) : toPng(svg, scale);
    const out = { body, etag: etagOf(body) };
    cache.set(key, out);
    return out;
  }

  function options(src) {
    const format = String(src.format ?? 'png').toLowerCase().replace('jpeg', 'jpg');
    if (!['png', 'jpg', 'svg'].includes(format)) throw new TemplateError('"format" should be png, jpg or svg.');
    const quality = src.quality == null || src.quality === '' ? 88 : Number(src.quality);
    if (!(quality >= 30 && quality <= 100)) throw new TemplateError('"quality" should be between 30 and 100.');
    const scale = src.scale == null || src.scale === '' ? 1 : Number(src.scale);
    if (!(scale > 0 && scale <= 3)) throw new TemplateError('"scale" should be more than 0 and at most 3.');
    return { format, quality, scale };
  }

  const TYPES = { png: 'image/png', jpg: 'image/jpeg', svg: 'image/svg+xml; charset=utf-8' };

  return async function handle(req) {
    const url = new URL(req.url, 'http://localhost');
    const route = url.pathname.replace(/\/+$/, '').replace(/^\/api(?=\/)/, '') || '/';
    const method = (req.method || 'GET').toUpperCase();
    if (method === 'OPTIONS') return { status: 204, headers: { ...cors, 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Max-Age': '86400' }, body: '' };
    if (route === '/health') return json(200, { ok: true, name: 'mezzotint', version: VERSION, keys_required: keys.length > 0, templates: templates.size, fonts: fonts.list().map((f) => f.family) });

    const auth = String(req.headers?.authorization || '').replace(/^Bearer\s+/i, '') || url.searchParams.get('key') || '';
    const keyed = !keys.length || (auth && keys.some((k) => same(k, auth)));

    try {
      if (route === '/v1/templates' && method === 'GET') {
        if (!keyed) return json(401, { error: 'Send your API key in an "Authorization: Bearer ..." header.' });
        return json(200, { templates: [...templates.values()].map(describe) });
      }
      let m = /^\/v1\/templates\/([a-z0-9-]+)$/.exec(route);
      if (m && method === 'GET') {
        if (!keyed) return json(401, { error: 'Send your API key in an "Authorization: Bearer ..." header.' });
        const t = templates.get(m[1]);
        return t ? json(200, t) : json(404, { error: `There's no template called "${m[1]}".` });
      }

      // GET /v1/images/spring-sale.png?size=1080x1080&title=...
      m = /^\/v1\/images\/([a-z0-9-]+)\.(png|jpg|jpeg|svg)$/.exec(route);
      if (m && (method === 'GET' || method === 'HEAD')) {
        const signed = signingSecret && url.searchParams.has('sig') && verify(url.searchParams, signingSecret);
        if (!keyed && !signed) return json(401, { error: url.searchParams.has('sig') ? 'This link\'s signature doesn\'t match. Sign it again after changing any field.' : 'Send your API key, or use a signed link.' });
        const t = templates.get(m[1]);
        if (!t) return json(404, { error: `There's no template called "${m[1]}".` });
        const q = Object.fromEntries(url.searchParams);
        const opts = options({ ...q, format: m[2] });
        const size = pickSize(t, q.size);
        const data = Object.fromEntries(Object.entries(q).filter(([k]) => !RESERVED.has(k)));
        const img = await make(t, size, data, opts.format, opts.quality, opts.scale);
        const headers = { 'Content-Type': TYPES[opts.format], 'Cache-Control': `public, max-age=${cacheSeconds}`, ETag: img.etag, 'X-Content-Type-Options': 'nosniff', ...cors };
        if (opts.format === 'svg') headers['Content-Security-Policy'] = "default-src 'none'; img-src data:; style-src 'unsafe-inline'";
        const inm = req.headers?.['if-none-match'];
        if (inm && inm.split(',').map((s) => s.trim()).includes(img.etag)) return { status: 304, headers, body: '' };
        return { status: 200, headers, body: method === 'HEAD' ? '' : img.body };
      }

      // POST /v1/images { template, size | sizes, data, format }
      if (route === '/v1/images' && method === 'POST') {
        if (!keyed) return json(401, { error: auth ? 'That API key isn\'t one this server knows.' : 'Send your API key in an "Authorization: Bearer ..." header.' });
        const raw = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : String(req.body ?? '');
        if (raw.length > MAX_BODY) return json(413, { error: 'That request is too big. Send under 15 MB, or link to pictures instead of sending them.' });
        let body;
        try { body = JSON.parse(raw || '{}'); } catch { return json(400, { error: 'The body isn\'t valid JSON. Check for a missing comma or quote.' }); }
        if (!body || typeof body !== 'object') return json(400, { error: 'Send an object, like {"template": "spring-sale", "data": {"title": "Linen shirt"}}.' });
        const t = templates.get(String(body.template ?? ''));
        if (!t) return json(404, { error: body.template ? `There's no template called "${body.template}". See /v1/templates for the list.` : 'Say which "template" to use.' });
        const opts = options(body);
        let sizes = body.sizes ?? (body.size ? [body.size] : null);
        if (sizes === 'all') sizes = Object.keys(t.sizes);
        sizes = sizes ? [...new Set([].concat(sizes).map(String))] : [pickSize(t)];
        for (const s of sizes) pickSize(t, s);
        const data = body.data ?? {};
        if (typeof data !== 'object' || Array.isArray(data)) return json(400, { error: '"data" should be an object of field values, like {"title": "Linen shirt"}.' });

        const made = [];
        for (const s of sizes) made.push({ size: s, ...(await make(t, s, data, opts.format, opts.quality, opts.scale)) });
        const wantJson = /application\/json/.test(String(req.headers?.accept || '')) || body.as === 'json';
        if (wantJson) return json(200, { template: t.id, images: made.map((x) => ({ size: x.size, format: opts.format, data: `data:${TYPES[opts.format].split(';')[0]};base64,${x.body.toString('base64')}` })) });
        if (made.length === 1) return { status: 200, headers: { 'Content-Type': TYPES[opts.format], 'Content-Disposition': `inline; filename="${t.id}-${made[0].size}.${opts.format}"`, 'Cache-Control': 'no-store', ...cors }, body: made[0].body };
        const archive = zip(made.map((x) => ({ name: `${t.id}-${x.size}.${opts.format}`, data: x.body })));
        return { status: 200, headers: { 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="${t.id}.zip"`, 'Cache-Control': 'no-store', ...cors }, body: archive };
      }
      return json(404, { error: 'Nothing here. See /v1/templates, /v1/images and /health.' });
    } catch (e) {
      if (e instanceof TemplateError) return json(e.status || 400, { error: e.message });
      console.error(e);
      return json(500, { error: 'Something went wrong making that image.' });
    }
  };
}

const list = (v) => String(v || '').split(',').map((s) => s.trim()).filter(Boolean);

export function optionsFromEnv(env = process.env) {
  const seconds = Number(env.MEZZOTINT_CACHE_SECONDS);
  return {
    keys: list(env.MEZZOTINT_API_KEYS),
    signingSecret: env.MEZZOTINT_SIGNING_SECRET || '',
    cacheSeconds: Number.isFinite(seconds) && seconds >= 0 ? Math.floor(seconds) : 86400,
    allowWebImages: env.MEZZOTINT_WEB_IMAGES !== '0',
  };
}

export function nodeAdapter(handle) {
  return async (req, res) => {
    let body = '';
    if (req.method === 'POST') {
      const chunks = [];
      let size = 0;
      for await (const c of req) { size += c.length; if (size > MAX_BODY + 1) break; chunks.push(c); }
      body = Buffer.concat(chunks);
    }
    const out = await handle({ method: req.method, url: req.url, headers: req.headers, body });
    res.writeHead(out.status, out.headers);
    res.end(out.body);
  };
}

export { parseSize };
