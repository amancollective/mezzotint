import test from 'node:test';
import assert from 'node:assert/strict';
import { checkTemplate, fillFields } from '../src/template.js';
import { render, imageSources } from '../src/render.js';
import { layoutText, wrap } from '../src/text.js';
import { toPng, toJpg } from '../src/raster.js';
import { fonts, templates, tiny, PNG_1PX } from './helpers.js';

const uri = `data:image/png;base64,${PNG_1PX.toString('base64')}`;

test('fonts are found by family and nearest weight', () => {
  assert.ok(fonts.pick('Archivo', 700));
  assert.ok(fonts.pick('archivo', 650));
  assert.equal(fonts.pick('Comic Sans', 400), null);
  assert.deepEqual(fonts.list().map((f) => f.family).sort(), ['Archivo', 'Fraunces', 'Space Grotesk']);
});

test('text wraps, shrinks to fit, then ends with an ellipsis', () => {
  const font = fonts.pick('Archivo', 400);
  const fits = layoutText({ text: 'Short', font, size: 40, w: 400, h: 60, lines: 1 });
  assert.equal(fits.size, 40);
  assert.equal(fits.fits, true);
  const shrunk = layoutText({ text: 'A rather longer title here', font, size: 60, minSize: 20, w: 300, h: 80, lines: 1 });
  assert.ok(shrunk.size < 60 && shrunk.fits);
  const cut = layoutText({ text: 'Word '.repeat(40), font, size: 30, minSize: 30, w: 200, h: 70, lines: 2 });
  assert.equal(cut.fits, false);
  assert.equal(cut.lines.length, 2);
  assert.ok(cut.lines[1].text.endsWith('…'));
  assert.ok(cut.lines.every((l) => l.width <= 200.5));
  assert.deepEqual(wrap('a\n\nb', 100, (s) => s.length), ['a', '', 'b']);
  assert.ok(wrap('x'.repeat(30), 10, (s) => s.length).every((l) => l.length <= 10));
});

test('render makes SVG with text as shapes and escaped names', () => {
  const t = checkTemplate(tiny());
  const svg = render(t, '200x100', fillFields(t, { title: '<b>&' }), { fonts });
  assert.match(svg, /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" width="200" height="100"/);
  assert.match(svg, /<title>Tiny &lt;test&gt;<\/title>/);
  assert.ok(!svg.includes('<b>'));
  assert.match(svg, /<rect width="200" height="100" fill="#112233"\/>/);
  assert.match(svg, /<path d="M/);
  assert.ok(!svg.includes('<image'), 'an empty picture field draws nothing');
});

test('pictures are clipped to their box', () => {
  const t = checkTemplate(tiny());
  const values = fillFields(t, { photo: 'https://example.com/a.png' });
  assert.deepEqual(imageSources(t, '200x100', values), ['https://example.com/a.png']);
  assert.throws(() => render(t, '200x100', values, { fonts }), /wasn't loaded/);
  const svg = render(t, '200x100', values, { fonts, images: new Map([['https://example.com/a.png', uri]]) });
  assert.match(svg, /<clipPath id="c1"><rect/);
  assert.match(svg, /preserveAspectRatio="xMidYMid slice" href="data:image\/png;base64,/);
});

test('a missing font says which fonts there are', () => {
  const raw = tiny();
  raw.sizes['200x100'].layers[1].font = 'Nope';
  const t = checkTemplate(raw);
  assert.throws(() => render(t, '200x100', fillFields(t), { fonts }), /Fonts you can use: .*Archivo/);
});

test('PNG and JPG come out at the right size', () => {
  const t = checkTemplate(tiny());
  const svg = render(t, '200x100', fillFields(t), { fonts });
  const png = toPng(svg);
  assert.equal(png.subarray(1, 4).toString(), 'PNG');
  assert.equal(png.readUInt32BE(16), 200);
  assert.equal(png.readUInt32BE(20), 100);
  assert.equal(toPng(svg, 2).readUInt32BE(16), 400);
  const jpg = toJpg(svg, 80);
  assert.equal(jpg[0], 0xff);
  assert.equal(jpg[1], 0xd8);
});

test('every example template draws in every size', () => {
  for (const t of templates.values()) {
    for (const size of Object.keys(t.sizes)) {
      const images = new Map(imageSources(t, size, fillFields(t)).map((s) => [s, uri]));
      const svg = render(t, size, fillFields(t), { fonts, images });
      assert.ok(svg.length > 500, `${t.id} ${size}`);
    }
  }
});
