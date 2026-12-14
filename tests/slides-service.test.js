'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  createSlide,
  duplicateSlide,
  normalizePresentation,
  moveSlide,
  deleteSlide,
  setSlideLayout,
  getSlideLayoutDefinition
} = require('../src/slides-service');

function ids(...values) {
  let index = 0;
  return () => values[index++] || `slide-generated-${index.toString().padStart(8, '0')}`;
}

test('normalises a legacy title/body deck with stable slide IDs and a model version', () => {
  const presentation = {
    title: 'Quarterly review',
    current: 1,
    slides: [
      { title: 'Introduction', body: 'Welcome' },
      { title: 'Results', body: 'Revenue grew', fontFamily: 'Aptos' }
    ]
  };

  const changed = normalizePresentation(presentation, { createId: ids(
    'slide-00000001',
    'slide-00000002'
  ) });

  assert.equal(changed, true);
  assert.equal(presentation.modelVersion, 5);
  assert.deepEqual(presentation.slides.map(slide => slide.id), [
    'slide-00000001',
    'slide-00000002'
  ]);
  assert.equal(presentation.current, 1);
  assert.equal(presentation.slides[1].body, 'Revenue grew');
  assert.equal(presentation.slides[1].fontFamily, 'Aptos');
});

test('normalising an already migrated deck keeps its slide IDs unchanged', () => {
  const presentation = {
    modelVersion: 5,
    current: 0,
    slides: [{ id: 'slide-existing-0001', title: 'One', body: 'Text', notes: '', layout: 'title-and-content', objects: [] }]
  };

  const changed = normalizePresentation(presentation, { createId: ids('slide-new-0001') });

  assert.equal(changed, false);
  assert.equal(presentation.slides[0].id, 'slide-existing-0001');
});

test('repairs missing, malformed and duplicate slide IDs without changing slide order', () => {
  const presentation = {
    slides: [
      { id: 'slide-duplicate-01', title: 'First' },
      { id: 'slide-duplicate-01', title: 'Second' },
      { id: 'not a safe id', title: 'Third' },
      { title: 'Fourth' }
    ]
  };

  normalizePresentation(presentation, { createId: ids(
    'slide-repaired-0002',
    'slide-repaired-0003',
    'slide-repaired-0004'
  ) });

  assert.deepEqual(presentation.slides.map(slide => slide.title), [
    'First', 'Second', 'Third', 'Fourth'
  ]);
  assert.deepEqual(presentation.slides.map(slide => slide.id), [
    'slide-duplicate-01',
    'slide-repaired-0002',
    'slide-repaired-0003',
    'slide-repaired-0004'
  ]);
  assert.equal(new Set(presentation.slides.map(slide => slide.id)).size, 4);
});

test('creating and duplicating slides always assigns distinct stable identities', () => {
  const createId = ids('slide-created-0001', 'slide-copy-0002');
  const slide = createSlide({ title: 'Budget', body: 'AUD only' }, { createId });
  const copy = duplicateSlide(slide, { createId });

  assert.equal(slide.title, copy.title);
  assert.equal(slide.body, copy.body);
  assert.notEqual(slide.id, copy.id);
  assert.equal(copy.id, 'slide-copy-0002');
});

test('moving a slide changes its position but keeps its identity and content together', () => {
  const slides = [
    { id: 'slide-first-0001', title: 'First' },
    { id: 'slide-second-0002', title: 'Second' },
    { id: 'slide-third-0003', title: 'Third' }
  ];

  const moved = moveSlide(slides, 2, 0);

  assert.deepEqual(moved.map(slide => slide.id), [
    'slide-third-0003',
    'slide-first-0001',
    'slide-second-0002'
  ]);
  assert.equal(slides[0].title, 'First', 'the source array is not mutated');
});

test('deleting a slide preserves all remaining slide identities and order', () => {
  const slides = [
    { id: 'slide-first-0001', title: 'First' },
    { id: 'slide-second-0002', title: 'Second' },
    { id: 'slide-third-0003', title: 'Third' }
  ];

  const remaining = deleteSlide(slides, 1);

  assert.deepEqual(remaining.map(slide => slide.id), [
    'slide-first-0001',
    'slide-third-0003'
  ]);
});

