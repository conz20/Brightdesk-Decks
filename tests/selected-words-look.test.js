const assert = require('node:assert/strict');
const test = require('node:test');
const content = require('../src/slide-content.js');
const textStyle = require('../src/slide-text-style.js');

const box = (text, runs, look = {}) => ({ type: 'text', text, size: 24, runs, ...look });
const restyle = (item, start, end, changes) => textStyle.applyRunStyle(item, item.runs, start, end, changes);

// A small stand-in for the nodes of a text box being typed in.
const words = data => ({ nodeType: 3, nodeName: '#text', data, childNodes: [] });
const piece = (...kids) => ({ nodeType: 1, nodeName: 'SPAN', childNodes: kids });
const lineBreak = () => ({ nodeType: 1, nodeName: 'BR', childNodes: [] });
const range = (startContainer, startOffset, endContainer, endOffset) => ({
  startContainer,
  startOffset,
  endContainer,
  endOffset,
  collapsed: startContainer === endContainer && startOffset === endOffset
});

test('chosen words in the middle of one run get a look of their own', () => {
  const item = box('Hello big world');
  assert.deepEqual(restyle(item, 6, 9, { bold: true }), [{ text: 'Hello ' }, { text: 'big', bold: true }, { text: ' world' }]);
  // Inside a run that already has a look, the words keep the rest of it.
  const coloured = box('Hello big world', [{ text: 'Hello big world', colour: '#B3261E' }]);
  assert.deepEqual(restyle(coloured, 6, 9, { italic: true }), [
    { text: 'Hello ', colour: '#B3261E' },
    { text: 'big', colour: '#B3261E', italic: true },
    { text: ' world', colour: '#B3261E' }
  ]);
});

test('chosen words over three runs change only from start to end', () => {
  const item = box('one two three', [{ text: 'one ', bold: true }, { text: 'two ' }, { text: 'three', italic: true }]);
  assert.deepEqual(restyle(item, 2, 10, { colour: '#2B52C0' }), [
    { text: 'on', bold: true },
    { text: 'e ', bold: true, colour: '#2B52C0' },
    { text: 'two ', colour: '#2B52C0' },
    { text: 'th', italic: true, colour: '#2B52C0' },
    { text: 'ree', italic: true }
  ]);
});

test('a switch goes on when any chosen word is off, and off when all are on', () => {
  const item = box('one two', [{ text: 'one ', bold: true }, { text: 'two' }]);
  const mixed = textStyle.looksIn(item, item.runs, 0, 7);
  assert.equal(mixed.every(look => look.bold), false, 'some chosen words are not bold, so Bold makes them bold');
  const allOn = textStyle.looksIn(item, item.runs, 0, 3);
  assert.equal(allOn.every(look => look.bold), true, 'every chosen word is bold, so Bold takes it away');
  // A line break shows no look, so it does not count.
  const broken = box('one\ntwo', [{ text: 'one', bold: true }, { text: '\n' }, { text: 'two', bold: true }]);
  assert.equal(textStyle.looksIn(broken, broken.runs, 0, 7).every(look => look.bold), true);
  // The first look is the one the ribbon shows.
  assert.deepEqual(textStyle.looksIn(item, item.runs, 5, 7)[0], { font: undefined, size: 24, bold: false, italic: false, underline: false, colour: null });
});

test('words given the look of the box again leave no runs', () => {
  const item = box('Hello big world', [{ text: 'Hello ' }, { text: 'big', bold: true }, { text: ' world' }]);
  assert.equal(restyle(item, 6, 9, { bold: false }), undefined);
  // Neighbours that come to look the same join again.
  const two = box('aaa bbb', [{ text: 'aaa ', italic: true }, { text: 'bbb' }]);
  assert.deepEqual(restyle(two, 4, 7, { italic: true }), [{ text: 'aaa bbb', italic: true }]);
  // A bold box: words set back to bold keep nothing of their own.
  const bold = box('Hello', [{ text: 'He' }, { text: 'llo', bold: false }], { bold: true });
  assert.deepEqual(restyle(bold, 0, 5, { bold: false }), [{ text: 'Hello', bold: false }]);
  assert.equal(restyle(bold, 0, 5, { bold: true }), undefined);
});

