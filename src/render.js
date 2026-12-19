// Draws a filled-in template as SVG. Text becomes shapes, measured with the
// real font, so the image is the same on every server and in the editor.
// No Node imports: the editor runs this in the browser.
import { fillIn, parseSize } from './template.js';
import { layoutText } from './text.js';
import { TemplateError } from './errors.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const r1 = (n) => Math.round(n * 10) / 10;
const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

// Colours may be hex codes or a field like {brand}. Anything else falls back.
function colour(v, values, fallback) {
  const c = fillIn(v, values).trim();
  return HEX.test(c) ? c : fallback;
}
const opacity = (v) => (v == null || v >= 1 ? '' : ` opacity="${Math.max(0, Number(v) || 0)}"`);

/**
 * @param {object} t        a checked template
 * @param {string} sizeKey  like "1080x1080"
 * @param {Record<string,string>} values  from fillFields
 * @param {{ fonts: import('./fonts.js').Fonts, images: Map<string, string> }} assets  images maps a src to a data: URI
 * @returns {string} SVG
 */
export function render(t, sizeKey, values, { fonts, images = new Map() }) {
  const size = parseSize(sizeKey);
  const spec = t.sizes[sizeKey];
  const out = [];
  const defs = [];
  let clip = 0;

  const bg = spec.background === 'transparent' ? null : colour(spec.background ?? '#FFFFFF', values, '#FFFFFF');
  if (bg) out.push(`<rect width="${size.w}" height="${size.h}" fill="${bg}"/>`);

  for (const l of spec.layers) {
    if (l.hidden || (l.showIf && !fillIn(`{${l.showIf}}`, values).trim())) continue;
    const { x, y, w, h } = l;
    const op = opacity(l.opacity);
    if (l.type === 'rect' || l.type === 'ellipse') {
      const fill = l.fill === 'none' ? 'none' : colour(l.fill ?? '#000000', values, '#000000');
      const stroke = l.stroke ? ` stroke="${colour(l.stroke, values, '#000000')}" stroke-width="${Number(l.strokeWidth) || 1}"` : '';
      if (l.type === 'rect') out.push(`<rect x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" rx="${r1(Math.min(Number(l.radius) || 0, w / 2, h / 2))}" fill="${fill}"${stroke}${op}/>`);
      else out.push(`<ellipse cx="${r1(x + w / 2)}" cy="${r1(y + h / 2)}" rx="${r1(w / 2)}" ry="${r1(h / 2)}" fill="${fill}"${stroke}${op}/>`);
    } else if (l.type === 'image') {
      const src = fillIn(l.src, values).trim();
      if (!src) continue;
      const uri = images.get(src);
      if (!uri) throw new TemplateError(`The picture "${src.length > 80 ? src.slice(0, 80) + '…' : src}" wasn't loaded.`);
      const fit = l.fit === 'contain' ? 'xMidYMid meet' : l.fit === 'stretch' ? 'none' : `${l.position === 'top' ? 'xMidYMin' : l.position === 'bottom' ? 'xMidYMax' : 'xMidYMid'} slice`;
      const id = `c${++clip}`;
      const radius = Math.min(Number(l.radius) || 0, w / 2, h / 2);
      defs.push(l.shape === 'circle'
        ? `<clipPath id="${id}"><ellipse cx="${r1(x + w / 2)}" cy="${r1(y + h / 2)}" rx="${r1(w / 2)}" ry="${r1(h / 2)}"/></clipPath>`
        : `<clipPath id="${id}"><rect x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" rx="${r1(radius)}"/></clipPath>`);
      out.push(`<g clip-path="url(#${id})"${op}><image x="${r1(x)}" y="${r1(y)}" width="${r1(w)}" height="${r1(h)}" preserveAspectRatio="${fit}" href="${esc(uri)}"/></g>`);
    } else if (l.type === 'text') {
      let text = fillIn(l.text, values);
      if (l.transform === 'upper') text = text.toUpperCase();
      if (l.transform === 'lower') text = text.toLowerCase();
      if (!text.trim()) continue;
      const font = fonts.pick(l.font, l.weight ?? 400, Boolean(l.italic));
      if (!font) throw new TemplateError(`The font "${l.font}" isn't loaded. Fonts you can use: ${fonts.list().map((f) => f.family).join(', ') || 'none'}.`);
      const lay = layoutText({ text, font, size: l.size, minSize: l.minSize, w, h, lines: l.lines, lineHeight: l.lineHeight, letterSpacing: l.letterSpacing });
      const ascent = (font.ascender / font.unitsPerEm) * lay.size;
      const descent = (-font.descender / font.unitsPerEm) * lay.size;
      const blockH = (lay.lines.length - 1) * lay.lineHeight + ascent + descent;
      let top = y;
      if (l.valign === 'middle') top = y + (h - blockH) / 2;
      else if (l.valign === 'bottom') top = y + h - blockH;
      const fill = colour(l.color ?? '#000000', values, '#000000');
      const d = lay.lines.map((line, i) => {
        let lx = x;
        if (l.align === 'center') lx = x + (w - line.width) / 2;
        else if (l.align === 'right') lx = x + w - line.width;
        return font.getPath(line.text, lx, top + ascent + i * lay.lineHeight, lay.size, { kerning: true, letterSpacing: l.letterSpacing ?? 0 }).toPathData(1);
      }).join('');
      if (d) out.push(`<path d="${d}" fill="${fill}"${op}/>`);
    }
  }
  const title = esc(t.name || t.id);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size.w}" height="${size.h}" viewBox="0 0 ${size.w} ${size.h}" role="img" aria-label="${title}"><title>${title}</title>${defs.length ? `<defs>${defs.join('')}</defs>` : ''}${out.join('')}</svg>`;
}

/** The picture sources a filled-in size needs, so they can be loaded first. */
export function imageSources(t, sizeKey, values) {
  return [...new Set(t.sizes[sizeKey].layers.filter((l) => l.type === 'image' && !l.hidden).map((l) => fillIn(l.src, values).trim()).filter(Boolean))];
}
