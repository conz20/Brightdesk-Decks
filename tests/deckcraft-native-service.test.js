'use strict'; const test = require('node:test'); const assert = require('node:assert/strict');
const path = require('node:path');
const nativeService = require('../src/deckcraft-native-service');
test('native service explicitly reports availability and local-only processing', () => {
 const info = nativeService.engineInfo();
 assert.equal(typeof info.available, 'boolean'); assert.equal(info.localProcessing, true); assert.equal(info.networkAccess, false);
 if (!info.available) { assert.equal(nativeService.importPptx(Buffer.from('not a pptx')), null); assert.equal(nativeService.exportPptx('{}'), null); }
 else assert.throws(() => nativeService.importPptx(Buffer.from('not a pptx')));
 assert.equal(nativeService.ADDON_PATH, path.join(__dirname, '..', 'src', 'native', 'deckcraft', 'index.node'));
});