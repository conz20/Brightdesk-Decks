'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const JSZip = require('jszip');
const equations = require('../src/equations.js');
const icons = require('../src/vendor/tabler-icons/icons.js');
const objects = require('../src/slide-objects-service.js');
const outlines = require('../src/slide-outlines.js');
const slidesService = require('../src/slides-service.js');
const art = require('../src/slide-word-art.js');
const { exportOfficeFile, openOfficeFile } = require('../src/file-service.js');

test('every look of WordArt can be put on a slide, and leaves nothing of another look behind', () => {
  const slide = slidesService.createSlide({});
  const item = objects.createSlideObject(slide, 'wordart', { text: 'Hello' });
  for (const [, look] of art.STYLES) {
    objects.updateSlideObject(slide, item.id, look);
    for (const name of ['gradient', 'shadow', 'glow']) assert.equal(slide.objects[0][name] === undefined, look[name] === undefined);
  }
  assert.throws(() => objects.updateSlideObject(slide, item.id, { bend: 'sideways' }), /bend/);
});

test('every bend has a line for the letters, and straight words have none', () => {
  for (const [bend, , preset] of art.BENDS) {
    const line = art.lineOf(bend, 600, 240, 40);
    assert.equal(line === null, bend === 'none');
    if (line) assert.doesNotMatch(line, /NaN|undefined/);
    assert.equal(art.bendOf(preset), bend);
  }
});

test('an equation is drawn and becomes a real PowerPoint equation', () => {
  assert.match(equations.toMathml('a/b + sqrt(x)'), /<mfrac>.*<msqrt>/);
  const omml = equations.toOmml('x = (-b ± sqrt(b^2 - 4ac))/(2a) + sum_(i=1)^n x_i');
  for (const part of ['<m:f>', '<m:rad>', '<m:sSup>', '<m:nary>', '<m:sSub>']) assert.ok(omml.includes(part), part);
  for (const tag of ['e', 'num', 'den', 'r', 'nary', 'd']) assert.equal(omml.split(`<m:${tag}>`).length, omml.split(`</m:${tag}>`).length, tag);
  assert.match(equations.toMathml('"<script>"'), /&lt;script&gt;/);
  assert.equal(equations.isGood('a/'), false);
  assert.equal(equations.isGood(''), false);
  for (const [, words] of equations.KNOWN) assert.ok(equations.isGood(words));
});

test('the icons are ordinary drawings, work offline and hold no brands', () => {
  const all = Object.values(icons).flat();
  assert.ok(all.length > 5000);
  for (const [name, , way, filled] of all) {
    assert.ok(outlines.isWay(way) && (filled === undefined || outlines.isWay(filled)), name);
    assert.doesNotMatch(name, /^brand-/);
  }
  const slide = slidesService.createSlide({});
  const [, , way] = all.find(([name]) => name === 'heart');
  assert.equal(objects.createSlideObject(slide, 'drawn', { way, open: true, fill: null }).type, 'drawn');
  assert.ok(fs.existsSync(path.join(__dirname, '../src/vendor/tabler-icons/LICENSE')));
});

test('WordArt and equations survive a PowerPoint file', async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'decks-words-'));
  const file = path.join(folder, 'words.pptx');
  const slide = slidesService.createSlide({ title: 'Words' });
  const look = Object.fromEntries(Object.entries(art.STYLES[7][1]).filter(([, value]) => value !== undefined));
  objects.createSlideObject(slide, 'wordart', {
    text: 'Big & bright\nwords',
    ...look,
    bend: 'wave',
    x: 60,
    y: 200,
    size: 66
  });
  objects.createSlideObject(slide, 'wordart', {
    text: 'Edge',
    fill: null,
    stroke: '#2B52C0',
    strokeWidth: 3,
    x: 60,
    y: 420
  });
  objects.createSlideObject(slide, 'equation', {
    words: 'x^2 < "area" + 1/2',
    size: 28,
    colour: '#107C41'
  });
  try {
    await exportOfficeFile({ kind: 'slides', title: 'Words', slides: [slide] }, file);
    const zip = await JSZip.loadAsync(fs.readFileSync(file));
    const xml = await zip.file('ppt/slides/slide1.xml').async('string');
    assert.match(xml, /prstTxWarp prst="textWave1"/);
    assert.match(xml, /<a14:m><m:oMathPara/);
    const back = (await openOfficeFile(file)).slides[0].objects;
    assert.deepEqual(
      back.map(item => item.type),
      ['wordart', 'wordart', 'equation']
    );
    const [first, second, third] = back;
    assert.equal(first.text, 'Big & bright\nwords');
    assert.equal(first.bend, 'wave');
    assert.equal(first.size, 66);
    assert.deepEqual(first.gradient, look.gradient);
    assert.ok(first.shadow);
    assert.deepEqual([second.fill, second.stroke, second.strokeWidth], [null, '#2B52C0', 3]);
    assert.deepEqual([third.words, third.size, third.colour], ['x^2 < "area" + 1/2', 28, '#107C41']);
  } finally {
    fs.rmSync(folder, { recursive: true });
  }
});