test('a new size is kept for the chosen words, and a size of null goes back to the box', () => {
  const item = box('Big news');
  const runs = restyle(item, 0, 3, { size: 40 });
  assert.deepEqual(runs, [{ text: 'Big', size: 40 }, { text: ' news' }]);
  assert.equal(restyle({ ...item, runs }, 0, 3, { size: null }), undefined);
  assert.equal(restyle({ ...item, runs }, 0, 3, { size: 24 }), undefined, 'the size of the box is not kept twice');
  // Bigger and smaller step from the size of the first chosen word.
  assert.equal(textStyle.stepSize(textStyle.looksIn(item, runs, 0, 3)[0].size, 1), 44);
  // The theme colour is kept for words in a box with a colour, since it differs from the box.
  assert.deepEqual(restyle(box('ab', undefined, { colour: '#B3261E' }), 0, 1, { colour: null }), [{ text: 'a', colour: null }, { text: 'b' }]);
});

test('nothing changes when no words are chosen, and places past the words stop at their end', () => {
  const item = box('Hello', [{ text: 'He', bold: true }, { text: 'llo' }]);
  assert.deepEqual(restyle(item, 2, 2, { italic: true }), item.runs);
  assert.deepEqual(restyle(item, 3, 99, { italic: true }), [{ text: 'He', bold: true }, { text: 'l' }, { text: 'lo', italic: true }]);
  assert.equal(restyle(box('Hello'), 9, 12, { bold: true }), undefined);
});

test('the chosen words are counted in letters inside the box, and a selection outside it chooses nothing', () => {
  const first = words('Hello ');
  const second = words('big');
  const third = words('\n');
  const fourth = words('world');
  const root = { nodeType: 1, nodeName: 'DIV', childNodes: [piece(first), piece(second), third, piece(fourth)] };
  assert.deepEqual(textStyle.wordsAt(root, range(first, 2, fourth, 3)), { start: 2, end: 13 });
  // A point between nodes counts the letters of the nodes before it.
  assert.deepEqual(textStyle.wordsAt(root, range(root, 1, root, 3)), { start: 6, end: 10 });
  // A line break element counts as one letter.
  const lines = { nodeType: 1, nodeName: 'DIV', childNodes: [words('ab'), lineBreak(), words('cd')] };
  assert.deepEqual(textStyle.wordsAt(lines, range(lines.childNodes[2], 0, lines.childNodes[2], 2)), { start: 3, end: 5 });
  // Outside the box, or with only a cursor, no words are chosen.
  const elsewhere = words('Title words');
  assert.equal(textStyle.wordsAt(root, range(elsewhere, 0, fourth, 2)), null);
  assert.equal(textStyle.wordsAt(root, range(first, 1, elsewhere, 4)), null);
  assert.equal(textStyle.wordsAt(root, range(second, 1, second, 1)), null);
  assert.equal(textStyle.wordsAt(root, null), null);
});

test('a count of letters finds its place again, so the chosen words can be chosen again', () => {
  const first = words('Hello ');
  const second = words('big');
  const root = { nodeType: 1, nodeName: 'DIV', childNodes: [piece(first), piece(second)] };
  assert.deepEqual(textStyle.placeIn(root, 0), { node: first, offset: 0 });
  assert.deepEqual(textStyle.placeIn(root, 8), { node: second, offset: 2 });
  assert.deepEqual(textStyle.placeIn(root, 99), { node: root, offset: 2 });
  const start = textStyle.placeIn(root, 2);
  const end = textStyle.placeIn(root, 8);
  assert.deepEqual(textStyle.wordsAt(root, range(start.node, start.offset, end.node, end.offset)), { start: 2, end: 8 });
});

test('runs made for chosen words pass the checks of a saved text box', () => {
  const runs = restyle(box('Hello big world'), 6, 9, { bold: true, font: 'Lora', size: 32, colour: '#2B52C0', underline: true, italic: true });
  assert.equal(runs.map(run => run.text).join(''), 'Hello big world');
  assert.doesNotThrow(() => content.check({ type: 'text', ...content.begin('text', { text: 'Hello big world', runs }) }));
});
