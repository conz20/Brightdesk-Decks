'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const checker = require('../src/deck-checker.js');
const cutout = require('../src/picture-cutout.js');
const ideas = require('../src/slide-ideas.js');
const objects = require('../src/slide-objects-service.js');
const places = require('../src/slide-places.js');
const session = require('../src/presentation-session.js');
const service = require('../src/slides-service.js');
const { exportOfficeFile, openOfficeFile } = require('../src/file-service.js');

const PICTURE = `pic-${'a'.repeat(32)}`;
const withPicture = (count, more = {}) => {
  const slide = service.createSlide({
    title: 'Garden',
    body: 'One\nTwo',
    ...more
  });
  for (let index = 0; index < count; index += 1)
    objects.createSlideObject(slide, 'picture', {
      picture: PICTURE,
      width: 400,
      height: 300,
      label: 'Roses in June'
    });
  return slide;
};

test('every layout idea is a slide that can be used, and the first slide stays as it was', () => {
  const starts = [withPicture(1), withPicture(3), withPicture(0), withPicture(0, { body: '' }), withPicture(8)];
  for (const slide of starts) {
    const before = JSON.stringify(slide);
    const found = ideas.ideasFor(slide);
    assert.ok(found.length >= 3);
    assert.equal(new Set(found.map(({ name }) => name)).size, found.length);
    for (const {
      name,
      slide: { added, ...made }
    } of found) {
      for (const { type, ...item } of added) objects.createSlideObject(made, type, item);
      service.normalizePresentation({ slides: [made] });
      assert.equal(made.title, 'Garden', name);
      for (const item of made.objects) assert.ok(item.x >= 0 && item.y >= 0 && item.x + item.width <= 1280.01 && item.y + item.height <= 720.01, name);
    }
    assert.equal(JSON.stringify(slide), before);
  }
  const busy = withPicture(1);
  objects.createSlideObject(busy, 'rectangle', {
    x: 10,
    y: 10,
    width: 100,
    height: 100
  });
  assert.deepEqual(ideas.ideasFor(busy), []);
});

test('a picture fills its new place without being stretched', () => {
  const item = {
    type: 'picture',
    x: 0,
    y: 0,
    width: 400,
    height: 300,
    crop: { left: 0, top: 0.5, right: 0, bottom: 0 }
  };
  const made = ideas.fill(item, { x: 0, y: 0, width: 300, height: 600 });
  // The whole picture is 400 by 600, so a third of its width goes.
  assert.ok(Math.abs(made.crop.left + made.crop.right - 0.25) < 0.001);
  assert.equal(made.crop.top, 0);
});

test('the title and text can have a place of their own, also in the show', () => {
  const slide = service.createSlide({
    title: 'A',
    places: { title: { x: 100, y: 50, width: 480, height: 96 } }
  });
  const layout = service.getLayoutOf(slide);
  assert.deepEqual([layout.title.x * 96, layout.title.w], [100, 5]);
  assert.equal(layout.body.x, service.getSlideLayoutDefinition('title-and-content').body.x);
  const show = session.prepareAudiencePresentation(
    session.preparePresentation({
      slides: [{ ...slide, backdrop: { colour: '#112233' } }]
    })
  );
  assert.deepEqual(show.slides[0].places, slide.places);
  assert.deepEqual(show.slides[0].backdrop, { colour: '#112233' });
  for (const bad of [
    { places: { title: { x: -5, y: 0, width: 100, height: 100 } } },
    { places: { other: {} } },
    { backdrop: { colour: 'red' } },
    { backdrop: { colour: '#112233', gradient: {} } }
  ])
    assert.throws(() => service.createSlide({ title: 'A', ...bad }), /not valid/);
});

test('a layout of your own keeps the places, background and things, but not the words', () => {
  const slide = withPicture(1, {
    places: { body: { x: 50, y: 300, width: 400, height: 300 } },
    backdrop: { colour: '#DCE9FA' }
  });
  const own = places.makeLayout(slide, '  With a logo ', 'layout-1');
  assert.equal(own.name, 'With a logo');
  assert.doesNotMatch(JSON.stringify(own), /Garden|Two/);
  const next = places.useLayout(service.createSlide({ title: 'New' }), own, objects.createShapeId);
  service.normalizePresentation({ slides: [slide, next] });
  assert.deepEqual([next.title, next.places, next.backdrop], ['New', slide.places, slide.backdrop]);
  assert.equal(next.objects.length, 1);
  assert.notEqual(next.objects[0].id, slide.objects[0].id);
  assert.deepEqual(places.readLayouts([own, { id: 'x' }, null]), [own]);
});

