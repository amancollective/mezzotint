// Templates are plain JSON: fields you fill in, and one layout for each size.
// This file checks a template and fills in its fields from your data.
// It has no Node imports, so the template editor uses it in the browser too.
import { TemplateError } from './errors.js';

export const LAYER_TYPES = ['rect', 'ellipse', 'text', 'image'];
export const FIELD_TYPES = ['text', 'image', 'color'];
const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const SIZE = /^(\d{2,4})x(\d{2,4})$/;

export function parseSize(key) {
  const m = SIZE.exec(String(key));
  if (!m) return null;
  const w = Number(m[1]), h = Number(m[2]);
  return w >= 16 && h >= 16 && w <= 4000 && h <= 4000 ? { w, h } : null;
}

const num = (v, where, problems) => {
  if (typeof v !== 'number' || !Number.isFinite(v)) problems.push(`${where} should be a number.`);
};

/**
 * Checks a template and returns it with defaults filled in. Lists every problem at once.
 * @param {object} t  the parsed template JSON
 */
export function checkTemplate(t) {
  const problems = [];
  if (!t || typeof t !== 'object' || Array.isArray(t)) throw new TemplateError('A template should be one JSON object, between { and }.');
  if (!/^[a-z0-9][a-z0-9-]{0,59}$/.test(String(t.id ?? ''))) problems.push('"id" should be lower-case letters, numbers and dashes, like "spring-sale".');
  const fields = t.fields ?? {};
  if (typeof fields !== 'object' || Array.isArray(fields)) problems.push('"fields" should be an object, like {"title": {"type": "text"}}.');
  for (const [name, f] of Object.entries(fields)) {
    if (!/^[a-zA-Z][a-zA-Z0-9_]{0,39}$/.test(name)) problems.push(`Field "${name}": names should be letters, numbers and _, starting with a letter.`);
    if (!f || typeof f !== 'object') { problems.push(`Field "${name}" should be an object.`); continue; }
    if (!FIELD_TYPES.includes(f.type ?? 'text')) problems.push(`Field "${name}": "type" should be text, image or color.`);
    if (f.type === 'color' && f.default != null && !HEX.test(f.default)) problems.push(`Field "${name}": the default should be a hex colour like "#FFC83D".`);
  }
  const sizes = t.sizes;
  if (!sizes || typeof sizes !== 'object' || !Object.keys(sizes).length) problems.push('Add at least one size under "sizes", like "1080x1080".');
  for (const [key, s] of Object.entries(sizes || {})) {
    if (!parseSize(key)) { problems.push(`Size "${key}" should be width x height in pixels, like "1200x628", between 16 and 4000.`); continue; }
    if (!s || !Array.isArray(s.layers)) { problems.push(`Size "${key}" needs a list of "layers".`); continue; }
    if (s.background != null && !HEX.test(s.background) && !/^\{[a-zA-Z0-9_]+\}$/.test(s.background) && s.background !== 'transparent') problems.push(`Size "${key}": "background" should be a hex colour, a field like "{brand}", or "transparent".`);
    s.layers.forEach((l, i) => {
      const where = `Size "${key}", layer ${i + 1}${l?.name ? ` ("${l.name}")` : ''}`;
      if (!l || !LAYER_TYPES.includes(l.type)) { problems.push(`${where}: "type" should be rect, ellipse, text or image.`); return; }
      for (const k of ['x', 'y', 'w', 'h']) num(l[k], `${where}: "${k}"`, problems);
      if (l.type === 'text') {
        if (typeof l.text !== 'string') problems.push(`${where}: add the "text", like "{title}".`);
        if (!l.font) problems.push(`${where}: add a "font", like "Archivo".`);
        num(l.size, `${where}: "size"`, problems);
      }
      if (l.type === 'image' && typeof l.src !== 'string') problems.push(`${where}: add the picture's "src", like "{photo}" or "assets/logo.png".`);
      for (const ref of JSON.stringify(l).matchAll(/\{([a-zA-Z0-9_]+)\}/g)) if (!(ref[1] in fields)) problems.push(`${where} uses {${ref[1]}}, but there's no field with that name.`);
    });
  }
  if (problems.length) throw new TemplateError(`The template "${t.id ?? '?'}" needs a few fixes:\n- ${[...new Set(problems)].join('\n- ')}`);
  return { name: t.id, description: '', ...t, fields };
}

/**
 * Fills in a template's fields from your data, using the defaults for anything left out.
 * @returns {Record<string, string>}
 */
export function fillFields(t, data = {}) {
  const values = {};
  const unknown = Object.keys(data || {}).filter((k) => !(k in t.fields));
  if (unknown.length) throw new TemplateError(`The template "${t.id}" has no field called ${unknown.map((k) => `"${k}"`).join(', ')}. Its fields are: ${Object.keys(t.fields).join(', ') || 'none'}.`);
  for (const [name, f] of Object.entries(t.fields)) {
    let v = data?.[name] ?? f.default ?? '';
    v = String(v);
    const type = f.type ?? 'text';
    if (type === 'text') {
      const max = f.max ?? 500;
      if (v.length > max) throw new TemplateError(`"${name}" is ${v.length} characters long. This template allows up to ${max}.`);
      if (f.required && !v.trim()) throw new TemplateError(`"${name}" is needed for this template.`);
    }
    if (type === 'color') {
      if (/^[0-9a-f]{6}$/i.test(v)) v = `#${v}`;
      if (!HEX.test(v)) throw new TemplateError(`"${name}" should be a hex colour like #FFC83D.`);
    }
    if (type === 'image' && f.required && !v) throw new TemplateError(`"${name}" needs a picture.`);
    values[name] = v;
  }
  return values;
}

/** Replaces {field} in a string with its value. */
export const fillIn = (s, values) => String(s ?? '').replace(/\{([a-zA-Z0-9_]+)\}/g, (_, k) => values[k] ?? '');

/** The size to use: the one asked for, or the template's first. */
export function pickSize(t, size) {
  const keys = Object.keys(t.sizes);
  if (!size) return keys[0];
  if (!t.sizes[size]) throw new TemplateError(`The template "${t.id}" has no ${size} size. Its sizes are: ${keys.join(', ')}.`);
  return size;
}
