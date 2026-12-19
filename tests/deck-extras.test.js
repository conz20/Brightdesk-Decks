'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const JSZip = require('jszip');
const { XMLValidator } = require('fast-xml-parser');
const comments = require('../src/slide-comments.js');
const connectors = require('../src/slide-connectors.js');
const extras = require('../src/deck-pptx-extras.js');
const library = require('../src/shape-library.js');
const links = require('../src/slide-links.js');
const objects = require('../src/slide-objects-service.js');
const sections = require('../src/slide-sections.js');
const slides = require('../src/slides-service.js');
const { exportOfficeFile, openOfficeFile } = require('../src/file-service.js');
const { nameOf } = require('../src/deck-pptx.js');
const { preparePresentation, prepareAudiencePresentation } = require('../src/presentation-session.js');

const picture = 'data:image/png;base64,AAAABBBB';
async function thereAndBack(presentation, look) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'decks-extras-'));
  const file = path.join(folder, 'deck.pptx');
  try {
    await exportOfficeFile(
      {
        kind: 'slides',
        title: 'Deck',
        theme: 'paper',
        pictures: { [nameOf(picture)]: picture },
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
const read = (zip, name) => zip.file(name).async('string');

test('there are more than 150 shapes and all can be drawn in a PowerPoint file', () => {
  assert.ok(library.names().length > 150);
  for (const name of library.names()) {
    const xml = extras.outline(name);
    assert.equal(XMLValidator.validate(`<x xmlns:a="a">${xml}</x>`), true, name);
    assert.ok(!/NaN|undefined/.test(xml), name);
    assert.match(xml, /<a:moveTo>/);
  }
  assert.equal(extras.formOfPreset('cloud'), 'Cloud');
  assert.equal(extras.formOfPreset('nothing'), null);
});

test('a joined line follows what it joins, and lets go when that is deleted', () => {
  const slide = slides.createSlide({ title: 'A' });
  const one = objects.createSlideObject(slide, 'form', {
    form: 'Process',
    x: 100,
    y: 100,
    width: 200,
    height: 100
  });
  const two = objects.createSlideObject(slide, 'form', {
    form: 'Decision',
    x: 600,
    y: 400,
    width: 200,
    height: 100
  });
  const line = objects.createSlideConnector(slide, {
    kind: 'elbow',
    from: { id: one.id, side: 'e' },
    to: { id: two.id, side: 'n' }
  });
  assert.deepEqual([line.startX, line.startY, line.endX, line.endY], [300, 150, 700, 400]);
  objects.updateSlideObject(slide, two.id, { x: 700 });
  assert.equal(line.endX, 800);
  assert.equal(connectors.pathOf(line), 'M300 150L800 150L800 400');
  objects.moveSlideObjectGroup(slide, one.id, 0, 50);
  assert.equal(line.startY, 200);
  // Moving one end by hand lets go of that end only.
  objects.updateSlideObject(slide, line.id, { startX: 20, startY: 20 });
  assert.deepEqual([line.from, line.to], [undefined, { id: two.id, side: 'n' }]);
  objects.deleteSlideObject(slide, two.id);
  assert.equal(line.to, undefined);
  assert.throws(() => objects.updateSlideObject(slide, line.id, { kind: 'wavy' }), /unknown kind/);
});

test('the nearest side of a thing is found, also when it is turned', () => {
  const item = {
    id: 'a',
    type: 'rectangle',
    x: 100,
    y: 100,
    width: 200,
    height: 100,
    rotation: 90
  };
  assert.deepEqual(connectors.siteOf(item, 'n'), [250, 150]);
  assert.equal(connectors.nearest([item], [252, 155]).side, 'n');
  assert.equal(connectors.nearest([item], [600, 600]), null);
});

test('links go to web pages, email and slides only', () => {
  assert.equal(links.readAddress('example.com/a'), 'https://example.com/a');
  assert.equal(links.readAddress('ann@example.com'), 'mailto:ann@example.com');
  for (const bad of ['javascript:alert(1)', 'file:///etc/passwd', 'two words', '', 'x"y.com']) assert.equal(links.readAddress(bad), null, bad);
  assert.throws(() => links.check({ to: 'web', address: 'javascript:alert(1)' }), /link/);
  const deck = [
    {
      id: 's1',
      objects: [{ link: { to: 'slide', slide: 's3' } }, { link: { to: 'web', address: 'https://example.com/' } }, {}, { link: { to: 'end' } }]
    },
    { id: 's2', objects: [{ link: { to: 'previous' } }] },
    {
      id: 's3',
      objects: [{ link: { to: 'next' } }, { link: { to: 'slide', slide: 'gone' } }]
    }
  ];
  assert.deepEqual(links.follow(deck, 0, 0), { goTo: 2 });
  assert.deepEqual(links.follow(deck, 0, 1), { open: 'https://example.com/' });
  assert.equal(links.follow(deck, 0, 2), null);
  assert.deepEqual(links.follow(deck, 0, 3), { end: true });
  assert.deepEqual(links.follow(deck, 1, 0), { goTo: 0 });
  assert.equal(links.follow(deck, 2, 0), null);
  assert.equal(links.follow(deck, 2, 1), null);
});

test('the audience gets links and lines, but no comments, names or addresses', () => {
  const slide = slides.createSlide({ title: 'A' });
  const box = objects.createSlideObject(slide, 'text', {
    text: 'Go',
    link: { to: 'web', address: 'https://example.com/secret' }
  });
  objects.createSlideConnector(slide, {
    kind: 'curve',
    startArrow: true,
    from: { id: box.id, side: 'n' }
  });
  comments.add(slide, { by: 'Ann', text: 'Private words' });
  const shown = prepareAudiencePresentation(preparePresentation({ slides: [slide] }));
  const [first, line] = shown.slides[0].objects;
  assert.equal(first.link, true);
  assert.deepEqual([line.kind, line.startArrow, line.from], ['curve', true, { side: 'n' }]);
  assert.ok(!/Private|secret|Ann/.test(JSON.stringify(shown)));
});

test('sections stay in one piece when slides are added, moved and deleted', () => {
  const deck = {
    slides: ['a', 'b', 'c', 'd'].map(title => slides.createSlide({ title }))
  };
  const names = () => sections.list(deck).map(item => `${item.name}:${item.count}`);
  sections.add(deck, 2, 'Second part');
  assert.deepEqual(names(), ['Default section:2', 'Second part:2']);
  deck.slides.splice(1, 0, slides.createSlide({ title: 'new' }));
  slides.normalizePresentation(deck);
  assert.deepEqual(names(), ['Default section:3', 'Second part:2']);
  deck.slides = slides.moveSlide(deck.slides, 0, 4);
  sections.settle(deck, 0, 4);
  assert.deepEqual(names(), ['Default section:2', 'Second part:3']);
  sections.move(deck, deck.sections[1].id, -1);
  assert.deepEqual(names(), ['Second part:3', 'Default section:2']);
  assert.deepEqual(
    deck.slides.map(slide => slide.title),
    ['c', 'd', 'a', 'new', 'b']
  );
  sections.remove(deck, deck.sections[0].id);
  assert.deepEqual(names(), ['Default section:5']);
  sections.remove(deck, deck.sections[0].id);
  assert.deepEqual([deck.sections, deck.slides[0].section], [undefined, undefined]);
  assert.throws(() => slides.normalizePresentation({ slides: [], sections: [{ id: 1 }] }), /sections/);
});

// What a thing looks like, without the names that change in a file.
function shapeOf(item, all) {
  const { id: _id, label: _label, link: _link, ...rest } = item;
  for (const joint of ['from', 'to'])
    if (rest[joint])
      rest[joint] = {
        at: all.findIndex(one => one.id === rest[joint].id),
        side: rest[joint].side
      };
  if (rest.kind === 'straight') delete rest.kind;
  if (!rest.endArrow) delete rest.endArrow;
  for (const [key, value] of Object.entries(rest)) if (typeof value === 'number') rest[key] = Math.round(value);
  return rest;
}

test('shapes, joined lines, crops, links, comments and sections survive a PowerPoint file', async () => {
  const first = slides.createSlide({ title: 'One' });
  const second = slides.createSlide({ title: 'Two' });
  const third = slides.createSlide({ title: 'Three' });
  const add = (type, given) => objects.createSlideObject(first, type, given);
  const cloud = add('form', {
    form: 'Cloud',
    x: 80,
    y: 80,
    width: 240,
    height: 160,
    text: 'In the\ncloud & sky',
    size: 20,
    bold: true,
    fill: '#DCE9FA',
    link: { to: 'slide', slide: third.id }
  });
  const plain = add('form', {
    form: 'Right arrow',
    x: 700,
    y: 400,
    width: 240,
    height: 120,
    rotation: 10
  });
  const round = add('ellipse', { x: 1000, y: 60, width: 160, height: 160 });
  add('picture', {
    picture: nameOf(picture),
    x: 400,
    y: 80,
    width: 200,
    height: 160,
    crop: { left: 0.1, top: 0, right: 0.25, bottom: 0.2 },
    mask: 'Heart',
    link: { to: 'web', address: 'https://example.com/?a=1&b=2' }
  });
  const join = (kind, from, to, more = {}) => objects.createSlideConnector(first, { kind, from, to, ...more });
  join('elbow', { id: cloud.id, side: 's' }, { id: plain.id, side: 'n' }, { endArrow: true });
  join('elbow', { id: cloud.id, side: 'e' }, { id: plain.id, side: 'n' }, { startArrow: true });
  join('curve', { id: round.id, side: 's' }, { id: plain.id, side: 'e' });
  join('elbow', { id: plain.id, side: 'n' }, { id: cloud.id, side: 's' });
  join('straight', { id: plain.id, side: 'w' }, { id: cloud.id, side: 's' });
  const note = comments.add(first, {
    by: 'Ann Lee',
    text: 'Is this <right>?',
    x: 300,
    y: 200,
    at: '2026-12-01T10:00:00.000Z'
  });
  comments.answer(first, note.id, {
    by: 'Ben',
    text: 'Yes & no',
    at: '2026-12-02T10:00:00.000Z'
  });
  const deck = { slides: [first, second, third] };
  sections.add(deck, 1, 'The <rest>');

  const back = await thereAndBack(deck, async zip => {
    const xml = await read(zip, 'ppt/slides/slide1.xml');
    assert.equal(xml.match(/<a:custGeom>/g).length, 3);
    assert.equal(xml.match(/<p:cxnSp>/g).length, 5);
    assert.equal(xml.match(/<a:stCxn /g).length, 5);
    assert.match(xml, /<a:srcRect l="10000" t="0" r="25000" b="20000"\/>/);
    assert.match(await read(zip, 'ppt/slides/_rels/slide1.xml.rels'), /Target="https:\/\/example\.com\/\?a=1&amp;b=2" TargetMode="External"/);
    assert.match(await read(zip, 'ppt/commentAuthors.xml'), /name="Ann Lee" initials="AL"/);
  });
  const now = back.slides[0].objects;
  assert.deepEqual(
    now.map(item => shapeOf(item, now)),
    first.objects.map(item => shapeOf(item, first.objects))
  );
  assert.deepEqual(now[0].link, { to: 'slide', slide: back.slides[2].id });
  assert.deepEqual(now[3].link, {
    to: 'web',
    address: 'https://example.com/?a=1&b=2'
  });
  const [comment] = back.slides[0].comments;
  assert.deepEqual([comment.by, comment.at, comment.text, comment.x, comment.y], ['Ann Lee', '2026-12-01T10:00:00.000Z', 'Is this <right>?', 300, 200]);
  assert.deepEqual(comment.answers, [{ by: 'Ben', at: '2026-12-02T10:00:00.000Z', text: 'Yes & no' }]);
  assert.deepEqual(
    sections.list(back).map(item => [item.name, item.from, item.count]),
    [
      ['Default section', 0, 1],
      ['The <rest>', 1, 2]
    ]
  );
});

test('a web link is shown to copy, and Decks opens no web page by itself', () => {
  const source = name => fs.readFileSync(path.join(__dirname, '..', 'src', name), 'utf8');
  assert.match(source('main.js'), /presentation:address/);
  for (const name of ['main.js', 'audience.js', 'audience-preload.js', 'deck-extras-window.js', 'slide-links.js'])
    assert.doesNotMatch(source(name), /openExternal|window\.open|location\.href/, name);
});
