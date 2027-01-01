'use strict';
// The installed program has the Rust PowerPoint helper and the source tests do not, so a stand-in takes its place here.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const sections = require('../src/slide-sections.js');
const { exportOfficeFile, openOfficeFile } = require('../src/file-service.js');
const { mapNativeSlideSummaries } = require('../src/deckcraft-presentation-adapter.js');

const helper = require.resolve('../src/deckcraft-native-service.js');

async function openWithHelper(presentation, slides) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'decks-helper-'));
  const file = path.join(folder, 'deck.pptx');
  const before = require.cache[helper];
  let asked = 0;
  try {
    await exportOfficeFile({ kind: 'slides', title: 'Deck', theme: 'paper', ...presentation }, file);
    require.cache[helper] = {
      id: helper,
      filename: helper,
      loaded: true,
      exports: {
        importPptx() {
          asked += 1;
          return { slides, presentationJson: '{}', warnings: [], missingSlides: [] };
        }
      }
    };
    const opened = await openOfficeFile(file);
    assert.equal(asked, 1, 'the stand-in helper was used');
    return opened;
  } finally {
    if (before) require.cache[helper] = before;
    else delete require.cache[helper];
    fs.rmSync(folder, { recursive: true, force: true });
  }
}

const slide = (id, title) => ({ id, title, body: 'Words', notes: '', layout: 'title-and-content', objects: [] });
const ids = ['slide-00000000-0000-4000-8000-000000000001', 'slide-00000000-0000-4000-8000-000000000002'];
const empty = () => ({ title: '', body: '', notes: '' });

test('a PowerPoint file keeps its sections and words when the Rust helper reads it too', async () => {
  const deck = { slides: [slide(ids[0], 'One'), slide(ids[1], 'Two')] };
  sections.add(deck, 1, 'Second part');
  const opened = await openWithHelper(deck, [empty(), empty()]);
  assert.deepEqual(opened.slides.map(item => item.title), ['One', 'Two']);
  assert.deepEqual(sections.list(opened).map(item => [item.name, item.from, item.count]), [
    ['Default section', 0, 1],
    ['Second part', 1, 1]
  ]);
});

test('putting the Rust words into slides leaves each slide in its section', () => {
  const given = ids.map((id, index) => ({ ...slide(id, `Slide ${index + 1}`), section: `part-${index}` }));
  const mapped = mapNativeSlideSummaries([empty(), empty()], given);
  assert.deepEqual(mapped.map(item => item.section), ['part-0', 'part-1']);
  assert.deepEqual(mapped.map(item => item.id), ids);
});