test('places and backgrounds survive a PowerPoint file', async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'decks-design-'));
  const file = path.join(folder, 'design.pptx');
  const gradient = {
    kind: 'linear',
    angle: 45,
    stops: [
      [0, '#F2994A'],
      [100, '#8E1B5A']
    ]
  };
  const slides = [
    service.createSlide({
      title: 'Moved',
      body: 'Text',
      places: { title: { x: 96, y: 48, width: 480, height: 96 } },
      backdrop: { gradient }
    }),
    service.createSlide({ title: 'Plain', body: 'Text' }),
    service.createSlide({
      title: 'Blue',
      body: 'Text',
      backdrop: { colour: '#DCE9FA' }
    })
  ];
  try {
    await exportOfficeFile({ kind: 'slides', title: 'Design', theme: 'paper', slides }, file);
    const back = (await openOfficeFile(file)).slides;
    assert.deepEqual(back[0].places, slides[0].places);
    assert.deepEqual(back[0].backdrop, { gradient });
    assert.deepEqual([back[1].places, back[1].backdrop], [undefined, undefined]);
    assert.deepEqual(back[2].backdrop, { colour: '#DCE9FA' });
  } finally {
    fs.rmSync(folder, { recursive: true });
  }
});

test('the accessibility checker finds problems, and says how to put them right', () => {
  const slide = service.createSlide({
    title: 'Plan',
    body: 'Text',
    textStyle: { body: { colour: '#EEEEEE' } }
  });
  objects.createSlideObject(slide, 'picture', {
    picture: PICTURE,
    label: 'IMG_2041.jpg'
  });
  objects.createSlideObject(slide, 'table', { header: false });
  objects.createSlideObject(slide, 'text', { text: 'tiny', size: 9 });
  const same = service.createSlide({ title: 'plan ' });
  const none = service.createSlide({ title: '' });
  const found = checker.check({ slides: [slide, same, none] }, 'paper');
  assert.deepEqual(
    found.map(({ slide: index, kind }) => `${index} ${kind}`),
    ['0 contrast', '0 describe', '0 header', '0 small', '1 sameTitle', '2 title']
  );
  assert.equal(checker.bestInk(['#FFFFFF']), '#1F1F24');
  assert.equal(checker.bestInk(['#1B2A4E']), '#FFFFFF');
  assert.ok(Math.abs(checker.contrast('#000000', '#FFFFFF') - 21) < 0.01);
  assert.equal(checker.isDescribed('Roses in June'), true);
  const good = service.createSlide({ title: 'All well', body: 'Text' });
  assert.deepEqual(checker.check({ slides: [good] }, 'paper'), []);
});

function drawing(width, height, paint) {
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) rgba.set([...paint(x, y), 255], (y * width + x) * 4);
  return rgba;
}
test('the background of a picture goes, and what stands before it stays', () => {
  const size = 80;
  const isInside = (x, y) => Math.hypot(x - 40, y - 42) < 22;
  // A sky that goes from light to darker blue, with a little noise, and a red ball with a light spot.
  const rgba = drawing(size, size, (x, y) => {
    if (isInside(x, y)) return Math.hypot(x - 34, y - 34) < 5 ? [250, 220, 215] : [200, 40 + (x % 7), 40];
    return [120 + y / 2, 170 + y / 3 + (x % 5), 235];
  });
  const mask = cutout.findMask(rgba, size, size);
  let wrong = 0;
  for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) if (mask[y * size + x] !== Number(isInside(x, y))) wrong += 1;
  assert.ok(wrong < size * size * 0.02, `${wrong} places are wrong`);
  const marks = new Uint8Array(size * size);
  for (let y = 30; y < 50; y += 1) for (let x = 30; x < 50; x += 1) marks[y * size + x] = cutout.DROP;
  assert.equal(cutout.findMask(rgba, size, size, { marks })[40 * size + 40], 0);
  const large = drawing(size * 2, size * 2, () => [10, 20, 30]);
  cutout.applyMask(large, size * 2, size * 2, mask, size, size);
  assert.equal(large[3], 0);
  assert.equal(large[(84 * size * 2 + 80) * 4 + 3], 255);
});
