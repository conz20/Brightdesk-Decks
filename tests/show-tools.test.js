'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const ink = require('../src/show-ink.js');
const links = require('../src/slide-links.js');
const keys = require('../src/show-keys.js');
const show = require('../src/show-path.js');
const session = require('../src/presentation-session.js');
const timing = require('../src/show-timing.js');
const objects = require('../src/slide-objects-service.js');

const read = name => fs.readFileSync(path.join(__dirname, '..', 'src', name), 'utf8');
const plain = count =>
  Array.from({ length: count }, (_, index) => ({
    id: `s${index}`,
    title: `Slide ${index + 1}`,
    objects: []
  }));
const line = [
  [100, 100],
  [400, 100]
];

test('a show that repeats starts again after its last slide', () => {
  const slides = plain(3);
  const end = { current: 2, step: 0 };
  assert.equal(show.advance(end, slides, { action: 'next' }, { loop: true }).current, 0);
  assert.equal(show.advance(end, slides, { action: 'next' }).current, 2);
  assert.equal(show.advance({ current: 1, step: 0 }, slides, { action: 'next' }, { loop: true }).current, 2);
});

test('timings go on from the last slide to the first one when the show repeats', () => {
  const slides = plain(2).map(slide => ({
    ...slide,
    timing: { seconds: 3 }
  }));
  const waits = [];
  const pace = loop =>
    timing.createPace({
      slides,
      useTimings: true,
      loop,
      goOn() {},
      now: () => 0,
      wait: (_go, time) => waits.push(time),
      stopWaiting() {}
    });
  pace(false).at({ current: 1 });
  assert.deepEqual(waits, []);
  pace(true).at({ current: 1 });
  assert.deepEqual(waits, [3000]);
});

test('Slide Zoom goes into a slide and comes back to where it was', () => {
  const slides = plain(4);
  const link = { to: 'slide', slide: 's3', zoom: true, back: true };
  links.check(link);
  slides[0].objects = [{ type: 'picture', x: 40, y: 50, width: 320, height: 180, link }];
  const { place } = show.follow({ current: 0, step: 0 }, slides, 0);
  assert.equal(place.current, 3);
  assert.deepEqual(place.zoom, {
    place: { x: 40, y: 50, width: 320, height: 180 },
    out: false
  });
  const after = show.advance(place, slides, { action: 'next' });
  assert.deepEqual(after, {
    current: 0,
    step: 0,
    back: null,
    zoom: { place: { x: 40, y: 50, width: 320, height: 180 }, out: true }
  });
  // Going somewhere else forgets the way back.
  assert.equal(show.advance(place, slides, { action: 'goTo', index: 1 }).back, null);
  for (const bad of [
    { ...link, zoom: 'yes' },
    { to: 'next', back: true },
    { ...link, more: 1 }
  ])
    assert.throws(() => links.check(bad), /not valid/);
});

test('ordinary links still work, and addresses are only answered', () => {
  const slides = plain(2);
  slides[0].objects = [
    { type: 'rectangle', link: { to: 'next' } },
    { type: 'rectangle', link: { to: 'web', address: 'https://example.com/' } }
  ];
  assert.deepEqual(show.follow({ current: 0 }, slides, 0).place, {
    current: 1,
    step: 0,
    back: null,
    zoom: null
  });
  assert.deepEqual(show.follow({ current: 0 }, slides, 1), {
    open: 'https://example.com/'
  });
  assert.equal(show.follow({ current: 0 }, slides, 9), null);
});

test('a still show has no transitions or effects, and the slides keep theirs', () => {
  const slides = [
    {
      title: 'A',
      transition: { kind: 'fade', seconds: 1 },
      objects: [{ id: 'a', animate: { kind: 'fade', order: 1 }, acts: {} }]
    }
  ];
  assert.deepEqual(show.still(slides), [{ title: 'A', objects: [{ id: 'a' }] }]);
  assert.ok(slides[0].transition && slides[0].objects[0].animate);
  assert.deepEqual(show.readSetup({ loop: true, still: 1, other: true }), {
    loop: true
  });
});

