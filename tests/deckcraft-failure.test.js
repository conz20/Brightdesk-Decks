'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

// A Rust part that loads, then does what each test asks of it.
const servicePath = require.resolve('../src/deckcraft-native-service');
const native = { importPptx: () => null, exportPptx: () => null };
require.cache[servicePath] = {
  id: servicePath,
  filename: servicePath,
  loaded: true,
  exports: {
    importPptx: input => native.importPptx(input),
    exportPptx: model => native.exportPptx(model)
  }
};
const { exportOfficeFile, openOfficeFile } = require('../src/file-service');
const { createNativeSourceSnapshot } = require('../src/deckcraft-presentation-adapter');

const slides = [
  {
    id: 'one',
    title: 'Results',
    body: 'Sales went up',
    notes: '',
    layout: 'title-and-content',
    objects: []
  }
];
const stop = () => {
  throw new Error('The test engine stopped.');
};
let directory;

test.beforeEach(async t => {
  native.importPptx = () => null;
  native.exportPptx = () => null;
  t.mock.method(console, 'warn', () => {});
  directory = await fs.mkdtemp(path.join(os.tmpdir(), 'brightdesk-deckcraft-failure-'));
});
test.afterEach(() => fs.rm(directory, { recursive: true, force: true }));

test('an unchanged presentation is still saved in full when the Rust part fails', async () => {
  let calls = 0;
  native.exportPptx = () => {
    calls += 1;
    stop();
  };
  const filePath = path.join(directory, 'saved.pptx');

  await exportOfficeFile(
    {
      kind: 'slides',
      slides,
      deckcraftModelJson: '{}',
      deckcraftSourceSnapshot: createNativeSourceSnapshot(slides)
    },
    filePath
  );

  assert.equal(calls, 1);
  assert.equal(console.warn.mock.callCount(), 1);
  const reopened = await openOfficeFile(filePath);
  assert.equal(reopened.slides.length, 1);
  assert.equal(reopened.slides[0].title, 'Results');
  assert.match(reopened.slides[0].body, /Sales went up/);
});

for (const [name, failingImport] of [
  ['cannot read the file', stop],
  [
    'reads a different number of slides',
    () => ({
      presentationJson: '{}',
      slides: [],
      missingSlides: [],
      warnings: []
    })
  ]
]) {
  test(`a presentation opens without a technical warning when the Rust part ${name}`, async () => {
    const filePath = path.join(directory, 'opened.pptx');
    await exportOfficeFile({ kind: 'slides', slides }, filePath);
    native.importPptx = failingImport;

    const opened = await openOfficeFile(filePath);

    assert.equal(opened.slides[0].title, 'Results');
    assert.equal(opened.deckcraftModelJson, undefined);
    assert.deepEqual(
      (opened.warnings || []).filter(message => /DeckCraft|native|Rust/i.test(message)),
      []
    );
    assert.equal(console.warn.mock.callCount(), 1);
  });
}

test('an incomplete Rust import gives one plain notice, and the details go to the log only', async () => {
  const filePath = path.join(directory, 'limited.pptx');
  await exportOfficeFile({ kind: 'slides', slides }, filePath);
  native.importPptx = () => ({
    presentationJson: '{}',
    slides: [{ title: 'Results', body: 'Sales went up', notes: '' }],
    missingSlides: ['ppt/slides/slide1.xml'],
    warnings: ['unsupported graphic frame']
  });

  const opened = await openOfficeFile(filePath);

  assert.equal(opened.slides[0].title, 'Results');
  assert.equal(opened.deckcraftModelJson, undefined);
  assert.deepEqual(
    opened.warnings.filter(message => /DeckCraft|native|Rust|graphic frame|may change when you save/i.test(message)),
    ['Some parts of this presentation may change when you save it. Keep the original file.']
  );
  assert.deepEqual(console.warn.mock.calls[0].arguments[1].warnings, ['unsupported graphic frame']);
});
