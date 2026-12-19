'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');

test('slide shape renderer uses generated SVG path data and safe DOM attributes', () => {
  const source = fs.readFileSync(path.join(root, 'src/slide-shapes-renderer.js'), 'utf8');
  assert.match(source, /createElementNS\(SVG_NS, name\)/);
  assert.match(source, /geometry\.createShapePath/);
  assert.match(source, /COLOUR\.test\(shape\.fill\)/);
  assert.match(source, /d: createPath\(shape\)/);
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


test('selected shapes expose resize and rotation handles with pointer and keyboard interaction', () => {
  const source = fs.readFileSync(path.join(root, 'src/slide-shapes-renderer.js'), 'utf8');
  assert.match(source, /data-transform-handle/);
  assert.match(source, /pointerdown/);
  assert.match(source, /pointermove/);
  assert.match(source, /pointerup/);
  assert.match(source, /resizeShapeByKeyboard/);
  assert.match(source, /rotateShapeFromPointer/);
  assert.match(source, /groupTransform/);
});


test('connector renderer provides a visible line and accessible endpoint handles', () => {
  const source = fs.readFileSync(path.join(root, 'src/slide-shapes-renderer.js'), 'utf8');
  assert.match(source, /shape\.type === 'connector'/);
  assert.match(source, /createElement\('line'/);
  assert.match(source, /data-transform-handle/);
  assert.match(source, /slide-connector-endpoint/);
  assert.match(source, /slide-connector-arrow/);
  assert.match(source, /startX: gesture\.original\.startX/);
});

test('the audience never sees the dashed line of a chosen shape', () => {
  const source = fs.readFileSync(path.join(root, 'src/slide-shapes-renderer.js'), 'utf8');
  const rule = /const isChosen = ([^]*?);\n/.exec(source)[1];
  const isChosen = new Function(`return ${rule}`)();
  assert.equal(isChosen({ id: undefined }, { selectedId: undefined }), false);
  assert.equal(isChosen({ id: 'a' }, { selectedId: 'a' }), true);
  assert.equal(isChosen({ id: 'a' }, { selectedIds: ['b', 'a'] }), true);
  assert.equal(isChosen({ id: 'a' }, {}), false);
});
