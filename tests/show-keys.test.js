const assert = require('node:assert/strict');
const test = require('node:test');
const { createShowKeys } = require('../src/show-keys.js');

const show = (current = 2, total = 12) => {
  const sent = [];
  const keys = createShowKeys({
    position: () => ({ current, total }),
    send: control => sent.push(control),
    end: () => sent.push('end'),
    cover: colour => sent.push(colour),
    pointer: () => sent.push('pointer')
  });
  const press = (...names) => names.forEach(key => keys.press(typeof key === 'string' ? { key } : key));
  return { sent, press };
};

test('every key Microsoft lists for next and previous works', () => {
  for (const key of ['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter', 'n', 'N']) {
    const { sent, press } = show();
    press(key);
    assert.deepEqual(sent, [{ action: 'next' }], key);
  }
  for (const key of ['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace', 'p']) {
    const { sent, press } = show();
    press(key);
    assert.deepEqual(sent, [{ action: 'previous' }], key);
  }
});

test('a number and Enter goes to that slide, and a number past the end goes to the last', () => {
  const { sent, press } = show();
  press('1', '1', 'Enter', '4', 'Enter', '9', '9', 'Enter', 'Enter');
  assert.deepEqual(sent, [{ action: 'goTo', index: 10 }, { action: 'goTo', index: 3 }, { action: 'goTo', index: 11 }, { action: 'next' }]);
});

test('a number followed by something else is forgotten', () => {
  const { sent, press } = show();
  press('4', 'ArrowRight', 'Enter');
  assert.deepEqual(sent, [{ action: 'next' }, { action: 'next' }]);
});

test('Home and End go to the first and last slide', () => {
  const { sent, press } = show();
  press('Home', 'End');
  assert.deepEqual(sent, [
    { action: 'goTo', index: 0 },
    { action: 'goTo', index: 11 }
  ]);
});

test('B and W cover the screen, and the next key only takes the cover away', () => {
  const { sent, press } = show();
  press('b', 'ArrowRight', 'ArrowRight', 'w', ',', '.', 'b');
  assert.deepEqual(sent, ['black', null, { action: 'next' }, 'white', null, 'black', null]);
});

test('Escape ends the show, also from a covered screen, and Ctrl+H hides the pointer', () => {
  const { sent, press } = show();
  press('b', 'Escape', { key: 'h', ctrlKey: true });
  assert.deepEqual(sent, ['black', 'end', 'pointer']);
});

test('other keys with Ctrl, Command or Alt are left for the computer', () => {
  const { sent, press } = show();
  press({ key: 'p', ctrlKey: true }, { key: 'n', metaKey: true }, { key: 'Enter', altKey: true });
  assert.deepEqual(sent, []);
});
