// Loads the fonts and templates from their folders, for the server.
import fs from 'node:fs';
import path from 'node:path';
import opentype from 'opentype.js';
import { Fonts } from './fonts.js';
import { checkTemplate } from './template.js';

export function loadFonts(dir) {
  const fonts = new Fonts();
  for (const f of fs.readdirSync(dir).filter((n) => /\.(ttf|otf)$/i.test(n)).sort()) {
    const buf = fs.readFileSync(path.join(dir, f));
    fonts.add(opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length)));
  }
  return fonts;
}

export function loadTemplates(dir) {
  const templates = new Map();
  for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.json')).sort()) {
    let raw;
    try { raw = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch (e) { throw new Error(`templates/${f} isn't valid JSON: ${e.message}`); }
    const t = checkTemplate(raw);
    if (`${t.id}.json` !== f) throw new Error(`templates/${f} has the id "${t.id}". Name the file ${t.id}.json.`);
    templates.set(t.id, t);
  }
  return templates;
}