test('drawing during a show is kept for each slide, rubbed out and wiped', () => {
  const stroke = { pen: 'pen', colour: '#D13438', points: line };
  let all = ink.change({}, 2, { does: 'stroke', stroke });
  all = ink.change(all, 0, {
    does: 'stroke',
    stroke: { ...stroke, pen: 'highlighter' }
  });
  assert.equal(all[2].length, 1);
  assert.equal(ink.change(all, 2, { does: 'rub', at: [250, 300] })[2].length, 1);
  assert.equal(ink.change(all, 2, { does: 'rub', at: [250, 110] })[2].length, 0);
  const wiped = ink.change(all, 0, { does: 'wipe' });
  assert.equal(wiped[0].length, 0);
  assert.equal(wiped[2].length, 1);
  for (const bad of [
    { does: 'stroke', stroke: { ...stroke, colour: 'red' } },
    { does: 'stroke', stroke: { ...stroke, points: [[1]] } },
    { does: 'stroke', stroke: { ...stroke, pen: 'toString' } },
    { does: 'stroke', stroke: null },
    { does: 'rub', at: ['1', 2] },
    { does: 'more' },
    null
  ])
    assert.throws(() => ink.change({}, 0, bad), /not valid/);
  assert.equal(ink.readLaser([1, 'x']), null);
  assert.deepEqual(ink.readLaser([1, 2]), [1, 2]);
});

test('drawing that is kept becomes ordinary drawn things on the slide', () => {
  const slide = { objects: [] };
  const strokes = [
    { pen: 'pen', colour: '#2B52C0', points: line },
    { pen: 'highlighter', colour: '#F2C811', points: [[600, 300]] }
  ];
  for (const item of ink.toObjects(strokes)) objects.createSlideObject(slide, 'drawn', item);
  assert.deepEqual(
    slide.objects.map(item => [item.type, item.stroke, item.strokeWidth, item.clear]),
    [
      ['drawn', '#2B52C0', 4, undefined],
      ['drawn', '#F2C811', 22, 55]
    ]
  );
});

test('the keys for the pens are the ones people know', () => {
  const chosen = [];
  const sent = [];
  const made = keys.createShowKeys({
    position: () => ({ total: 3 }),
    send: control => sent.push(control),
    end() {},
    cover() {},
    pointer() {},
    pen: name => chosen.push(name)
  });
  const press = (key, more = {}) => made.press({ key, ...more });
  for (const key of ['l', 'p', 'i', 'e', 'a']) assert.equal(press(key, { ctrlKey: true }), true);
  press('e');
  assert.deepEqual(chosen, ['laser', 'pen', 'highlighter', 'eraser', 'arrow', 'wipe']);
  press('p');
  assert.deepEqual(sent, [{ action: 'previous' }]);
});

test('the audience is told about zooms and reading, but not the way back', () => {
  const prepared = session.preparePresentation({ slides: plain(2) });
  const audience = session.prepareAudiencePresentation({
    ...prepared,
    setup: { reading: true, loop: true },
    back: { current: 0, step: 0 },
    zoom: { place: { x: 1, y: 2, width: 3, height: 4 }, out: false }
  });
  assert.equal(audience.reading, true);
  assert.deepEqual(audience.zoom, {
    place: { x: 1, y: 2, width: 3, height: 4 },
    out: false
  });
  assert.equal(audience.back, undefined);
});

test('subtitles are made on this computer and need no address', () => {
  const words = read('deck-subtitles-window.js');
  assert.match(words, /recogniseSpeech/);
  assert.doesNotMatch(words, /fetch\(|https?:|XMLHttpRequest|WebSocket/);
  const main = read('main.js');
  assert.match(main, /ipcMain\.on\('presentation:say'/);
});

test('both show windows load the pens', () => {
  for (const page of ['audience.html', 'presenter.html']) assert.match(read(page), /show-ink\.js[^]*show-pointer\.js[^]*(?:audience|presenter)\.js/);
});

test('a repeating show and a Slide Zoom survive a PowerPoint file', async () => {
  const { exportOfficeFile, openOfficeFile } = require('../src/file-service.js');
  const folder = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'decks-show-'));
  const file = path.join(folder, 'show.pptx');
  const make = require('../src/slides-service.js').createSlide;
  const slides = [make({ title: 'One' }), make({ title: 'Two' })];
  objects.createSlideObject(slides[0], 'form', {
    form: 'Rectangle',
    x: 100,
    y: 200,
    width: 320,
    height: 180,
    link: { to: 'slide', slide: slides[1].id, zoom: true, back: true }
  });
  objects.createSlideObject(slides[0], 'form', { form: 'Rectangle', x: 600, y: 200, width: 320, height: 180, link: { to: 'slide', slide: slides[1].id } });
  try {
    await exportOfficeFile({ kind: 'slides', title: 'Show', slides, showSetup: { loop: true, still: true } }, file);
    assert.ok(slides[0].objects[0].link);
    const back = await openOfficeFile(file);
    assert.deepEqual(back.showSetup, { loop: true, still: true });
    assert.deepEqual(
      back.slides[0].objects.map(item => item.link),
      [
        { to: 'slide', zoom: true, back: true, slide: back.slides[1].id },
        { to: 'slide', slide: back.slides[1].id }
      ]
    );
  } finally {
    fs.rmSync(folder, { recursive: true });
  }
});
