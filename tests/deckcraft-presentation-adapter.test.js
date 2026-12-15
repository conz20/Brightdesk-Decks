'use strict'; const test = require('node:test'); const assert = require('node:assert/strict');
const adapter = require('../src/deckcraft-presentation-adapter');
test('native slide summaries retain ids, notes, layouts and editable objects', () => {
 const fallback = [{ id: 'slide-12345678', title: 'Fallback', body: 'Old', notes: 'Old note', layout: 'title-slide', objects: [] }];
 const mapped = adapter.mapNativeSlideSummaries([{ title: 'Native title', body: 'Native body', notes: 'Native note' }], fallback);
 assert.equal(mapped[0].id, 'slide-12345678'); assert.equal(mapped[0].title, 'Native title'); assert.equal(mapped[0].body, 'Native body'); assert.equal(mapped[0].notes, 'Native note'); assert.equal(mapped[0].layout, 'title-slide'); assert.deepEqual(mapped[0].objects, []);
});
test('unchanged native model can be exported byte-for-byte through its model JSON', () => {
 const slides = [{ id: 'slide-12345678', title: 'Opening', body: 'Welcome', notes: '', layout: 'title-and-content', objects: [] }];
 const payload = { slides, deckcraftModelJson: '{"slides":[]}', deckcraftSourceSnapshot: adapter.createNativeSourceSnapshot(slides) };
 assert.equal(adapter.getUnchangedNativePresentation(payload), '{"slides":[]}');
});
test('editing a slide invalidates the preserved native source snapshot', () => {
 const slides = [{ id: 'slide-12345678', title: 'Opening', body: 'Welcome', notes: '', layout: 'title-and-content', objects: [] }];
 const payload = { slides, deckcraftModelJson: '{"slides":[]}', deckcraftSourceSnapshot: adapter.createNativeSourceSnapshot(slides) };
 payload.slides[0].body = 'Edited'; assert.equal(adapter.getUnchangedNativePresentation(payload), null);
});
test('native import summary slide count must match the compatibility parser', () => {
 assert.throws(() => adapter.mapNativeSlideSummaries([{ title: 'Only' }], [{ title: 'One' }, { title: 'Two' }]), /different slide counts/);
});