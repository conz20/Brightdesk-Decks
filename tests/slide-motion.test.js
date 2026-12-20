const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const JSZip = require('jszip');
const motion = require('../src/slide-motion.js');
const master = require('../src/slide-master.js');
const objects = require('../src/slide-objects-service.js');
const slides = require('../src/slides-service.js');
const session = require('../src/presentation-session.js');
const { exportOfficeFile, openOfficeFile } = require('../src/file-service.js');

function animated() {
  const slide = slides.createSlide({
    title: 'One',
    transition: { kind: 'push', seconds: 0.5 }
  });
  const add = (type, animate) => {
    const item = objects.createSlideObject(slide, type, {});
    if (animate) objects.updateSlideObject(slide, item.id, { animate });
    return item;
  };
  add('rectangle');
  add('text', { kind: 'fade', order: 5 }).text = 'Second';
  add('table', { kind: 'fly', order: 2 });
  add('ellipse', { kind: 'zoom', order: 5 });
  return slide;
}
async function thereAndBack(deck, look) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'decks-motion-'));
  const file = path.join(folder, 'deck.pptx');
  try {
    await exportOfficeFile({ kind: 'slides', title: 'Deck', theme: 'paper', ...deck }, file);
    await look?.(await JSZip.loadAsync(fs.readFileSync(file)));
    return await openOfficeFile(file);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

test('things with an effect come in one click at a time, and the rest are there from the start', () => {
  const slide = animated();
  assert.equal(motion.stepsOf(slide), 2);
  assert.deepEqual(
    [0, 1, 2].map(step => slide.objects.map(item => motion.isShown(slide, item, step))),
    [
      [true, false, false, false],
      [true, false, true, false],
      [true, true, true, true]
    ]
  );
});

test('the slide show goes through every step, forwards and back', () => {
  const list = [animated(), slides.createSlide({ title: 'Two' })];
  let at = { current: 0, step: 0 };
  const go = action => (at = motion.advance(at, list, { action }));
  assert.deepEqual(
    [go('next'), go('next'), go('next'), go('next')],
    [
      { current: 0, step: 1 },
      { current: 0, step: 2 },
      { current: 1, step: 0 },
      { current: 1, step: 0 }
    ]
  );
  assert.deepEqual(
    [go('previous'), go('previous')],
    [
      { current: 0, step: 2 },
      { current: 0, step: 1 }
    ]
  );
  assert.deepEqual(motion.advance(at, list, { action: 'goTo', index: 1 }), {
    current: 1,
    step: 0
  });
  assert.throws(() => motion.advance(at, list, { action: 'goTo', index: 9 }));
  assert.throws(() => motion.advance(at, list, { action: 'explode' }));
});

test('the order of effects can be changed', () => {
  const slide = animated();
  const [, text, table, ellipse] = slide.objects;
  motion.setEffect(slide, ellipse.id, null);
  assert.equal(ellipse.animate, undefined);
  motion.setEffect(slide, ellipse.id, 'wipe');
  assert.deepEqual(
    [table, text, ellipse].map(item => item.animate.order),
    [1, 2, 3],
    'a new effect comes last'
  );
  motion.moveEffect(slide, ellipse.id, -1);
  assert.deepEqual(
    [table, ellipse, text].map(item => item.animate.order),
    [1, 2, 3]
  );
  motion.moveEffect(slide, table.id, -1);
  assert.equal(table.animate.order, 1);
});

test('wrong transitions, effects and master settings are refused', () => {
  const withTransition = transition => () => slides.createSlide({ title: 'x', transition });
  assert.doesNotThrow(withTransition({ kind: 'morph', seconds: 2 }));
  for (const wrong of [{ kind: 'explode', seconds: 1 }, { kind: 'fade', seconds: 99 }, { kind: 'fade' }, 'fade'])
    assert.throws(withTransition(wrong), /transition/);
  const slide = animated();
  assert.throws(
    () =>
      objects.updateSlideObject(slide, slide.objects[0].id, {
        animate: { kind: 'spin', order: 1 }
      }),
    /effect/
  );
  const deck = value => () =>
    slides.normalizePresentation({
      slides: [slides.createSlide({ title: 'x' })],
      current: 0,
      modelVersion: slides.MODEL_VERSION,
      master: value
    });
  assert.doesNotThrow(deck({ background: '#FFF4CE', footer: 'Our shop', number: true }));
  for (const wrong of [{ background: 'red' }, { footer: 5 }, { number: 'yes' }, { script: 'x' }, []]) assert.throws(deck(wrong), /master/);
});

test('the slide master changes the colours of every slide without changing the theme', () => {
  assert.deepEqual(master.lookOf(undefined, 'midnight'), {
    background: '#242746',
    ink: '#FFFFFF',
    titleInk: '#FFFFFF'
  });
  assert.deepEqual(master.lookOf({ background: '#FFF4CE', titleColour: '#B24A00' }, 'paper'), { background: '#FFF4CE', ink: '#1F1F24', titleInk: '#B24A00' });
  const words = master.footerOf({ footer: 'Shop', number: true, date: true, skipTitle: true }, { layout: 'title-and-content' }, 3, new Date(2026, 11, 20));
  assert.deepEqual([words.middle, words.right], ['Shop', '4']);
  assert.match(words.left, /2026/);
  assert.equal(master.footerOf({ footer: 'Shop', skipTitle: true }, { layout: 'title-slide' }, 0), null);
  assert.equal(master.footerOf({}, {}, 0), null);
});

test('the audience is given the effects and the master, and matching names only for Morph', () => {
  const first = animated();
  const second = slides.duplicateSlide(first);
  second.transition = { kind: 'morph', seconds: 1 };
  const show = session.preparePresentation({
    slides: [first, second],
    master: { footer: 'Shop' }
  });
  assert.equal(show.step, 0);
  const audience = session.prepareAudiencePresentation(show);
  assert.deepEqual(audience.master, { footer: 'Shop' });
  assert.deepEqual(audience.slides[0].transition, first.transition);
  assert.equal(audience.slides[0].objects[1].animate.order, 5);
  assert.deepEqual(
    audience.slides.map(slide => slide.objects.map(item => item.key)),
    [
      [1, 2, 3, 4],
      [1, 2, 3, 4]
    ]
  );
  assert.equal(audience.slides[0].objects[0].id, undefined);
  const plain = session.prepareAudiencePresentation(session.preparePresentation({ slides: [first] }));
  assert.equal(plain.slides[0].objects[0].key, undefined);
});

test('transitions and effects are real ones in a PowerPoint file, and come back', async () => {
  const kinds = motion.TRANSITIONS.map(([kind]) => kind).filter(kind => kind !== 'none');
  const list = kinds.map(kind => slides.createSlide({ title: kind, transition: { kind, seconds: 1 } }));
  list.push(animated());
  const back = await thereAndBack({ slides: list }, async zip => {
    const last = await zip.file(`ppt/slides/slide${list.length}.xml`).async('string');
    const ids = [...last.matchAll(/<p:cNvPr id="(\d+)"/g)].map(([, id]) => id);
    assert.equal(new Set(ids).size, ids.length, 'effects point at things by number, so each number is used once');
    assert.equal([...last.matchAll(/nodeType="clickEffect"/g)].length, 2);
    assert.equal([...last.matchAll(/nodeType="withEffect"/g)].length, 1);
    assert.ok(last.indexOf('<p:transition') < last.indexOf('<p:timing'), 'PowerPoint needs this order');
  });
  assert.deepEqual(
    back.slides.slice(0, -1).map(slide => slide.transition?.kind),
    kinds
  );
  assert.deepEqual(back.slides.at(-1).transition, {
    kind: 'push',
    seconds: 0.5
  });
  assert.deepEqual(
    back.slides.at(-1).objects.map(item => item.animate),
    [undefined, { kind: 'fade', order: 2 }, { kind: 'fly', order: 1 }, { kind: 'zoom', order: 2 }]
  );
});

test('the theme and the master come back from a PowerPoint file', async () => {
  const list = [slides.createSlide({ title: 'One', body: 'Two' }), slides.createSlide({ title: 'Three' })];
  const dark = await thereAndBack({ slides: list, theme: 'midnight' });
  assert.equal(dark.theme, 'midnight');
  assert.equal(dark.slides[0].textStyle, undefined, 'white words belong to the theme, not to the slide');
  const own = {
    background: '#FFF4CE',
    titleColour: '#B24A00',
    colour: '#22304A',
    footer: 'Our <shop>',
    number: true
  };
  const back = await thereAndBack({ slides: list, master: own }, async zip => {
    const layouts = Object.keys(zip.files).filter(name => /^ppt\/slideLayouts\/slideLayout\d+\.xml$/.test(name));
    const words = await Promise.all(layouts.map(name => zip.file(name).async('string')));
    assert.ok(
      words.some(xml => xml.includes('Our &lt;shop&gt;')),
      'the footer is part of a real slide layout'
    );
  });
  assert.deepEqual(back.master, own);
  assert.equal(back.slides[0].textStyle, undefined);
});
