'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const JSZip = require('jszip');
const { XMLValidator } = require('fast-xml-parser');
const guides = require('../src/slide-guides.js');
const looks = require('../src/slide-looks.js');
const objects = require('../src/slide-objects-service.js');
const outlines = require('../src/slide-outlines.js');
const slides = require('../src/slides-service.js');
const library = require('../src/shape-library.js');
const motion = require('../src/slide-motion.js');
const painters = require('../src/slide-painters.js');
const links = require('../src/slide-links.js');
const gifFile = require('../src/gif-file.js');
const shows = require('../src/slide-shows.js');
const { openPpt } = require('../src/ppt-file.js');
const { readChoices } = require('../src/video-service.js');
const { exportOfficeFile, openOfficeFile } = require('../src/file-service.js');
const { preparePresentation, prepareAudiencePresentation } = require('../src/presentation-session.js');

const box = (x, y, width, height, more = {}) => ({
  type: 'rectangle',
  x,
  y,
  width,
  height,
  ...more
});
const areaOf = item => {
  const rings = outlines.readPoints(outlines.pathsOf(item.way, item.width, item.height));
  // A hole takes away from the ring around it. These tests know which is the largest.
  const areas = rings.map(ring => outlines.areaOf(ring.points)).sort((one, two) => two - one);
  return {
    whole: Math.round(areas.reduce((sum, area) => sum + area, 0)),
    areas: areas.map(Math.round)
  };
};
const isNear = (value, wanted, slack) => assert.ok(Math.abs(value - wanted) <= slack, `${value} is not near ${wanted}`);

