'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const objects = require('../src/slide-objects-service.js');
const textStyle = require('../src/slide-text-style.js');
const { openPpt, readStyle } = require('../src/ppt-file.js');

const FIXTURE = path.join(__dirname, 'fixtures/old-presentation.ppt');
const FONTS = ['Times New Roman', 'Calibri', 'Noto Sans CJK SC', 'Arial'];
const colourOf = value =>
  `#${[value & 255, (value >> 8) & 255, (value >> 16) & 255]
    .map(part => part.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()}`;
const about = { fonts: FONTS, colourOf };

// A paragraph run that says nothing but how many letters it covers.
function paragraphRun(count) {
  const run = Buffer.alloc(10);
  run.writeUInt32LE(count, 0);
  return run;
}
// A run of letters ([MS-PPT] TextCFRun): its count, then its masks and the looks they name, in the order of the file.
function letterRun(count, { bold, italic, underline, face, size, colour, position } = {}) {
  let mask = 0;
  let flags = 0;
  const parts = [];
  const short = value => Buffer.from([value & 255, value >> 8]);
  if (bold !== undefined) [mask, flags] = [mask | 1, flags | (bold ? 1 : 0)];
  if (italic !== undefined) [mask, flags] = [mask | 2, flags | (italic ? 2 : 0)];
  if (underline !== undefined) [mask, flags] = [mask | 4, flags | (underline ? 4 : 0)];
  if (mask & 0xffff) parts.push(short(flags));
  if (face !== undefined) [mask, parts[parts.length]] = [mask | 0x10000, short(face)];
  if (size !== undefined) [mask, parts[parts.length]] = [mask | 0x20000, short(size)];
  if (colour !== undefined) [mask, parts[parts.length]] = [mask | 0x40000, Buffer.from([...colour, 0xfe])];
  if (position !== undefined) [mask, parts[parts.length]] = [mask | 0x80000, short(position)];
  const head = Buffer.alloc(8);
  head.writeUInt32LE(count, 0);
  head.writeUInt32LE(mask, 4);
  return Buffer.concat([head, ...parts]);
}
const styleOf = (length, ...runs) => Buffer.concat([paragraphRun(length + 1), ...runs]);

// The old file with the style of some words written again. What is left of the old style is cleared.
function restyle(file, words, body) {
  const at = file.indexOf(Buffer.from(words, 'utf16le'));
  assert.ok(at > 0, `${words} is in the file`);
  const head = file.indexOf(Buffer.from([0, 0, 0xa1, 0x0f]), at);
  const size = file.readUInt32LE(head + 4);
  assert.ok(head - at < 200 && body.length <= size, `the new style of ${words} fits`);
  file.fill(0, head + 8, head + 8 + size);
  body.copy(file, head + 8);
}
const noteOf = file => openPpt(file).slides[2].objects.find(item => item.text === 'A note to the side');

test('two runs of words in different fonts are read as two runs', () => {
  const { look, runs } = readStyle(styleOf(11, letterRun(6, { face: 1, size: 20, position: 0 }), letterRun(6, { face: 3 })), 11, about);
  assert.deepEqual(look, { font: 'Calibri', size: 20 });
  assert.deepEqual(runs, [
    { count: 6, look: { font: 'Calibri', size: 20 } },
    { count: 6, look: { font: 'Arial' } }
  ]);
  const file = Buffer.from(fs.readFileSync(FIXTURE));
  restyle(file, 'A note to the side', styleOf(18, letterRun(7, { face: 1, size: 24, position: 0 }), letterRun(12, { face: 3 })));
  const box = noteOf(file);
  assert.deepEqual([box.type, box.font, box.size], ['text', 'Calibri', 24]);
  assert.deepEqual(box.runs, [{ text: 'A note ' }, { text: 'to the side', font: 'Arial' }]);
  objects.validateSlideObject(box);
});

