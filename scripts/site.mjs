// Builds the template editor into dist/ for GitHub Pages: the site folder,
// the drawing code, the font reader, the fonts and the example templates.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { BROWSER_SRC, manifest } from '../server.mjs';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const require = createRequire(import.meta.url);
const out = path.resolve(root, process.argv[2] || 'dist');
const dirs = { templates: path.join(root, 'templates'), fonts: path.join(root, 'fonts') };
fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(path.join(root, 'site'), out, { recursive: true });
fs.mkdirSync(path.join(out, 'src'));
for (const f of BROWSER_SRC) fs.copyFileSync(path.join(root, 'src', f), path.join(out, 'src', f));
fs.mkdirSync(path.join(out, 'vendor'));
fs.copyFileSync(require.resolve('opentype.js/dist/opentype.module.js'), path.join(out, 'vendor', 'opentype.module.js'));
fs.mkdirSync(path.join(out, 'lib'));
fs.cpSync(dirs.templates, path.join(out, 'lib', 'templates'), { recursive: true });
fs.mkdirSync(path.join(out, 'lib', 'fonts'));
for (const f of manifest(dirs).fonts) fs.copyFileSync(path.join(dirs.fonts, f), path.join(out, 'lib', 'fonts', f));
fs.writeFileSync(path.join(out, 'lib', 'manifest.json'), JSON.stringify(manifest(dirs)));
fs.writeFileSync(path.join(out, '.nojekyll'), '');
console.log(`Built the editor into ${path.relative(process.cwd(), out) || out}.`);
