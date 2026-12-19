// Loads the pictures a template uses: from the template folder, from a data:
// address sent with the request, or from the web through safeFetch.
import fs from 'node:fs/promises';
import path from 'node:path';
import { safeFetch } from './safe-fetch.js';
import { TemplateError } from './errors.js';

const MAX = 10 * 1024 * 1024;

/** The picture type from its first bytes, or null when it isn't one Mezzotint can draw. */
export function sniff(buf) {
  if (buf.length < 12) return null;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.toString('ascii', 0, 4) === 'GIF8') return 'image/gif';
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  const head = buf.subarray(0, 512).toString('utf8').trimStart();
  if (/^(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)?<svg[\s>]/i.test(head)) return 'image/svg+xml';
  return null;
}

// SVG pictures can carry scripts and links to other files, so they're only allowed from the template folder.
function asDataUri(buf, src, fromTemplateFolder) {
  const type = sniff(buf);
  if (!type) throw new TemplateError(`"${short(src)}" isn't a PNG, JPG, WebP or GIF picture.`);
  if (type === 'image/svg+xml' && !fromTemplateFolder) throw new TemplateError(`"${short(src)}" is an SVG. Send PNG, JPG or WebP pictures; SVG works only for files in the template folder.`);
  return `data:${type};base64,${buf.toString('base64')}`;
}

const short = (s) => (s.length > 80 ? `${s.slice(0, 80)}…` : s);

/**
 * @param {string[]} sources
 * @param {{ templateDir: string, fetchFile?: typeof safeFetch, allowWeb?: boolean }} opts
 * @returns {Promise<Map<string, string>>}
 */
export async function loadImages(sources, { templateDir, fetchFile = safeFetch, allowWeb = true }) {
  const out = new Map();
  await Promise.all(sources.map(async (src) => {
    if (src.startsWith('data:')) {
      const m = /^data:image\/(png|jpeg|jpg|webp|gif);base64,([A-Za-z0-9+/=\s]+)$/.exec(src);
      if (!m) throw new TemplateError('A data: picture should be a base64 PNG, JPG, WebP or GIF.');
      const buf = Buffer.from(m[2], 'base64');
      if (buf.length > MAX) throw new TemplateError('A picture is over 10 MB.');
      out.set(src, asDataUri(buf, 'the data: picture', false));
      return;
    }
    if (/^https?:\/\//i.test(src)) {
      if (!allowWeb) throw new TemplateError('This server doesn\'t load pictures from the web. Send them as data: addresses instead.');
      let res;
      try { res = await fetchFile(src, { maxBytes: MAX }); } catch (e) {
        throw new TemplateError(`Couldn't load the picture "${short(src)}": ${e.message || 'no answer'}`);
      }
      if (res.status !== 200) throw new TemplateError(`Couldn't load the picture "${short(src)}": the server answered ${res.status}.`);
      out.set(src, asDataUri(res.body, src, false));
      return;
    }
    // A file in the template folder. No absolute paths, no going up, no hidden files.
    const rel = src.replace(/\\/g, '/');
    if (rel.startsWith('/') || rel.split('/').some((p) => p === '..' || p.startsWith('.') || p === '')) throw new TemplateError(`"${short(src)}" isn't a file Mezzotint can use. Use a web address or a path in the templates folder, like "assets/logo.png".`);
    const file = path.join(templateDir, rel);
    let buf;
    try { buf = await fs.readFile(file); } catch { throw new TemplateError(`Can't find the picture "${short(src)}" in the templates folder.`); }
    if (buf.length > MAX) throw new TemplateError(`"${short(src)}" is over 10 MB.`);
    out.set(src, asDataUri(buf, src, true));
  }));
  return out;
}
