'use strict';

// A button whose tip already names its keyboard shortcut must not show it twice,
// for example 'Comment on the chosen words (Ctrl+Alt+M) (Ctrl+Alt+M)'.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'frame', 'shortcuts.js'), 'utf8');

test('a shortcut is added to a tip only when the tip does not name it already', () => {
  assert.doesNotMatch(source, /button\.title = `\$\{button\.title \|\| captionOf\(button\)\} \(\$\{label\(keys\)\}\)`/);
  assert.match(source, /tip\.includes\(shown\) \? tip : `\$\{tip\} \$\{shown\}`/);
});
