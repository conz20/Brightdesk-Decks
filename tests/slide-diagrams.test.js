const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const JSZip = require('jszip');
const { XMLValidator } = require('fast-xml-parser');
const content = require('../src/slide-content.js');
const diagrams = require('../src/slide-diagrams.js');
const motion = require('../src/slide-motion.js');
const objects = require('../src/slide-objects-service.js');
const slides = require('../src/slides-service.js');
const { exportOfficeFile, openOfficeFile } = require('../src/file-service.js');

const look = { accent: '#B24A00', colours: 'one', width: 900, height: 420 };

test('a list of words becomes a tree, with a tab for each step in', () => {
  const [boss, shop] = diagrams.readLines('Boss\n\tMia\n\t\t\tTom\n\n Shop ');
  assert.deepEqual([boss.words, boss.under[0].words, boss.under[0].under[0].words, shop.words], ['Boss', 'Mia', 'Tom', 'Shop']);
  assert.equal(shop.index, 4);
});

test('every layout keeps its parts inside the diagram, shows every line, and works with one line or many', () => {
  const texts = ['Alone', 'One\nTwo', 'One\n\tSmall\n\tSmaller\nTwo\nThree\n\tMore', Array.from({ length: 12 }, (_, index) => `Line ${index}`).join('\n')];
  for (const [kind] of diagrams.NAMES)
    for (const text of [...texts, diagrams.startOf(kind)]) {
      const parts = diagrams.partsOf({ ...look, kind, text });
      const shown = parts.flatMap(part => part.lines).sort((one, two) => one - two);
      assert.deepEqual(shown, [...text.split('\n').keys()], `${kind} shows each line once`);
      for (const part of parts) {
        const isInside = part.x >= -2 && part.y >= -2 && part.x + part.width <= 903 && part.y + part.height <= 423 && part.width > 0 && part.height > 0;
        assert.ok(isInside, `${kind}: ${JSON.stringify(part)}`);
        assert.ok(part.form || /^M[^a-z]+Z$/.test(diagrams.wayOf(part)));
        if (part.text) assert.ok(part.size >= 8 && part.size <= 26);
      }
    }
});

test('a diagram can be put on a slide, searched and changed', () => {
  const slide = slides.createSlide({ title: 'One' });
  const item = objects.createSlideObject(slide, 'diagram', {
    text: 'Seed\nFlower'
  });
  assert.deepEqual([item.kind, item.colours], ['process', 'one']);
  assert.equal(content.wordsOf(item), 'Seed\nFlower');
  assert.equal(content.replaceWords([slide], 'Seed', 'Bulb'), 1);
  assert.equal(item.text, 'Bulb\nFlower');
  for (const wrong of [{ kind: 'explode' }, { text: '' }, { text: ' \n ' }, { text: 'x\n'.repeat(99) }, { colours: 'rainbow' }, { accent: 'red' }])
    assert.throws(() => objects.updateSlideObject(slide, item.id, wrong), /diagram/);
});

test('a diagram is one group of real shapes in a PowerPoint file, and comes back as a diagram', async () => {
  const slide = slides.createSlide({ title: 'One' });
  for (const [kind] of diagrams.NAMES)
    objects.createSlideObject(slide, 'diagram', {
      kind,
      text: `${diagrams.startOf(kind)}\nA & B <c>`,
      colours: 'many'
    });
  const box = objects.createSlideObject(slide, 'rectangle', {});
  motion.setEffect(slide, slide.objects[2].id, 'fade');
  motion.setEffect(slide, box.id, 'zoom');
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'decks-diagrams-'));
  try {
    const file = path.join(folder, 'deck.pptx');
    await exportOfficeFile({ kind: 'slides', title: 'Deck', theme: 'paper', slides: [slide] }, file);
    const zip = await JSZip.loadAsync(fs.readFileSync(file));
    const name = 'ppt/slides/slide1.xml';
    const xml = await zip.file(name).async('string');
    assert.equal(XMLValidator.validate(xml), true);
    assert.equal([...xml.matchAll(/<p:grpSp>/g)].length, diagrams.NAMES.length);
    const ids = [...xml.matchAll(/<p:cNvPr id="(\d+)"/g)].map(([, id]) => id);
    assert.equal(new Set(ids).size, ids.length);
    const [back] = (await openOfficeFile(file)).slides;
    const tidy = item => [item.type, item.kind, item.text, item.colours, item.accent, item.x, item.width, item.animate?.kind];
    assert.deepEqual(back.objects.map(tidy), slide.objects.map(tidy));
    // Words changed in PowerPoint are kept.
    zip.file(name, xml.replace('>First step<', '>Very first step<'));
    fs.writeFileSync(file, await zip.generateAsync({ type: 'nodebuffer' }));
    const [changed] = (await openOfficeFile(file)).slides;
    assert.match(changed.objects[0].text, /^Very first step\nSecond step/);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});

test('circles stay round, and the corners of a box do not stretch with it', () => {
  const [circle] = diagrams.partsOf({ ...look, kind: 'circles', text: 'One\nTwo\nThree' });
  assert.deepEqual([circle.form, diagrams.wayOf(circle), circle.width === circle.height], ['Oval', null, true]);
  assert.match(diagrams.wayOf({ corner: 10, width: 200, height: 100 }), /^M5 0L95 0C.*100 10L100 90/);
});