async function thereAndBack(presentation, look) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'decks-drawing-'));
  const file = path.join(folder, 'deck.pptx');
  try {
    await exportOfficeFile(
      {
        kind: 'slides',
        title: 'Deck',
        theme: 'paper',
        pictures: {},
        ...presentation
      },
      file
    );
    const zip = await JSZip.loadAsync(fs.readFileSync(file));
    for (const name of Object.keys(zip.files).filter(one => /\.(?:xml|rels)$/.test(one)))
      assert.equal(XMLValidator.validate(await zip.file(name).async('string')), true, name);
    await look?.(zip);
    return await openOfficeFile(file);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

test('two squares are merged in five ways', () => {
  const pair = [box(100, 100, 200, 200), box(200, 200, 200, 200)];
  const [union] = outlines.merge(pair, 'union');
  assert.deepEqual([union.x, union.y, union.width, union.height], [100, 100, 300, 300]);
  assert.equal(areaOf(union).whole, 70_000);
  assert.equal(
    outlines.merge(pair, 'combine').reduce((sum, item) => sum + areaOf(item).whole, 0),
    60_000
  );
  const [middle] = outlines.merge(pair, 'intersect');
  assert.deepEqual([middle.x, middle.y, middle.width, middle.height], [200, 200, 100, 100]);
  const [rest] = outlines.merge(pair, 'subtract');
  assert.equal(areaOf(rest).whole, 30_000);
  assert.deepEqual([rest.x, rest.y, rest.width, rest.height], [100, 100, 200, 200]);
  const pieces = outlines.merge(pair, 'fragment');
  assert.deepEqual(
    pieces.map(item => areaOf(item).whole).sort((one, two) => one - two),
    [10_000, 30_000, 30_000]
  );
});

test('round, turned and ready-made shapes are merged where they really are', () => {
  const circle = { type: 'ellipse', x: 100, y: 100, width: 200, height: 200 };
  const [whole] = outlines.merge([circle, box(150, 150, 20, 20)], 'union');
  isNear(areaOf(whole).whole, Math.PI * 100 * 100, 40);
  // A square turned by 45 degrees is wider than before.
  const [turned] = outlines.merge([box(300, 300, 100, 100, { rotation: 45 }), box(340, 340, 10, 10)], 'union');
  isNear(turned.width, 141.42, 0.05);
  isNear(turned.x, 279.29, 0.05);
  // A ring keeps its hole.
  const ring = {
    type: 'form',
    form: 'Ring',
    x: 500,
    y: 100,
    width: 200,
    height: 200
  };
  const [joined] = outlines.merge([ring, box(690, 190, 100, 20)], 'union');
  assert.equal(areaOf(joined).areas.length, 2);
  const merged = { type: 'drawn', open: false, ...whole };
  assert.equal(outlines.merge([merged, box(100, 100, 200, 100)], 'intersect').length, 1);
});

test('merging says in plain words what does not work', () => {
  assert.throws(() => outlines.merge([box(0, 0, 10, 10)], 'union'), /two or more/);
  assert.throws(() => outlines.merge([box(0, 0, 10, 10), box(50, 50, 10, 10)], 'intersect'), /do not lie over/);
  assert.throws(() => outlines.merge([box(0, 0, 10, 10), { type: 'picture', x: 0, y: 0, width: 5, height: 5 }], 'union'), /Lines and pictures/);
  assert.throws(() => outlines.merge([box(0, 0, 10, 10), box(0, 0, 10, 10)], 'subtract'), /Nothing would be left/);
});

test('a drawn line becomes a smooth thing on the slide', () => {
  const wave = Array.from({ length: 120 }, (_, index) => [200 + index * 3, 300 + Math.sin(index / 12) * 60]);
  const made = outlines.drawStroke(wave);
  assert.equal(made.open, true);
  assert.equal(outlines.isWay(made.way), true);
  assert.ok((made.way.match(/C/g) || []).length < 40, 'few points are kept');
  isNear(made.x, 200, 1.5);
  isNear(made.width, 357, 3);
  isNear(made.height, 120, 4);
  // A level line and a single touch still have a size.
  assert.ok(
    outlines.drawStroke([
      [100, 100],
      [300, 100]
    ]).height >= 2
  );
  assert.ok(outlines.drawStroke([[1280, 720]]).width >= 1);
  const circle = Array.from({ length: 60 }, (_, index) => [400 + 100 * Math.cos(index / 9.6), 300 + 100 * Math.sin(index / 9.6)]);
  assert.equal(outlines.drawStroke(circle, { close: true }).open, false);
  assert.equal(outlines.drawStroke(circle).open, true);
});

test('the eraser only takes lines it touches', () => {
  const item = {
    ...outlines.drawStroke([
      [100, 100],
      [300, 100]
    ]),
    rotation: 0
  };
  assert.equal(outlines.touches(item, [200, 104], 8), true);
  assert.equal(outlines.touches(item, [200, 130], 8), false);
  assert.equal(outlines.touches({ ...item, rotation: 90 }, [200, 170], 8), true);
});

test('quick strokes become one drawing, and the eraser takes them out one by one', () => {
  const one = outlines.drawStroke([
    [100, 100],
    [200, 100]
  ]);
  const two = outlines.drawStroke([
    [100, 200],
    [200, 200]
  ]);
  const both = outlines.joinStrokes(one, two);
  assert.equal((both.way.match(/M/g) || []).length, 2);
  isNear(both.height, 102, 2.1);
  const left = outlines.eraseStrokes(both, [150, 101], 8);
  assert.equal((left.way.match(/M/g) || []).length, 1);
  isNear(left.y, 199, 1.1);
  assert.equal(outlines.eraseStrokes(left, [150, 200], 8), null);
  assert.equal(outlines.eraseStrokes(both, [700, 600], 8), both);
});

test('outlines and looks from a file are checked', () => {
  for (const bad of ['', 'M0 0<script>', 'L0 0', 'M0 0 url(x)', 'M0 0A1 1 0 0 0 2 2', 7]) assert.equal(outlines.isWay(bad), false, String(bad));
  const slide = slides.createSlide({ title: 'A' });
  assert.throws(() => objects.createSlideObject(slide, 'drawn', { way: 'nonsense' }), /not valid/);
  const shape = objects.createSlideObject(slide, 'rectangle');
  assert.throws(() => objects.updateSlideObject(slide, shape.id, { shadow: { colour: 'red' } }), /shadow/);
  assert.throws(
    () =>
      objects.updateSlideObject(slide, shape.id, {
        gradient: { kind: 'linear', angle: 0, stops: [[0, '#000000']] }
      }),
    /gradient/
  );
  for (const [, gradient] of [...looks.PRESET_GRADIENTS, ...looks.gradientsOf('#2B52C0')]) objects.updateSlideObject(slide, shape.id, { gradient });
  for (const [, shadow] of looks.SHADOWS) objects.updateSlideObject(slide, shape.id, { shadow });
  assert.throws(() => objects.updateSlideObject(slide, shape.id, { clear: 101 }), /clear/);
});

test('a shadow falls the same way when its shape is turned', () => {
  const shadow = {
    colour: '#000000',
    strength: 40,
    blur: 8,
    distance: 10,
    angle: 90
  };
  assert.match(looks.filterOf({ shadow }), /drop-shadow\(0px 10px 4px rgb\(0 0 0 \/ 0\.4\)\)/);
  assert.match(looks.filterOf({ shadow, rotation: 90 }), /drop-shadow\(10px 0px/);
  assert.equal(looks.filterOf({}), '');
});

test('smart guides find edges, middles and even gaps', () => {
  const others = [box(100, 100, 100, 100), box(300, 100, 100, 100)];
  const edge = guides.snapMove(box(104, 400, 50, 50), others);
  assert.equal(edge.dx, -4);
  assert.ok(edge.lines.some(line => line.axis === 'x' && line.place === 100 && line.from === 100 && line.to === 450));
  // The same gap of 100 as between the two others.
  const even = guides.snapMove(box(497, 100, 100, 100), others);
  assert.deepEqual([even.dx, even.dy], [3, 0]);
  assert.equal(even.gaps.length, 2);
  const middle = guides.snapMove(box(593, 313, 100, 100), []);
  assert.deepEqual([middle.dx, middle.dy], [-3, -3]);
  const free = guides.snapMove(box(450, 500, 33, 31), others);
  assert.deepEqual([free.dx, free.dy, free.lines.length], [0, 0, 0]);
});

test('a dragged edge lines up with others, and the other side stays', () => {
  const { patch, lines } = guides.snapSize(box(100, 300, 196, 50), 'e', [box(300, 100, 100, 100)]);
  assert.deepEqual(patch, { x: 100, y: 300, width: 200, height: 50 });
  assert.equal(lines.length, 1);
  const west = guides.snapSize(box(304, 300, 100, 50), 'w', [box(300, 100, 100, 100)]).patch;
  assert.deepEqual([west.x, west.width], [300, 104]);
});

test('a locked thing stays where it is until it is unlocked', () => {
  const slide = slides.createSlide({ title: 'A' });
  const one = objects.createSlideObject(slide, 'rectangle', { x: 100, y: 100 });
  objects.updateSlideObject(slide, one.id, { locked: true });
  assert.throws(() => objects.updateSlideObject(slide, one.id, { x: 200 }), /locked/);
  assert.throws(() => objects.deleteSlideObject(slide, one.id), /locked/);
  assert.throws(() => objects.moveSlideObjectGroup(slide, one.id, 5, 5), /locked/);
  // Its colour can still change, as in PowerPoint.
  objects.updateSlideObject(slide, one.id, { fill: '#112233' });
  objects.updateSlideObject(slide, one.id, { locked: undefined });
  objects.updateSlideObject(slide, one.id, { x: 200 });
  assert.equal(one.x, 200);
});

test('drawings, gradients, shadows, glow, locks and hidden things survive a PowerPoint file', async () => {
  const slide = slides.createSlide({ title: 'Looks' });
  const gradient = looks.PRESET_GRADIENTS[0][1];
  const shadow = looks.SHADOWS[0][1];
  const glow = { colour: '#7C50C0', strength: 40, size: 16 };
  const [merged] = outlines.merge([box(100, 100, 200, 200), box(200, 200, 200, 200)], 'union');
  objects.createSlideObject(slide, 'drawn', {
    ...merged,
    open: false,
    fill: '#F9C74F',
    gradient,
    shadow,
    text: 'Together'
  });
  objects.createSlideObject(slide, 'drawn', {
    ...outlines.drawStroke([
      [500, 500],
      [600, 520],
      [700, 480]
    ]),
    stroke: '#FFD400',
    strokeWidth: 20,
    clear: 50
  });
  objects.createSlideObject(slide, 'form', {
    form: 'Heart',
    x: 600,
    y: 100,
    width: 200,
    height: 200,
    glow,
    clear: 25,
    locked: true
  });
  objects.createSlideObject(slide, 'rectangle', {
    x: 900,
    y: 100,
    width: 200,
    height: 100
  });
  Object.assign(slide.objects[3], { gradient, shadow, hidden: true });
  const back = await thereAndBack({ slides: [slide] }, async zip => {
    const xml = await zip.file('ppt/slides/slide1.xml').async('string');
    assert.equal((xml.match(/<a:gradFill/g) || []).length, 2);
    assert.match(xml, /<a:noFill\/>/);
    assert.match(xml, /hidden="1"/);
    assert.match(xml, /noMove="1"/);
  });
  const [joined, line, heart, plain] = back.slides[0].objects;
  assert.equal(joined.type, 'drawn');
  assert.equal(joined.text, 'Together');
  assert.deepEqual(joined.gradient, gradient);
  assert.deepEqual(joined.shadow, shadow);
  isNear(areaOf(joined).whole, 70_000, 60);
  assert.deepEqual([line.type, line.open, line.stroke, line.strokeWidth, line.clear], ['drawn', true, '#FFD400', 20, 50]);
  assert.deepEqual([heart.form, heart.clear, heart.locked, heart.glow], ['Heart', 25, true, glow]);
  assert.deepEqual([plain.type, plain.hidden, plain.gradient], ['rectangle', true, gradient]);
});

test('the slide show gets the looks, and keeps hidden things out of sight', () => {
  const slide = slides.createSlide({ title: 'A' });
  const one = objects.createSlideObject(slide, 'rectangle');
  Object.assign(one, {
    gradient: looks.PRESET_GRADIENTS[1][1],
    hidden: true,
    locked: true
  });
  const shown = prepareAudiencePresentation(
    preparePresentation({
      title: 'A',
      current: 0,
      theme: 'paper',
      slides: [slide]
    })
  );
  const [item] = shown.slides[0].objects;
  assert.deepEqual(item.gradient, one.gradient);
  assert.equal(item.hidden, true);
  assert.equal(item.locked, undefined);
});

test('action buttons go where they say, also in a PowerPoint file', async () => {
  const names = library.names('Action buttons');
  assert.equal(names.length, 12);
  for (const name of names) links.check(links.ofButton(name));
  assert.deepEqual(links.ofButton('Button: next'), { to: 'next' });
  assert.deepEqual(links.ofButton('Button: home'), { to: 'first' });
  assert.equal(links.ofButton('Heart'), undefined);
  const slide = slides.createSlide({ title: 'A' });
  objects.createSlideObject(slide, 'form', { form: 'Button: next', link: { to: 'next' } });
  const back = await thereAndBack({ slides: [slide] });
  assert.deepEqual([back.slides[0].objects[0].form, back.slides[0].objects[0].link], ['Button: next', { to: 'next' }]);
});

test('the painters copy a look or the effects to other things', () => {
  const slide = slides.createSlide({ title: 'A' });
  const from = objects.createSlideObject(slide, 'form', {
    form: 'Heart',
    fill: '#112233',
    gradient: looks.PRESET_GRADIENTS[0][1],
    shadow: looks.SHADOWS[0][1],
    bold: true
  });
  const plain = objects.createSlideObject(slide, 'rectangle', {});
  const words = objects.createSlideObject(slide, 'text', { text: 'Hello' });
  const line = objects.createSlideConnector(slide, {});
  for (const to of [plain, words, line]) objects.updateSlideObject(slide, to.id, painters.lookFor(painters.copyLook(from), to));
  assert.deepEqual([plain.fill, plain.gradient, plain.shadow], ['#112233', from.gradient, from.shadow]);
  assert.equal(plain.bold, undefined);
  assert.deepEqual([words.bold, words.shadow, words.gradient], [true, from.shadow, undefined]);
  assert.equal(line.stroke, from.stroke);
  // A look without a shadow takes the shadow away.
  const bare = objects.createSlideObject(slide, 'ellipse', {});
  objects.updateSlideObject(slide, plain.id, painters.lookFor(painters.copyLook(bare), plain));
  assert.deepEqual([plain.shadow, plain.gradient], [undefined, undefined]);

  motion.setEffect(slide, from.id, 'fly');
  motion.setEffect(slide, from.id, 'line', 'path', { dx: 100, dy: 0 });
  painters.paintEffects(slide, painters.copyEffects(slide, from), words.id);
  assert.equal(words.animate.kind, 'fly');
  assert.deepEqual([words.acts.path.kind, words.acts.path.dx], ['line', 100]);
  assert.equal(motion.stepsOf(slide), 4);
  assert.throws(() => painters.copyEffects(slide, line), /no effects/);
});

test('custom shows play some slides in their own order, and survive a PowerPoint file', async () => {
  const deck = { slides: ['A', 'B', 'C'].map(title => slides.createSlide({ title })) };
  const [a, b, c] = deck.slides.map(slide => slide.id);
  const show = shows.save(deck, { name: '  For   Monday ', slides: [c, a, c] });
  assert.equal(show.name, 'For Monday');
  assert.deepEqual(
    shows.slidesOf(deck, show).map(slide => slide.title),
    ['C', 'A', 'C']
  );
  assert.throws(() => shows.save(deck, { name: 'for monday', slides: [b] }), /already has this name/);
  assert.throws(() => shows.save(deck, { name: 'Nothing', slides: ['gone'] }), /at least one/);
  const back = await thereAndBack(deck, async zip => assert.match(await zip.file('ppt/presentation.xml').async('string'), /<p:notesSz[^>]*\/><p:custShowLst>/));
  assert.deepEqual(
    shows.slidesOf(back, back.shows[0]).map(slide => slide.title),
    ['C', 'A', 'C']
  );
  shows.remove(deck, show.id);
  assert.equal(deck.shows, undefined);
});

test('an animated GIF holds every picture, and only what changed', () => {
  const [width, height] = [40, 30];
  const picture = at => {
    const data = new Uint8Array(width * height * 4);
    for (let dot = 0; dot < width * height; dot += 1) data.set([dot % 256, (dot * 7) % 256, 90, 255], dot * 4);
    for (let y = 5; y < 10; y += 1) for (let x = at; x < at + 5; x += 1) data.set([255, 0, 0, 255], (y * width + x) * 4);
    return data;
  };
  const gif = gifFile.create({ width, height });
  gif.add(picture(0), 50);
  gif.add(picture(0), 50);
  gif.add(picture(10), 8);
  gif.add(picture(20), 200);
  const data = Buffer.from(gif.finish());
  assert.equal(data.toString('latin1', 0, 6), 'GIF89a');
  assert.deepEqual([data.readUInt16LE(6), data.readUInt16LE(8)], [width, height]);
  assert.ok(data.includes('NETSCAPE2.0'));
  const delays = [];
  for (let at = data.indexOf(Buffer.from([0x21, 0xf9, 4])); at >= 0; at = data.indexOf(Buffer.from([0x21, 0xf9, 4]), at + 8))
    delays.push(data.readUInt16LE(at + 4));
  assert.deepEqual(delays, [100, 8, 200]);
  assert.equal(data.at(-1), 0x3b);
  assert.throws(() => gifFile.create({ width: 2, height: 2 }).finish(), /no picture/);
});

test('a GIF has sizes of its own', () => {
  assert.deepEqual(readChoices({ kind: 'gif', height: 360 }), { kind: 'gif', width: 640, height: 360, usual: 5, useTimings: true });
  assert.equal(readChoices({ kind: 'gif', height: 2160 }).height, 540);
  assert.equal(readChoices({ height: 360 }).height, 1080);
});

test('old PowerPoint files open with their words, looks, shapes, lines, pictures and notes', async () => {
  const { slides: read, pictures, warnings } = await openOfficeFile(path.join(__dirname, 'fixtures/old-presentation.ppt'));
  assert.deepEqual(warnings, []);
  assert.equal(read.length, 3);
  assert.deepEqual([read[0].layout, read[0].title, read[0].body], ['title-slide', 'Garden plan', 'Spring and summer']);
  assert.equal(read[1].title, 'What to grow');
  const [list] = read[1].objects;
  assert.deepEqual([list.text, list.list], ['Tomatoes\nBeans\nCafé herbs & flowers', 'bullet']);
  assert.equal(read[1].notes, 'Remember the seeds.\nAsk about água.');
  const things = read[2].objects;
  const heart = things.find(item => item.text === 'Love it');
  assert.equal(outlines.isWay(heart.way), true);
  assert.deepEqual([heart.fill, heart.text, heart.bold], ['#B3261E', 'Love it', true]);
  isNear(heart.x, 100, 2);
  isNear(heart.width, 200, 2);
  const line = things.find(item => item.type === 'connector');
  assert.deepEqual([line.endArrow, line.stroke], [true, '#1F7A4D']);
  const words = things.find(item => item.type === 'text');
  assert.deepEqual([words.text, words.size, words.italic, words.align], ['A note to the side', 24, true, 'center']);
  const turned = things.find(item => item.fill === '#2B52C0');
  isNear(turned.rotation, 30, 0.5);
  assert.ok(things.some(item => item.type === 'drawn' && item.open && item.stroke === '#7C50C0' && item.strokeWidth === 5));
  const picture = things.find(item => item.type === 'picture');
  assert.match(pictures[picture.picture], /^data:image\/png;base64,/);
  for (const slide of read) for (const item of slide.objects) objects.validateSlideObject(item);
});

test('the numbered shapes of old PowerPoint files are known', () => {
  const file = Buffer.from(fs.readFileSync(path.join(__dirname, 'fixtures/old-presentation.ppt')));
  // LibreOffice writes an outline for every shape. PowerPoint writes a number, such as 74 for a heart.
  const at = file.indexOf(Buffer.from([0xf2, 0xff, 0x0a, 0xf0, 8, 0, 0, 0]));
  file.writeUInt16LE((74 << 4) | 2, at);
  const shape = openPpt(file).slides[2].objects.find(item => item.text === 'Love it');
  assert.deepEqual([shape.type, shape.form, shape.label], ['form', 'Heart', 'Heart']);
});

test('a damaged or foreign old file is refused in plain words', () => {
  assert.throws(() => openPpt(Buffer.from('not a presentation')), /not a valid old Office file/);
  const file = fs.readFileSync(path.join(__dirname, 'fixtures/old-presentation.ppt'));
  for (const size of [600, 5000, Math.floor(file.length / 2)]) assert.throws(() => openPpt(file.subarray(0, size)), Error);
  // Wrong bytes anywhere end in an error or in slides, never in a loop.
  for (let seed = 1; seed <= 60; seed += 1) {
    const copy = Buffer.from(file);
    for (let index = 0; index < 40; index += 1) copy[(seed * 7919 + index * 104729) % copy.length] = (seed * 31 + index) % 256;
    try {
      openPpt(copy);
    } catch (error) {
      assert.ok(error instanceof Error);
    }
  }
});
