'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const JSZip = require('jszip');
const style = require('../src/slide-text-style');
const slides = require('../src/slides-service');
const { preparePresentation, prepareAudiencePresentation } = require('../src/presentation-session');
const { exportOfficeFile } = require('../src/file-service');

const exportFile = (file, payload) => exportOfficeFile(payload, file);

const layout = slides.getSlideLayoutDefinition('title-and-content');

test('text keeps the look of the slide layout until it is changed, and null goes back to it', () => {
  const slide = slides.createSlide({ title: 'One', body: 'Two' });
  assert.equal(style.readTextStyle(slide, 'title', layout.title).bold, true);
  assert.equal(style.readTextStyle(slide, 'body', layout.body).bold, false);
  assert.equal(style.readTextStyle(slide, 'body', layout.body).size, layout.body.fontSize);
  style.setTextStyle(slide, 'body', { italic: true, size: 28 });
  assert.deepEqual(slide.textStyle, { body: { italic: true, size: 28 } });
  style.setTextStyle(slide, 'body', { italic: null, size: null });
  assert.equal(slide.textStyle, undefined);
});

test('unknown parts, settings and values are refused when a presentation is opened', () => {
  for (const textStyle of [{ footer: {} }, { body: { size: 4000 } }, { body: { colour: 'red;background:url(x)' } }, { body: { script: 'x' } }, 'bold', null]) {
    assert.throws(() => slides.normalizePresentation({ slides: [{ title: 'One', textStyle }] }), /invalid text style/);
    assert.throws(() => preparePresentation({ slides: [{ title: 'One', textStyle }] }), /invalid slide/);
  }
});

test('a duplicated slide can be changed without changing the first one', () => {
  const first = style.setTextStyle(slides.createSlide({ title: 'One' }), 'title', { underline: true });
  const copy = slides.duplicateSlide(first);
  style.setTextStyle(copy, 'title', { underline: false });
  assert.equal(first.textStyle.title.underline, true);
});

test('the slide show gets the same text style as the editor', () => {
  const textStyle = { body: { list: 'number', align: 'right' } };
  const shown = prepareAudiencePresentation(preparePresentation({ slides: [{ title: 'One', body: 'Two', textStyle }] }));
  assert.deepEqual(shown.slides[0].textStyle, textStyle);
});

test('the PowerPoint file keeps the size, colour, lists, alignment and theme', async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'decks-style-'));
  try {
    const file = path.join(folder, 'styled.pptx');
    const slide = slides.createSlide({ title: 'Plan', body: 'First\nSecond' });
    style.setTextStyle(slide, 'title', { underline: true, align: 'center' });
    style.setTextStyle(slide, 'body', {
      list: 'bullet',
      size: 28,
      colour: '#1F7A4D',
      italic: true
    });
    await exportFile(file, {
      kind: 'slides',
      title: 'Plan',
      theme: 'midnight',
      slides: [slide]
    });
    const zip = await JSZip.loadAsync(fs.readFileSync(file));
    const xml = await zip.file('ppt/slides/slide1.xml').async('string');
    assert.match(xml, /sz="2800"/);
    assert.match(xml, /1F7A4D/);
    assert.match(xml, /i="1"/);
    assert.match(xml, /u="sng"/);
    assert.match(xml, /algn="ctr"/);
    assert.equal((xml.match(/<a:buChar/g) || []).length, 2);
    assert.match(xml, /<p:bg>.*242746/);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});

test('every slide box has the same space on its left and right', () => {
  for (const name of slides.SLIDE_LAYOUTS) {
    for (const part of Object.values(slides.getSlideLayoutDefinition(name))) assert.ok(Math.abs(part.x * 2 + part.w - 13.333) < 0.01, name);
  }
});
