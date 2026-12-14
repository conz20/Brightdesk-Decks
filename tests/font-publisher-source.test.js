'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const registry = require('../src/vendor/brightdesk-fonts/publisher-source-registry.json');
const { resolveOfficialFontPublisherUrl } = require('../src/font-publisher-source');
const root = path.resolve(__dirname, '..');
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');
const MICROSOFT_APTOS_PAGE = 'https://www.microsoft.com/en-us/download/details.aspx?id=106087';

test('resolves only the approved Microsoft Aptos source ID to the fixed official page', () => {
  assert.equal(resolveOfficialFontPublisherUrl('microsoft-aptos'), MICROSOFT_APTOS_PAGE);
});

test('rejects arbitrary URLs, names and unknown publisher source IDs', () => {
  for (const value of [
    'aptos',
    'microsoft',
    'https://www.microsoft.com/en-us/download/details.aspx?id=106087',
    'https://example.invalid/font.ttf',
    '',
    null,
    undefined,
    123,
    { id: 'microsoft-aptos' }
  ]) {
    assert.equal(resolveOfficialFontPublisherUrl(value), null);
  }
});

test('the Microsoft Aptos source record forbids Brightdesk font delivery and redistribution', () => {
  assert.equal(registry.schemaVersion, 1);
  assert.equal(registry.sources.length, 1);
  const record = registry.sources[0];

  assert.equal(record.id, 'microsoft-aptos');
  assert.equal(record.publisherName, 'Microsoft');
  assert.deepEqual(record.fontFamilies, [
    'Aptos',
    'Aptos Display',
    'Aptos Mono',
    'Aptos Narrow',
    'Aptos Serif'
  ]);
  assert.equal(record.redistributionAllowed, false);
  assert.equal(record.brightdeskFetchAllowed, false);
  assert.equal(record.brightdeskCacheAllowed, false);
  assert.equal(record.brightdeskPackageAllowed, false);
  assert.equal(record.automaticDownloadAllowed, false);
  assert.equal(record.userInitiatedExternalOpenOnly, true);
  assert.equal(record.installationOwner, 'user-outside-brightdesk');
});

test('only the trusted main-frame IPC handler can open the fixed external page', () => {
  const main = read('src/main.js');
  const preload = read('src/preload.js');
  const wrapper = read('src/decks-font-picker.js');

  assert.ok(main.includes("ipcMain.handle('fonts:open-official-source'"));
  assert.ok(main.includes('senderIsMainFrame(event)'));
  assert.ok(main.includes('resolveOfficialFontPublisherUrl(sourceId)'));
  assert.ok(main.includes('shell.openExternal(url)'));
  assert.equal(main.split('shell.openExternal(').length - 1, 1);
  assert.ok(preload.includes("openOfficialFontSource: (sourceId) => ipcRenderer.invoke('fonts:open-official-source', sourceId)"));
  assert.ok(!preload.includes('openExternal') && !preload.includes('https://'));
  assert.ok(wrapper.includes("publisherSourceId: 'microsoft-aptos'"));
  assert.ok(!wrapper.includes('https://'));
});