test('three runs keep bold and colour, and a text box without a fill leaves the colour out as it does for the box', () => {
  const words = styleOf(18, letterRun(2, { bold: false }), letterRun(5, { bold: true, underline: true }), letterRun(12, { bold: false, colour: [0xc0, 0, 0] }));
  assert.deepEqual(
    readStyle(words, 18, about).runs.map(run => run.look),
    [{ bold: false }, { bold: true, underline: true }, { bold: false, colour: '#C00000' }]
  );
  // A box whose first words are not underlined is not underlined.
  assert.deepEqual(readStyle(words, 18, about).look, { bold: false });
  const file = Buffer.from(fs.readFileSync(FIXTURE));
  restyle(file, 'A note to the side', words);
  const box = noteOf(file);
  assert.deepEqual([box.fill, box.bold], [null, false]);
  assert.deepEqual(box.runs, [{ text: 'A ' }, { text: 'note ', bold: true, underline: true }, { text: 'to the side' }]);
  objects.validateSlideObject(box);
});

test('words with one look are read as before, with no runs', () => {
  const { look, runs } = readStyle(styleOf(5, letterRun(6, { italic: true, face: 1, size: 24 })), 5, about);
  assert.deepEqual(look, { italic: true, font: 'Calibri', size: 24 });
  assert.equal(runs.length, 1);
  const { slides } = openPpt(fs.readFileSync(FIXTURE));
  for (const slide of slides) {
    for (const item of slide.objects) assert.equal(item.runs, undefined);
    for (const part of Object.values(slide.textStyle || {})) assert.equal(part.runs, undefined);
  }
  const words = slides[2].objects.find(item => item.type === 'text');
  assert.deepEqual([words.text, words.size, words.italic, words.align], ['A note to the side', 24, true, 'center']);
});

test('a run that counts past the end of the words, or a style that ends early, is read safely', () => {
  const { runs } = readStyle(styleOf(11, letterRun(3, { face: 1 }), letterRun(5000, { face: 3 })), 11, about);
  assert.deepEqual(
    runs.map(run => run.count),
    [3, 5000]
  );
  const file = Buffer.from(fs.readFileSync(FIXTURE));
  restyle(file, 'A note to the side', styleOf(18, letterRun(2, { face: 1 }), letterRun(5000, { face: 3 })));
  assert.deepEqual(noteOf(file).runs, [{ text: 'A ' }, { text: 'note to the side', font: 'Arial' }]);
  // A style cut short in its second run keeps the first, and the words after it look like their box.
  const whole = styleOf(11, letterRun(3, { face: 1, size: 30 }), letterRun(9, { face: 3, size: 12 }));
  const short = readStyle(whole.subarray(0, whole.length - 3), 11, about);
  assert.deepEqual(short, { look: { font: 'Calibri', size: 30 }, runs: [{ count: 3, look: { font: 'Calibri', size: 30 } }] });
  // A run of no letters ends the reading instead of going round for ever.
  assert.equal(readStyle(styleOf(11, letterRun(0, { face: 1 }), letterRun(12, { face: 3 })), 11, about).runs.length, 1);
});

test('runs of a title go to the look of the title, and runs of a text box stay on the box', () => {
  const file = Buffer.from(fs.readFileSync(FIXTURE));
  const title = styleOf(11, letterRun(7, { bold: true, face: 1, size: 44 }), letterRun(5, { bold: false, face: 3, size: 120, colour: [0, 0x80, 0] }));
  restyle(file, 'Garden plan', title);
  restyle(file, 'A note to the side', styleOf(18, letterRun(7, { face: 1 }), letterRun(12, { face: 3, italic: true })));
  const [opening, , third] = openPpt(file).slides;
  assert.equal(opening.title, 'Garden plan');
  // The colour of a title belongs to the old background, so its runs leave it out too, and a size keeps to the sizes of a title.
  assert.deepEqual(opening.textStyle.title, {
    bold: true,
    size: 44,
    font: 'Calibri',
    runs: [{ text: 'Garden ' }, { text: 'plan', font: 'Arial', size: 96, bold: false }]
  });
  textStyle.validateTextStyle(opening.textStyle);
  assert.ok(!opening.objects.some(item => item.runs));
  const box = third.objects.find(item => item.text === 'A note to the side');
  assert.deepEqual(box.runs, [{ text: 'A note ' }, { text: 'to the side', font: 'Arial', italic: true }]);
  assert.equal(third.textStyle?.title?.runs, undefined);
});
