import test from 'node:test';
import assert from 'node:assert/strict';
import { sniff, loadImages } from '../src/images.js';
import { isPrivateAddress, safeFetch } from '../src/safe-fetch.js';
import { templateDir, PNG_1PX } from './helpers.js';

const pngUri = `data:image/png;base64,${PNG_1PX.toString('base64')}`;
const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>');

test('picture types are read from their first bytes', () => {
  assert.equal(sniff(PNG_1PX), 'image/png');
  assert.equal(sniff(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0])), 'image/jpeg');
  assert.equal(sniff(Buffer.from('GIF89a......')), 'image/gif');
  assert.equal(sniff(svg), 'image/svg+xml');
  assert.equal(sniff(Buffer.from('<html><body>hi</body></html>')), null);
});

test('pictures load from the template folder, data: addresses and the web', async () => {
  const web = async (url) => ({ status: 200, body: PNG_1PX, url });
  const got = await loadImages(['assets/linen-shirt.jpg', 'assets/fernwood-leaf.svg', pngUri, 'https://example.com/p.png'], { templateDir, fetchFile: web });
  assert.match(got.get('assets/linen-shirt.jpg'), /^data:image\/jpeg;base64,/);
  assert.match(got.get('assets/fernwood-leaf.svg'), /^data:image\/svg\+xml;base64,/);
  assert.match(got.get('https://example.com/p.png'), /^data:image\/png;base64,/);
});

test('paths outside the template folder are refused', async () => {
  for (const bad of ['../package.json', '/etc/passwd', 'assets/../../server.mjs', '.hidden.png', 'assets//x.png']) {
    await assert.rejects(loadImages([bad], { templateDir }), /isn't a file Mezzotint can use/, bad);
  }
});

test('SVG from the web is refused, and so are files that aren\'t pictures', async () => {
  await assert.rejects(loadImages(['https://example.com/x.svg'], { templateDir, fetchFile: async () => ({ status: 200, body: svg }) }), /SVG works only/);
  await assert.rejects(loadImages(['https://example.com/x.png'], { templateDir, fetchFile: async () => ({ status: 200, body: Buffer.from('<html>nope</html>') }) }), /isn't a PNG/);
  await assert.rejects(loadImages(['https://example.com/x.png'], { templateDir, fetchFile: async () => ({ status: 404, body: Buffer.alloc(0) }) }), /answered 404/);
  await assert.rejects(loadImages(['https://example.com/x.png'], { templateDir, allowWeb: false }), /doesn't load pictures from the web/);
  await assert.rejects(loadImages(['data:image/svg+xml;base64,PHN2Zy8+'], { templateDir }), /base64 PNG/);
});

test('private network addresses are refused', async () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '192.168.0.1', '169.254.169.254', '::1', 'fd00::1', '::ffff:127.0.0.1']) assert.equal(isPrivateAddress(ip), true, ip);
  for (const ip of ['8.8.8.8', '2606:4700::1111']) assert.equal(isPrivateAddress(ip), false, ip);
  await assert.rejects(safeFetch('http://127.0.0.1/x.png'), /bare IP/);
  await assert.rejects(safeFetch('file:///etc/passwd'), /Only web pages/);
  await assert.rejects(safeFetch('http://example.com:22/'), /usual web ports/);
  await assert.rejects(safeFetch('http://localhost/x.png'), /private|refused|local/i);
});
