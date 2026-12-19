// The Mezzotint template editor. It draws templates in the browser with the
// same code the server uses, so the preview matches the finished image.
import opentype from './vendor/opentype.module.js';
import { checkTemplate, fillFields, parseSize } from './src/template.js';
import { render, imageSources } from './src/render.js';
import { Fonts } from './src/fonts.js';

const $ = (s) => document.querySelector(s);
const state = { templates: new Map(), template: null, size: null, values: {}, images: new Map(), fonts: new Fonts(), svg: '' };

function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'text') e.textContent = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) e.append(kid);
  return e;
}

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 2200);
}

const toDataUri = (blob) => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(r.result);
  r.onerror = () => reject(r.error);
  r.readAsDataURL(blob);
});

async function loadFonts(files) {
  await Promise.all(files.map(async (f) => {
    const buf = await (await fetch(`lib/fonts/${f}`)).arrayBuffer();
    state.fonts.add(opentype.parse(buf));
  }));
}

// Pictures: files in the template folder, ones you pick, and web addresses that allow it.
async function loadImage(src) {
  if (state.images.has(src)) return;
  if (src.startsWith('data:')) { state.images.set(src, src); return; }
  const url = /^https?:\/\//i.test(src) ? src : `lib/templates/${src}`;
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(String(res.status));
    state.images.set(src, await toDataUri(await res.blob()));
  } catch {
    throw new Error(/^https?:/i.test(src) ? `This page couldn't load "${src}". Many sites block that; your Mezzotint server can still load it.` : `Can't find the picture "${src}" in the templates folder.`);
  }
}

async function draw() {
  const t = state.template;
  if (!t) return;
  try {
    const values = fillFields(t, state.values);
    await Promise.all(imageSources(t, state.size, values).map(loadImage));
    state.svg = render(t, state.size, values, { fonts: state.fonts, images: state.images });
    const box = $('#preview');
    box.innerHTML = state.svg;
    const { w, h } = parseSize(state.size);
    $('#dims').textContent = `${w} × ${h} pixels`;
    $('#problem').hidden = true;
    writeUse(values);
  } catch (e) {
    $('#problem').textContent = e.message;
    $('#problem').hidden = false;
  }
}