test('normalisation creates one slide for an empty legacy deck and defaults its selection', () => {
  const presentation = { slides: [] };

  normalizePresentation(presentation, { createId: ids('slide-empty-0001') });

  assert.equal(presentation.slides.length, 1);
  assert.equal(presentation.slides[0].id, 'slide-empty-0001');
  assert.equal(presentation.current, 0);
});

test('normalisation rejects unsupported future model versions and malformed slide collections', () => {
  assert.throws(
    () => normalizePresentation({ modelVersion: 6, slides: [] }),
    /newer presentation model/
  );
  assert.throws(
    () => normalizePresentation({ slides: 'not slides' }),
    /invalid slide collection/
  );
  assert.throws(
    () => normalizePresentation({ slides: [{ title: 12 }] }),
    /invalid slide/
  );
  const legacySelection = { current: 99, slides: [{ title: 'Only' }] };
  assert.equal(normalizePresentation(legacySelection), true);
  assert.equal(legacySelection.current, 0);
  assert.throws(
    () => normalizePresentation({ current: 99, slides: [{ title: 'Only' }] }, { strictSelection: true }),
    /invalid selected slide/
  );
});

test('move and delete reject out-of-range slide indices and protect the last slide', () => {
  const slides = [{ id: 'slide-only-0001', title: 'Only' }];

  assert.throws(() => moveSlide(slides, 0, 2), /outside the slide collection/);
  assert.throws(() => deleteSlide(slides, 0), /at least one slide/);
});


test('new slides start with an empty speaker-notes field', () => {
  const slide = createSlide({ title: 'Welcome', body: 'Introduction' }, { createId: ids('slide-note-0001') });
  assert.equal(slide.notes, '');
});

test('duplicating a slide preserves its speaker notes but assigns a new slide identity', () => {
  const createId = ids('slide-notes-original-01', 'slide-notes-copy-0002');
  const original = createSlide({
    title: 'Key results',
    body: 'Revenue and growth',
    notes: 'Mention the year-on-year comparison.'
  }, { createId });
  const copy = duplicateSlide(original, { createId });

  assert.equal(copy.notes, 'Mention the year-on-year comparison.');
  assert.notEqual(copy.id, original.id);
});


test('speaker notes byte counting measures UTF-8 text across all slides', () => {
  const { speakerNotesByteLength, MAX_SPEAKER_NOTES_BYTES } = require('../src/slides-service');
  assert.equal(speakerNotesByteLength([
    { notes: 'Hello' },
    { notes: '😀' },
    { title: 'Empty notes' }
  ]), 9);
  assert.equal(MAX_SPEAKER_NOTES_BYTES, 1024 * 1024);
});


test('migrates legacy slides to the default PowerPoint-style title-and-content layout', () => {
  const presentation = {
    slides: [
      { title: 'Legacy title', body: 'Legacy body', notes: '' }
    ]
  };

  const changed = normalizePresentation(presentation, { createId: ids('slide-layout-0001') });

  assert.equal(changed, true);
  assert.equal(presentation.modelVersion, 4);
  assert.equal(presentation.slides[0].layout, 'title-and-content');
  assert.equal(presentation.slides[0].title, 'Legacy title');
  assert.equal(presentation.slides[0].body, 'Legacy body');
});

test('creates, changes and duplicates slides with supported layout choices', () => {
  const createId = ids('slide-layout-0001', 'slide-layout-0002');
  const original = createSlide({ title: 'Opening', body: 'Welcome', layout: 'title-slide' }, { createId });
  const copy = duplicateSlide(original, { createId });

  assert.equal(original.layout, 'title-slide');
  assert.equal(copy.layout, 'title-slide');
  assert.notEqual(copy.id, original.id);
  assert.equal(setSlideLayout(original, 'section-header'), 'section-header');
  assert.equal(original.layout, 'section-header');
  assert.throws(() => setSlideLayout(original, 'unsupported-layout'), /unsupported slide layout/);
});

