'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  MAX_PRESENTATION_SLIDES,
  MAX_PRESENTATION_NOTES_BYTES,
  preparePresentation,
  applyPresentationControl,
  prepareAudiencePresentation
} = require('../src/presentation-session');

test('prepares an immutable-safe presentation snapshot with speaker notes and selected slide', () => {
  const input = {
    title: 'Quarterly review',
    current: 1,
    theme: 'midnight',
    slides: [
      { id: 'slide-opening-0001', title: 'Opening', body: 'Welcome', layout: 'title-slide', objects: [{ id: 'shape-private-0001', type: 'rectangle', x: 100, y: 90, width: 220, height: 140, fill: '#F4C25D', stroke: '#39366E', strokeWidth: 3, label: 'Editor-only label' }], notes: 'Introduce the team.' },
      { id: 'slide-results-0002', title: 'Results', body: 'Growth', layout: 'section-header', notes: 'Explain the chart.' }
    ]
  };

  const snapshot = preparePresentation(input);

  assert.equal(snapshot.title, 'Quarterly review');
  assert.equal(snapshot.current, 1);
  assert.equal(snapshot.theme, 'midnight');
  assert.equal(snapshot.slides[1].notes, 'Explain the chart.');
  assert.equal(snapshot.slides[0].layout, 'title-slide');
  assert.equal(snapshot.slides[1].layout, 'section-header');
  assert.notEqual(snapshot.slides, input.slides);
  assert.notEqual(snapshot.slides[0], input.slides[0]);
});

test('defaults missing title, body, notes, selected slide and theme safely', () => {
  const snapshot = preparePresentation({ slides: [{ title: 'Only slide' }] });

  assert.equal(snapshot.title, 'Untitled presentation');
  assert.equal(snapshot.current, 0);
  assert.equal(snapshot.theme, 'lavender');
  assert.deepEqual(snapshot.slides[0], {
    id: '',
    title: 'Only slide',
    body: '',
    layout: 'title-and-content',
    objects: [],
    notes: '',
    fontFamily: ''
  });
});

test('caps a presentation to the existing Decks slide limit', () => {
  assert.equal(MAX_PRESENTATION_SLIDES, 2000);
  assert.throws(
    () => preparePresentation({ slides: Array(MAX_PRESENTATION_SLIDES + 1).fill({ title: 'Slide' }) }),
    /2,000-slide limit/
  );
});

test('rejects empty, malformed and invalidly selected presentations', () => {
  assert.throws(() => preparePresentation({ slides: [] }), /at least one slide/);
  assert.throws(() => preparePresentation({ slides: 'not slides' }), /invalid slide collection/);
  assert.throws(() => preparePresentation({ slides: [{ title: 42 }] }), /invalid slide/);
  assert.throws(() => preparePresentation({ slides: [{ title: 'One', layout: 'remote-layout' }] }), /invalid slide/);
  assert.throws(() => preparePresentation({ slides: [{ title: 'One', objects: [{ type: 'script' }] }] }), /invalid slide/);
  assert.throws(() => preparePresentation({ slides: [{ title: 'One', objects: [{ id: 'shape-bad-rotation-001', type: 'rectangle', x: 10, y: 10, width: 20, height: 20, fill: '#FFFFFF', stroke: '#000000', strokeWidth: 2, label: 'Bad', rotation: 181 }] }] }), /invalid slide/);
  assert.throws(() => preparePresentation({ slides: [{ title: 'One' }], current: 2 }), /invalid selected slide/);
});

test('enforces the existing one MiB combined speaker notes safety budget', () => {
  assert.equal(MAX_PRESENTATION_NOTES_BYTES, 1024 * 1024);
  assert.throws(
    () => preparePresentation({ slides: [{ notes: 'n'.repeat(MAX_PRESENTATION_NOTES_BYTES + 1) }] }),
    /speaker notes exceed the 1 MB total limit/
  );
});

