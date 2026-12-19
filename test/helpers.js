import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadFonts, loadTemplates } from '../src/library.js';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const templateDir = path.join(root, 'templates');
export const fonts = loadFonts(path.join(root, 'fonts'));
export const templates = loadTemplates(templateDir);

// A 1x1 red PNG.
export const PNG_1PX = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==', 'base64');

/** A small template for tests. */
export const tiny = () => ({
  id: 'tiny',
  name: 'Tiny <test>',
  fields: { title: { type: 'text', default: 'Hello', max: 40 }, brand: { type: 'color', default: '#112233' }, photo: { type: 'image', default: '' } },
  sizes: {
    '200x100': {
      background: '{brand}',
      layers: [
        { type: 'image', src: '{photo}', x: 0, y: 0, w: 100, h: 100 },
        { type: 'text', text: '{title}', x: 10, y: 10, w: 180, h: 80, font: 'Archivo', weight: 700, size: 40, minSize: 12, lines: 2, color: '#FFFFFF' },
      ],
    },
    '100x100': { layers: [{ type: 'rect', x: 0, y: 0, w: 100, h: 100, fill: '{brand}' }] },
  },
});
