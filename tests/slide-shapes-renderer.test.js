'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');

test('slide shape renderer uses generated SVG path data and safe DOM attributes', () => {
  const source = fs.readFileSync(path.join(root, 'src/slide-shapes-renderer.js'), 'utf8');
  assert.match(source, /createElementNS\(SVG_NS, 'path'\)/);
  assert.match(source, /geometry\.createShapePath/);
  assert.match(source, /COLOUR\.test\(shape\.fill\)/);
  assert.match(source, /path\.setAttribute\('d', pathData\)/);
  assert.doesNotMatch(source, /innerHTML|outerHTML/);
});

test('slide shape renderer provides keyboard-operable selection and an audience-safe decorative mode', () => {
  const source = fs.readFileSync(path.join(root, 'src/slide-shapes-renderer.js'), 'utf8');
  assert.match(source, /path\.setAttribute\('role', 'button'\)/);
  assert.match(source, /path\.setAttribute\('tabindex', '0'\)/);
  assert.match(source, /event\.key === 'Enter' \|\| event\.key === ' '/);
  assert.match(source, /options\.decorative === true/);
  assert.match(source, /aria-hidden/);
});