test('provides distinct geometry for each supported PowerPoint-style layout', () => {
  const titleSlide = getSlideLayoutDefinition('title-slide');
  const content = getSlideLayoutDefinition('title-and-content');
  const section = getSlideLayoutDefinition('section-header');

  assert.equal(titleSlide.title.align, 'center');
  assert.equal(titleSlide.title.fontSize, 40);
  assert.equal(content.title.align, 'left');
  assert.equal(section.title.y, 2.3);
  assert.equal(section.title.fontSize, 38);
  assert.throws(() => getSlideLayoutDefinition('not-a-layout'), /unsupported slide layout/);
});


test('migrates legacy slide model v2 through current model with an empty object collection', () => {
  const presentation = {
    modelVersion: 2,
    current: 0,
    slides: [{ id: 'slide-existing-0001', title: 'Existing', body: 'Keep this', layout: 'section-header', notes: 'Keep notes' }]
  };
  const changed = normalizePresentation(presentation, { createId: ids('slide-shape-migrate-0001') });
  assert.equal(changed, true);
  assert.equal(presentation.modelVersion, 4);
  assert.deepEqual(presentation.slides[0].objects, []);
  assert.equal(presentation.slides[0].id, 'slide-existing-0001');
  assert.equal(presentation.slides[0].title, 'Existing');
  assert.equal(presentation.slides[0].body, 'Keep this');
  assert.equal(presentation.slides[0].notes, 'Keep notes');
  assert.equal(presentation.slides[0].layout, 'section-header');
});

test('creates and duplicates slides with a shape collection', () => {
  const slide = createSlide({ title: 'With shapes' }, { createId: ids('slide-with-shape-0001') });
  assert.deepEqual(slide.objects, []);
  slide.objects.push({
    id: 'shape-local-00001', type: 'rectangle', x: 10, y: 10, width: 100, height: 80,
    fill: '#FFFFFF', stroke: '#000000', strokeWidth: 2, label: 'Rectangle'
  });
  const duplicate = duplicateSlide(slide, { createId: ids('slide-with-shape-0002') });
  assert.equal(duplicate.objects.length, 1);
  assert.equal(duplicate.objects[0].type, 'rectangle');
});


test('migrates slide model v3 through v5 by adding a default zero rotation', () => {
  const presentation = {
    modelVersion: 3,
    current: 0,
    slides: [{
      id: 'slide-existing-0001', title: 'Existing', body: 'Keep this',
      layout: 'section-header', notes: 'Keep notes',
      objects: [{
        id: 'shape-existing-0001', type: 'rectangle', x: 40, y: 50,
        width: 180, height: 100, fill: '#FFFFFF', stroke: '#000000',
        strokeWidth: 2, label: 'Existing shape'
      }]
    }]
  };
  const changed = normalizePresentation(presentation, { createId: ids('slide-rotation-migrate-0001') });
  assert.equal(changed, true);
  assert.equal(presentation.modelVersion, 4);
  assert.equal(presentation.slides[0].objects[0].rotation, 0);
  assert.equal(presentation.slides[0].title, 'Existing');
  assert.equal(presentation.slides[0].notes, 'Keep notes');
});


test('upgrades slide model v4 to v5 while retaining validated groups and connector objects', () => {
  const presentation = {
    modelVersion: 4,
    current: 0,
    slides: [{
      id: 'slide-v4-existing-0001', title: 'Workflow', body: 'Keep content',
      layout: 'title-and-content', notes: 'Keep notes',
      objects: [
        { id: 'shape-v4-rectangle-001', type: 'rectangle', x: 100, y: 100, width: 180, height: 120, fill: '#FFFFFF', stroke: '#000000', strokeWidth: 2, label: 'First' },
        { id: 'shape-v4-ellipse-0001', type: 'ellipse', x: 400, y: 100, width: 180, height: 120, fill: '#FFFFFF', stroke: '#000000', strokeWidth: 2, label: 'Second' }
      ]
    }]
  };
  const changed = normalizePresentation(presentation, { createId: ids('slide-v5-migrate-0001') });
  assert.equal(changed, true);
  assert.equal(presentation.modelVersion, 5);
  assert.deepEqual(presentation.slides[0].objects.map(item => item.rotation), [0, 0]);
  assert.equal(presentation.slides[0].id, 'slide-v4-existing-0001');
  assert.equal(presentation.slides[0].notes, 'Keep notes');
});