function fieldInput(name, f) {
  const type = f.type ?? 'text';
  const value = state.values[name] ?? f.default ?? '';
  const onChange = (v) => { state.values[name] = v; schedule(); };
  if (type === 'color') {
    return el('label', { class: 'field' }, name,
      el('span', { class: 'color-row' },
        el('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(value) ? value : '#000000', 'aria-label': `${name} colour`, oninput: (e) => { e.target.nextSibling.value = e.target.value.toUpperCase(); onChange(e.target.value.toUpperCase()); } }),
        el('input', { type: 'text', value, spellcheck: 'false', oninput: (e) => onChange(e.target.value) })));
  }
  if (type === 'image') {
    return el('div', { class: 'field' }, el('span', { class: 'label', text: name }),
      el('input', { type: 'text', value: value.startsWith('data:') ? '(your picture)' : value, 'aria-label': `${name} picture address`, spellcheck: 'false', onchange: (e) => onChange(e.target.value.trim()) }),
      el('label', { class: 'file' }, 'Choose a picture', el('input', {
        type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif',
        onchange: async (e) => {
          const file = e.target.files[0];
          if (!file) return;
          if (file.size > 10 * 1024 * 1024) { toast('That picture is over 10 MB.'); return; }
          const uri = await toDataUri(file);
          e.target.closest('.field').querySelector('input[type=text]').value = file.name;
          onChange(uri);
        },
      })));
  }
  const long = (f.max ?? 0) > 60 || String(value).length > 50;
  const attrs = { value, maxlength: f.max ?? 500, spellcheck: 'true', oninput: (e) => onChange(e.target.value) };
  return el('label', { class: 'field' }, name, long ? el('textarea', { ...attrs, rows: 3, text: value }) : el('input', { type: 'text', ...attrs }));
}

function showTemplate(t, keepValues = false) {
  state.template = t;
  if (!keepValues) state.values = {};
  if (!state.size || !t.sizes[state.size]) state.size = Object.keys(t.sizes)[0];
  $('#template-about').textContent = t.description || '';
  $('#sizes').replaceChildren(...Object.keys(t.sizes).map((s) => el('button', {
    type: 'button', role: 'tab', class: `tab${s === state.size ? ' on' : ''}`, 'aria-selected': String(s === state.size), text: s.replace('x', ' × '),
    onclick: () => { state.size = s; showTemplate(t, true); },
  })));
  $('#fields').replaceChildren(...Object.entries(t.fields).map(([name, f]) => fieldInput(name, f)));
  $('#json').value = JSON.stringify(t, null, 2);
  draw();
}

let timer;
const schedule = () => { clearTimeout(timer); timer = setTimeout(draw, 80); };

// What to send your own server for this image.
function writeUse(values) {
  const base = ($('#base').value.trim().replace(/\/+$/, '')) || 'https://your-mezzotint.example.com';
  const t = state.template;
  const q = new URLSearchParams({ size: state.size });
  const data = {};
  for (const [k, f] of Object.entries(t.fields)) {
    const v = values[k];
    if (v === (f.default ?? '') || String(v).startsWith('data:')) continue;
    q.set(k, v);
    data[k] = v;
  }
  state.use = {
    link: `${base}/v1/images/${t.id}.png?${q}`,
    curl: `curl ${base}/v1/images \\\n  -H "Authorization: Bearer YOUR_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d '${JSON.stringify({ template: t.id, sizes: 'all', format: 'png', data }).replace(/'/g, "'\\''")}' \\\n  -o ${t.id}.zip`,
  };
  $('#out-link').textContent = state.use.link;
  $('#out-curl').textContent = state.use.curl;
}

function download(blob, name) {
  const a = el('a', { href: URL.createObjectURL(blob), download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

$('#dl-svg').addEventListener('click', () => state.svg && download(new Blob([state.svg], { type: 'image/svg+xml' }), `${state.template.id}-${state.size}.svg`));
$('#dl-png').addEventListener('click', () => {
  if (!state.svg) return;
  const { w, h } = parseSize(state.size);
  const img = new Image();
  const url = URL.createObjectURL(new Blob([state.svg], { type: 'image/svg+xml' }));
  img.onload = () => {
    const c = el('canvas', { width: w, height: h });
    c.getContext('2d').drawImage(img, 0, 0, w, h);
    URL.revokeObjectURL(url);
    c.toBlob((b) => b && download(b, `${state.template.id}-${state.size}.png`), 'image/png');
  };
  img.onerror = () => { URL.revokeObjectURL(url); toast('Your browser couldn\'t make a PNG. Download the SVG instead.'); };
  img.src = url;
});
$('#dl-template').addEventListener('click', () => download(new Blob([$('#json').value], { type: 'application/json' }), `${state.template.id}.json`));
$('#apply').addEventListener('click', () => {
  try {
    const t = checkTemplate(JSON.parse($('#json').value));
    state.templates.set(t.id, t);
    if (![...$('#template').options].some((o) => o.value === t.id)) $('#template').append(el('option', { value: t.id, text: t.name || t.id }));
    $('#template').value = t.id;
    showTemplate(t, true);
    toast('Applied');
  } catch (e) {
    $('#problem').textContent = e instanceof SyntaxError ? `The JSON has a mistake: ${e.message}` : e.message;
    $('#problem').hidden = false;
  }
});
for (const b of document.querySelectorAll('[data-copy]')) b.addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(state.use[b.dataset.copy]); toast('Copied'); } catch { toast('Select the text and copy it'); }
});
$('#template').addEventListener('change', (e) => { state.size = null; showTemplate(state.templates.get(e.target.value)); });
$('#base').addEventListener('input', () => {
  try { localStorage.setItem('mezzotint-base', $('#base').value.trim()); } catch { /* private mode */ }
  if (state.template) writeUse(fillFields(state.template, state.values));
});

async function start() {
  try { $('#base').value = localStorage.getItem('mezzotint-base') || ''; } catch { /* private mode */ }
  try {
    const m = await (await fetch('lib/manifest.json')).json();
    await loadFonts(m.fonts);
    for (const id of m.templates) state.templates.set(id, checkTemplate(await (await fetch(`lib/templates/${id}.json`)).json()));
    $('#template').replaceChildren(...[...state.templates.values()].map((t) => el('option', { value: t.id, text: t.name || t.id })));
    const first = state.templates.get('spring-sale') ?? state.templates.values().next().value;
    $('#template').value = first.id;
    showTemplate(first);
  } catch (e) {
    $('#problem').textContent = `The editor couldn't load: ${e.message}`;
    $('#problem').hidden = false;
  }
  // When the editor is served by a Mezzotint server, links point back to it.
  fetch('health').then((r) => (r.ok ? r.json() : null)).then((j) => {
    if (j?.name === 'mezzotint' && !$('#base').value) { $('#base').value = location.origin; if (state.template) writeUse(fillFields(state.template, state.values)); }
  }).catch(() => {});
}
start();
