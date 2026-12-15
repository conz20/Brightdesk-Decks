'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const adapter = require('../src/deckcraft-presentation-adapter');

test('native source reuse is allowed only for a complete warning-free presentation import', () => {
  const complete = { presentationJson: '{"slides":[]}', slides: [{}], warnings: [], missingSlides: [] };
  assert.equal(adapter.isCompleteNativeImport(complete), true);
  assert.equal(adapter.isCompleteNativeImport({ ...complete, warnings: ['Unsupported media part'] }), false);
  assert.equal(adapter.isCompleteNativeImport({ ...complete, missingSlides: ['slide7'] }), false);
  assert.equal(adapter.isCompleteNativeImport({ ...complete, slides: 'not an array' }), false);
});

test('native presentation mapper rejects a zero-slide native model against a non-empty fallback', () => {
  assert.throws(() => adapter.mapNativeSlideSummaries([], [{ title: 'Recovered slide' }]), /different slide counts/);
});
