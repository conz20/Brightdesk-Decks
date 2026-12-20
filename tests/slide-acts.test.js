const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const JSZip = require('jszip');
const motion = require('../src/slide-motion.js');
const objects = require('../src/slide-objects-service.js');
const slides = require('../src/slides-service.js');
const session = require('../src/presentation-session.js');
const { exportOfficeFile, openOfficeFile } = require('../src/file-service.js');

const slideWith = (...types) => {
  const slide = slides.createSlide({ title: 'One' });
  types.forEach(type => objects.createSlideObject(slide, type, {}));
  return slide;
};

test('one thing can come in, be pointed out, move and go out, a click each', () => {
  const slide = slideWith('rectangle', 'ellipse');
  const [box, round] = slide.objects;
  motion.setEffect(slide, box.id, 'fade');
  motion.setEffect(slide, box.id, 'spin', 'emphasis');
  motion.setEffect(slide, box.id, 'line', 'path', { dx: 200, dy: -40 });
  motion.setEffect(slide, box.id, 'zoom', 'exit');
  motion.setEffect(slide, round.id, 'disappear', 'exit');
  objects.validateSlideObject(box);
  assert.deepEqual(
    motion.eventsOf(slide).map(({ item, what, step }) => [item.id, what, step]),
    [
      [box.id, 'in', 1],
      [box.id, 'emphasis', 2],
      [box.id, 'path', 3],
      [box.id, 'exit', 4],
      [round.id, 'exit', 5]
    ]
  );
  assert.deepEqual(
    [0, 1, 3, 4, 5].map(step => [box, round].map(item => motion.isShown(slide, item, step))),
    [
      [false, true],
      [true, true],
      [true, true],
      [false, true],
      [false, false]
    ]
  );
  motion.moveEffect(slide, round.id, -1, 'exit');
  assert.deepEqual([box.acts.exit.order, round.acts.exit.order], [5, 4]);
  motion.setEffect(slide, box.id, null, 'emphasis');
  assert.equal(box.acts.emphasis, undefined);
  assert.equal(motion.stepsOf(slide), 4);
  for (const what of ['path', 'exit']) motion.setEffect(slide, box.id, null, what);
  assert.equal(box.acts, undefined, 'nothing is left behind');
});

test('a path starts where the thing is and ends where the arrow points', () => {
  const ends = kind => {
    const points = motion.pathPoints({ kind, dx: 300, dy: 0 });
    return [points[0], points.at(-1)].map(point => point.map(Math.round).map(value => value + 0));
  };
  assert.deepEqual(ends('line'), [
    [0, 0],
    [300, 0]
  ]);
  assert.deepEqual(ends('arc'), [
    [0, 0],
    [300, 0]
  ]);
  assert.deepEqual(ends('loop'), [
    [0, 0],
    [0, 0]
  ]);
  const middle = motion.pathPoints({ kind: 'arc', dx: 300, dy: 0 })[12];
  assert.ok(Math.abs(middle[1]) > 80, 'an arc bends');
});

test('wrong effects are refused', () => {
  const slide = slideWith('rectangle');
  const [box] = slide.objects;
  const wrong = [
    {},
    { emphasis: { kind: 'explode', order: 1 } },
    { exit: { kind: 'fade' } },
    { path: { kind: 'line', order: 1 } },
    { path: { kind: 'line', order: 1, dx: 1e9, dy: 0 } },
    { path: { kind: 'line', order: 1, dx: 0, dy: 0 } },
    { script: { kind: 'fade', order: 1 } },
    'spin'
  ];
  for (const acts of wrong) assert.throws(() => objects.updateSlideObject(slide, box.id, { acts }), /effect/, JSON.stringify(acts));
});

test('the audience is given every effect', () => {
  const slide = slideWith('rectangle', 'text');
  motion.setEffect(slide, slide.objects[0].id, 'grow', 'emphasis');
  motion.setEffect(slide, slide.objects[1].id, 'fade', 'exit');
  const show = session.prepareAudiencePresentation(session.preparePresentation({ slides: [slide] }));
  assert.deepEqual(
    show.slides[0].objects.map(item => item.acts),
    [{ emphasis: { kind: 'grow', order: 1 } }, { exit: { kind: 'fade', order: 2 } }]
  );
});

test('every effect is a real one in a PowerPoint file, and comes back', async () => {
  const wanted = [];
  for (const [what, kinds] of Object.entries(motion.ACTS)) for (const [kind] of kinds) wanted.push([what, kind]);
  const slide = slideWith(...wanted.map(() => 'rectangle'));
  wanted.forEach(([what, kind], index) => motion.setEffect(slide, slide.objects[index].id, kind, what, what === 'path' ? { dx: 240, dy: 120 } : {}));
  // One thing with more than one effect.
  motion.setEffect(slide, slide.objects[0].id, 'fade');
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'decks-acts-'));
  try {
    const file = path.join(folder, 'deck.pptx');
    await exportOfficeFile({ kind: 'slides', title: 'Deck', theme: 'paper', slides: [slide] }, file);
    const zip = await JSZip.loadAsync(fs.readFileSync(file));
    const xml = await zip.file('ppt/slides/slide1.xml').async('string');
    for (const part of ['presetClass="emph"', 'presetClass="exit"', 'presetClass="path"', '<p:animMotion', '<p:animRot', '<p:animScale'])
      assert.ok(xml.includes(part), part);
    const ids = [...xml.matchAll(/<p:cTn id="(\d+)"/g)].map(([, id]) => id);
    assert.equal(new Set(ids).size, ids.length, 'every step has a number of its own');
    const back = await openOfficeFile(file);
    const tidy = item => JSON.parse(JSON.stringify({ animate: item.animate, acts: item.acts }));
    assert.deepEqual(back.slides[0].objects.map(tidy), slide.objects.map(tidy));
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});