test('rejects unsupported font names and theme values without interpreting slide content as markup', () => {
  const safe = preparePresentation({
    theme: 'custom<script>',
    slides: [{ title: '<img src=x onerror=alert(1)>', body: '<b>Text</b>', fontFamily: 'Arial; color:red' }]
  });
  assert.equal(safe.theme, 'lavender');
  assert.equal(safe.slides[0].title, '<img src=x onerror=alert(1)>');
  assert.equal(safe.slides[0].fontFamily, '');
});

test('moves forward and backward without leaving the available slide range', () => {
  assert.equal(applyPresentationControl(1, 3, { action: 'next' }), 2);
  assert.equal(applyPresentationControl(2, 3, { action: 'next' }), 2);
  assert.equal(applyPresentationControl(1, 3, { action: 'previous' }), 0);
  assert.equal(applyPresentationControl(0, 3, { action: 'previous' }), 0);
});

test('supports explicit slide selection and rejects invalid presentation controls', () => {
  assert.equal(applyPresentationControl(0, 3, { action: 'goTo', index: 2 }), 2);
  assert.throws(() => applyPresentationControl(0, 3, { action: 'goTo', index: 3 }), /outside the presentation/);
  assert.throws(() => applyPresentationControl(0, 3, { action: 'launch-url' }), /unsupported presentation control/);
  assert.throws(() => applyPresentationControl(0, 0, { action: 'next' }), /no slides/);
});


test('uses only bundled Presenter View display languages and defaults unknown codes to English', () => {
  assert.equal(preparePresentation({ language: 'de-DE', slides: [{ title: 'Folie' }] }).language, 'de-DE');
  assert.equal(preparePresentation({ language: 'xx-XX', slides: [{ title: 'Slide' }] }).language, 'en-AU');
});


test('audience snapshot contains slide content but never private speaker notes or slide IDs', () => {
  const presenterSnapshot = preparePresentation({
    current: 0,
    theme: 'paper',
    slides: [
      { id: 'slide-private-0001', title: 'Current', body: 'Audience text', layout: 'title-slide', objects: [{ id: 'shape-private-0001', type: 'rectangle', x: 100, y: 90, width: 220, height: 140, fill: '#F4C25D', stroke: '#39366E', strokeWidth: 3, rotation: 45, groupId: 'group-audience-0001', label: 'Private shape label' }], notes: 'Confidential presenter note.' },
      { id: 'slide-next-00002', title: 'Next', body: 'Next audience text', layout: 'section-header', objects: [{ id: 'shape-connector-private-0001', type: 'connector', startX: 100, startY: 140, endX: 600, endY: 300, stroke: '#39366E', strokeWidth: 3, label: 'Private connector', groupId: 'group-audience-0001', endArrow: true }], notes: 'Another private note.' }
    ]
  });
  const audienceSnapshot = prepareAudiencePresentation(presenterSnapshot);

  assert.deepEqual(audienceSnapshot, {
    current: 0,
    theme: 'paper',
    slides: [
      { title: 'Current', body: 'Audience text', layout: 'title-slide', objects: [{ type: 'rectangle', x: 100, y: 90, width: 220, height: 140, fill: '#F4C25D', stroke: '#39366E', strokeWidth: 3, rotation: 45 }], fontFamily: '' },
      { title: 'Next', body: 'Next audience text', layout: 'section-header', objects: [{ type: 'connector', startX: 100, startY: 140, endX: 600, endY: 300, stroke: '#39366E', strokeWidth: 3, endArrow: true }], fontFamily: '' }
    ]
  });
  assert.equal(JSON.stringify(audienceSnapshot).includes('Confidential presenter note'), false);
  assert.equal(JSON.stringify(audienceSnapshot).includes('slide-private-0001'), false);
  assert.equal(JSON.stringify(audienceSnapshot).includes('shape-private-0001'), false);
  assert.equal(JSON.stringify(audienceSnapshot).includes('group-audience-0001'), false);
  assert.equal(JSON.stringify(audienceSnapshot).includes('shape-connector-private-0001'), false);
  assert.equal(JSON.stringify(audienceSnapshot).includes('Private connector'), false);
  assert.equal(JSON.stringify(audienceSnapshot).includes('Private shape label'), false);
});
