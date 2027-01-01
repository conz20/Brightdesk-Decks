'use strict';

// Tab names are longer in many languages than in English. In a narrow window the last tabs went out of view.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const styles = fs.readFileSync(path.join(__dirname, '..', 'src', 'frame', 'frame-window.css'), 'utf8');
const narrow = styles.match(/@media \(max-width: 1199px\) \{ html\.bd-window :is\(\.bd-file, \.ribbon-tab\) \{([^}]*)\}/)?.[1] ?? '';

test('in a narrow window the tabs sit closer together and may use two lines', () => {
  assert.match(narrow, /flex: 0 1 auto;/);
  assert.match(narrow, /padding: 3px 4px 0;/);
});

test('a tab name on two lines fits the height of the tab', () => {
  const size = Number(narrow.match(/font-size: ([\d.]+)px;/)?.[1]);
  const line = Number(narrow.match(/line-height: ([\d.]+);/)?.[1]);
  // The tab is 36 pixels high, with 3 above the words and a 3 pixel line below them.
  assert.ok(2 * size * line <= 30, 'two lines are taller than the tab');
});
