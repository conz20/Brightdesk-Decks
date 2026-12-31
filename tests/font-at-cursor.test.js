const assert = require('node:assert/strict');
const test = require('node:test');
const textStyle = require('../src/slide-text-style.js');

// A small stand-in for the nodes of a text box being typed in.
const words = data => ({ nodeType: 3, nodeName: '#text', data, childNodes: [] });
const piece = (...kids) => ({ nodeType: 1, nodeName: 'SPAN', childNodes: kids });
const range = (startContainer, startOffset, endContainer = startContainer, endOffset = startOffset) => ({
  startContainer,
  startOffset,
  endContainer,
  endOffset,
  collapsed: startContainer === endContainer && startOffset === endOffset
});

test('the cursor is counted in letters from the start of the box, over its pieces', () => {
  const first = words('Hello ');
  const second = words('world');
  const root = piece(piece(first), piece(second));
  assert.equal(textStyle.cursorAt(root, range(first, 0)), 0);
  assert.equal(textStyle.cursorAt(root, range(second, 2)), 8);
  // Chosen words are not a cursor, and a cursor outside the box is none.
  assert.equal(textStyle.cursorAt(root, range(first, 1, second, 2)), null);
  assert.equal(textStyle.cursorAt(root, range(words('elsewhere'), 1)), null);
  assert.equal(textStyle.cursorAt(root, null), null);
});

test('with the cursor inside a word the look is for the whole word, as in PowerPoint', () => {
  assert.deepEqual(textStyle.wordAround('Hello big world', 7), { start: 6, end: 9 });
  assert.deepEqual(textStyle.wordAround('Hello big world', 1), { start: 0, end: 5 });
  // Words in other alphabets and with marks on their letters count too.
  assert.deepEqual(textStyle.wordAround('Привет мир', 2), { start: 0, end: 6 });
  assert.deepEqual(textStyle.wordAround('café au lait', 3), { start: 0, end: 4 });
  assert.deepEqual(textStyle.wordAround('room 2026 now', 7), { start: 5, end: 9 });
});

test('at the start or end of a word, or between words, the look waits for the words typed next', () => {
  for (const at of [0, 5, 6, 9, 15]) assert.equal(textStyle.wordAround('Hello big world', at), null, `at ${at}`);
  assert.equal(textStyle.wordAround('', 0), null);
  assert.equal(textStyle.wordAround('a, b', 2), null, 'after a comma');
});

test('typed letters are found only where the cursor was, with nothing else changed', () => {
  assert.equal(textStyle.typedAt('Hello world', 'Hello big world', 6), 4);
  assert.equal(textStyle.typedAt('Hello', 'Hello!', 5), 1);
  assert.equal(textStyle.typedAt('', 'Hi', 0), 2);
  // Typing somewhere else, taking words away, or changing other words is not typing at the cursor.
  assert.equal(textStyle.typedAt('Hello world', 'Hello worldX', 6), 0);
  assert.equal(textStyle.typedAt('Hello world', 'Hello', 5), 0);
  assert.equal(textStyle.typedAt('Hello world', 'Jello world!', 11), 0);
  assert.equal(textStyle.typedAt('Hello', 'Hello!', 9), 0);
});

test('the typed letters take the waiting look and the words around them keep theirs', () => {
  const box = { type: 'text', text: 'Hello big world', size: 24 };
  const at = 6;
  const added = textStyle.typedAt('Hello world', box.text, at);
  assert.deepEqual(textStyle.applyRunStyle(box, undefined, at, at + added, { font: 'Roboto', size: 40 }), [
    { text: 'Hello ' },
    { text: 'big ', font: 'Roboto', size: 40 },
    { text: 'world' }
  ]);
});
