import test from 'node:test';
import assert from 'node:assert/strict';
import { checkTemplate, fillFields, fillIn, pickSize, parseSize } from '../src/template.js';
import { TemplateError } from '../src/errors.js';
import { templates, tiny } from './helpers.js';

test('the example templates all pass the check', () => {
  assert.deepEqual([...templates.keys()].sort(), ['blog-cover', 'event', 'quote-card', 'spring-sale']);
});

test('sizes are read as width x height within limits', () => {
  assert.deepEqual(parseSize('1200x628'), { w: 1200, h: 628 });
  assert.equal(parseSize('10x10'), null);
  assert.equal(parseSize('5000x100'), null);
  assert.equal(parseSize('big'), null);
});

test('a broken template lists every problem at once', () => {
  const bad = { id: 'Bad Name', fields: { title: { type: 'video' } }, sizes: { huge: {}, '100x100': { layers: [{ type: 'text', x: 0, y: 0, w: 10, h: 'x', text: '{nope}' }] } } };
  try { checkTemplate(bad); assert.fail('should throw'); } catch (e) {
    assert.ok(e instanceof TemplateError);
    for (const bit of ['"id"', 'text, image or color', 'Size "huge"', '"h" should be a number', 'add a "font"', '{nope}']) assert.match(e.message, new RegExp(bit.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), bit);
  }
});

test('fields fill from data, then defaults', () => {
  const t = checkTemplate(tiny());
  assert.deepEqual(fillFields(t, { title: 'Hi' }), { title: 'Hi', brand: '#112233', photo: '' });
  assert.equal(fillFields(t, { brand: 'ff0000' }).brand, '#ff0000');
});

test('fields are checked', () => {
  const t = checkTemplate(tiny());
  assert.throws(() => fillFields(t, { titel: 'x' }), /no field called "titel"/);
  assert.throws(() => fillFields(t, { title: 'x'.repeat(41) }), /up to 40/);
  assert.throws(() => fillFields(t, { brand: 'red' }), /hex colour/);
});

test('fillIn and pickSize', () => {
  assert.equal(fillIn('{a} and {b}', { a: '1' }), '1 and ');
  const t = checkTemplate(tiny());
  assert.equal(pickSize(t), '200x100');
  assert.equal(pickSize(t, '100x100'), '100x100');
  assert.throws(() => pickSize(t, '300x300'), /Its sizes are: 200x100, 100x100/);
});
