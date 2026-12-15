'use strict';

const assert = require('node:assert/strict');
const engine = require('../src/deckcraft-native-service');

const info = engine.engineInfo();
assert.equal(info.available, true, 'The native Node-API binary must load from src/native/deckcraft/index.node.');
assert.equal(info.deckcraftVersion, '0.20.0');
assert.equal(info.deckcraftCommit, '720c81d951b5e74f4c3d547334a27fc89d952405');
assert.equal(info.craftLibsCommit, '82ae5969349f2f70175011e01983eea32e4ae905');
assert.equal(info.localProcessing, true);
assert.equal(info.networkAccess, false);
assert.throws(() => engine.importPptx(Buffer.from('not a PPTX file')), /invalid|PPTX|zip|package|file/i);

process.stdout.write('Loaded local DeckCraft Node-API binary successfully.\n');
process.stdout.write(JSON.stringify(info, null, 2) + '\n');
